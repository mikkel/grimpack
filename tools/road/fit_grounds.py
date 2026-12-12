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
          "safest", "spread", "regret", "costOfStaying", "contest", "noCleanEscape"]
WEIGHTS = torch.tensor([.42, .26, .22, .10])
CONTRASTS = [*range(11, 29), *range(56, 62), *range(73, 109)]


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


def prepare(pack):
    x, y = inspect(pack)
    target = measure(y)
    absolute = y[:, :, :4] @ WEIGHTS
    # Independent projections of the value of responding to a particular
    # map, and its position in this set of three comparable alternatives.
    inputs = torch.cat((x, 2 * center(x)[:, CONTRASTS]), dim=1)
    labels = torch.cat((target, absolute, center(target[:, [0, 4, 7, 8, 9, 10, 11]])), dim=1)
    return inputs, labels, pack


def serve(prediction):
    raw = prediction[:, :len(LABELS)].clone()
    change = prediction[:, len(LABELS) + len(STYLES):]
    selected = [0, 4, 7, 8, 9, 10, 11]
    raw[:, selected] += .5 * center(change - raw[:, selected])
    return raw


def scores(name, data, prediction):
    _, _, pack = data
    x, y = inspect(pack)
    estimates = serve(prediction)
    values = measure(y)
    score = evaluate(name, (x, values, None), estimates)
    score["labels"] = LABELS
    score["weights"] = [.42, .26, .22, .10]
    score["replies"] = STYLES
    score["contrastFeatures"] = CONTRASTS
    score["trials"] = len(y) * len(STYLES)
    score["seeds"] = len(pack[2][:, 0].unique())
    score["all"] = dict(mean=values.mean(0).tolist(), flatRMSE=values.std(0, unbiased=False).tolist())
    def correlation(u, v):
        return [float(np.corrcoef(a, b)[0, 1]) if a.std() and b.std() else None
                for a, b in zip(u.numpy().T, v.numpy().T)]
    score["correlation"] = correlation(values, estimates)
    score["contrastCorrelation"] = correlation(center(values), center(estimates))
    truth, predicted = [v.reshape(-1, 3, len(LABELS)).numpy() for v in (values, estimates)]
    i = np.arange(len(truth))
    def choice(j):
        k = LABELS.index(j)
        sign = -1 if j in ["safest", "noCleanEscape", "fall", "harm"] else 1
        result = truth[:, :, k]
        which = (predicted[:, :, k] * sign).argmax(1)
        observed = result[i, which]
        oracle = (result * sign).max(1) * sign
        return dict(uniform=float(result.mean()), static=float(result[:, 0].mean()),
                    learned=float(observed.mean()), oracle=float(oracle.mean()),
                    ranks=np.bincount(which, minlength=3).tolist())
    score["choice"] = {key: choice(key) for key in [
        "spread", "regret", "costOfStaying", "contest", "safest", "danger", "noCleanEscape"]}
    return score


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "grounds", range(START + a, START + b), digest))
               for name, (a, b) in SPLITS.items()}
    return train("grounds", samples, work, steps=3600, batch=256,
                 digest=digest.hexdigest(), metrics=scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
