"""Compare the second and third blueprints to the structural solver's first.

At one *already chosen* location the engine may use any of its three
best plans. Each plan was played to the end of the night with four legal
placement policies. Predict what the player can change by moving a tower.
All twelve replies and both nights of one seed stay in the same split.
"""
import argparse
from pathlib import Path
import hashlib

import numpy as np
import torch
from routed import read, train, evaluate

START = 1804300
SPLITS = {"train": (0, 1040), "guard": (1040, 1200),
          "validation": (1200, 1360), "test": (1360, 1600)}
STYLES = ["adapt", "carry", "volley", "guard"]
LABELS = ["harm", "damage", "theft", "fall", "danger", "crowd", "silence",
          "safest", "spread", "regret", "costOfStaying", "contest", "noCleanEscape",
          "utility", "cleanSwing", *STYLES]
WEIGHTS = torch.tensor([.42, .26, .22, .10])
BOARD = [(97, 20), (98, 6), (99, 4), (101, 2), (102, 18), (103, 8), (104, 8), (105, 18), (106, 18), (107, 8)]
SPREAD = [(4, 5), (6, 5), (14, 9), (23, 10), (34, 2), (40, 2)]


def center(a):
    group = a.reshape(-1, 3, a.shape[-1])
    return (group - group.mean(1, keepdims=True)).reshape(a.shape)


def measure(y):
    # harm includes the damage actually taken, a brazier lost, defeat
    # and the fraction of ticks spent close to an attack. We also keep
    # all four components separate so that the weights can be audited.
    damage, theft, fall, near, crowd, silence = y.unbind(2)
    harm = y[:, :, :4] @ WEIGHTS
    lowest = harm.amin(1)
    highest = harm.amax(1)
    regret = harm.mean(1) - lowest
    cost = harm[:, 1] - harm[:, [0, 2, 3]].amin(1)
    contested = ((theft.amax(1) > theft.amin(1)) |
                 (fall.amax(1) > fall.amin(1))).float()
    # Clean here means a light kept AND a knight alive. A loss before
    # the thief arrives is never counted as an effective defense.
    doomed = ((theft + fall).amin(1) > 0).float()
    return torch.stack([harm.mean(1), damage.mean(1), theft.mean(1), fall.mean(1),
                        near.mean(1), crowd.mean(1), silence.mean(1), lowest,
                        highest - lowest, regret, cost, contested, doomed], dim=1)


def inspect(pack):
    x, y, meta = pack
    if (x.shape[1], y.shape[1], meta.shape[1]) != (109, 6, 13):
        raise ValueError("Incorrect blueprint record")
    if not len(x) or len(x) % 12 or not torch.all((y >= 0) & (y <= 1)):
        raise ValueError("Incomplete trials")
    if not torch.all(x.view(-1, 4, 109) == x[::4, None, :]):
        raise ValueError("Each defender must see the same battlefield")
    a = meta.view(-1, 3, 4, 13)
    assert torch.all(a[:, :, :, [0, 1, 6]] == a[:, :1, :1, [0, 1, 6]])
    assert torch.all(a[:, :, :, 2] == torch.arange(3)[None, :, None])
    assert torch.all(a[:, :, :, 3] == torch.arange(4))
    proposals = a[:, :, 0, 4].sort(1).values
    assert torch.all((proposals[:, 1:] - proposals[:, :-1]) > 0)
    assert torch.all(a[:, 1:, 0, 5] <= a[:, :-1, 0, 5])
    assert torch.all(x[:, 0].mul(10).round() == meta[:, 1])
    return x[::4], y.view(-1, 4, 6)


def utility(x, g):
    """Value a real decision, with extra safety on the very first floor."""
    night = (10*x[:, 0]).round()
    hard, lesson = x[:, 2].bool(), night == 1

    def cost(first, torment, vigil):
        return torch.where(lesson, first, torch.where(hard, torment, vigil))

    stakes = .28*g[:, 8] + .32*g[:, 9] + .07*g[:, 10].clamp(-.22, .22) + cost(.03, .14, .1)*g[:, 11]
    safety = cost(.8, .18, .35)*g[:, 7] + cost(.56, .18, .31)*g[:, 12]
    target = torch.where(hard, .09 + .022*night, .03 + .01*night)
    return torch.where(lesson, .5, 1)*stakes - safety - .12*abs(g[:, 0] - target)


def inputs(x, rehearsals):
    # Keep only differences within the three alternatives. Each simulated
    # team comprises existing towers or one neutral Spire at the opening.
    trials = rehearsals.reshape(-1, 3, 53)
    change = trials.amax(1) - trials.amin(1)

    def columns(a, pairs):
        ids, scales = zip(*pairs)
        return a[:, ids]*torch.tensor(scales)

    values = torch.cat((columns(x, BOARD), columns(change, SPREAD)), dim=1)
    return center(values).clamp(-2, 2)


def labels(x, results):
    values = measure(results)
    possible = ((results[:, :, 1] + results[:, :, 2]) == 0).float()
    swing = possible.amax(1) - possible.amin(1)
    return torch.cat((values, utility(x, values)[:, None], swing[:, None],
                      results[:, :, :4] @ WEIGHTS), dim=1)


def prepare(pack, previews):
    x, y = inspect(pack)
    trials, measurements, ids = previews
    # The preview must name the very same seed, dawn, rank, proposal,
    # floor score and bell. Also require all 109 public readings to agree.
    assert torch.equal(ids, pack[2][::4, [0, 1, 2, 4, 5, 6]])
    assert torch.equal(measurements, x)
    assert trials.shape == (len(x), 159)
    return inputs(x, trials), 2*center(labels(x, y)), pack


def scores(name, data, prediction):
    score = evaluate(name, data, prediction)
    pack = data[2]
    x, y = inspect(pack)
    values = labels(x, y)
    estimates = center(prediction)/2
    score["labels"] = LABELS
    score["weights"] = [.42, .26, .22, .10]
    score["replies"] = STYLES
    score["board"] = BOARD
    score["spread"] = SPREAD
    score["trials"] = len(y)*len(STYLES)
    score["seeds"] = len(pack[2][:, 0].unique())
    score["all"] = dict(mean=values.mean(0).tolist(), flatRMSE=center(values).square().mean(0).sqrt().tolist())
    score["contrastCorrelation"] = [
        float(np.corrcoef(a, b)[0, 1]) if a.std() and b.std() else None
        for a, b in zip(center(values).numpy().T, estimates.numpy().T)
    ]
    truth, predicted = [v.reshape(-1, 3, len(LABELS)).numpy() for v in (values, estimates)]
    i = np.arange(len(truth))
    geometry = pack[2][::4, 5].reshape(-1, 3).numpy()
    cost = geometry[:, :1] - geometry
    which = np.where(cost <= .48, predicted[:, :, 13] - .085*cost, -np.inf).argmax(1)
    score["ranks"] = np.bincount(which, minlength=3).tolist()
    score["first"] = truth[:, 0].mean(0).tolist()
    score["learned"] = truth[i, which].mean(0).tolist()
    return score


def fit(work):
    digest = hashlib.sha256()
    samples = {}
    for name, (a, b) in SPLITS.items():
        seeds = range(START + a, START + b)
        samples[name] = prepare(read(work, "grounds", seeds, digest), read(work, "prospect", seeds, digest))
    return train("grounds", samples, work, steps=2400, batch=192, dims=(16, 8, 16),
                 digest=digest.hexdigest(), metrics=scores,
                 cohorts=((START, SPLITS),))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
