"""Foes commit first. Predict the consequences of all three replies.

Each sample comes from the same delayed, public sighting of the knight.
It is repeated through three formations and three legal replies. Keep
all nine outcomes together both in fitting and in evaluation. No position
from a simulated future and no pilot identifier enters the observation.
"""
import argparse
from pathlib import Path
import hashlib

import numpy as np
import torch
from paired import effect, coefficient
from routed import read, train, evaluate

START = 2210058
SPLITS = {"train": (0, 1458), "guard": (1458, 1620),
          "validation": (1620, 1836), "test": (1836, 2160)}
DOUBLE = 2264058
DOUBLE_SPLITS = {"train": (0, 1152), "guard": (1152, 1296),
                 "validation": (1296, 1440), "test": (1440, 1728)}
LABELS = ["damage", "contact", "theft", "death", "near", "hazards",
          "kills", "done", "dash", "bell", "ash", "thief", "survivors", "exposure"]
ORDERS = ["flank", "rush", "feint"]
REPLIES = ["read", "break", "kite"]
# Enemies value unprotected contact and crowding as well as actual
# damage. A quick death fills the remaining exposure measurements.
COST = [.24, .12, .09, .10, .29, .10, 0, 0, .06, 0, 0, 0, 0, 0]


def seeds_for(split):
    # Retain an independent test set within each population. The second
    # collection uses the knight with ParticleGAN footwork. Keep the
    # original, varied population too so we see fallible defenders.
    a, b = SPLITS[split]
    c, d = DOUBLE_SPLITS[split]
    return [*range(START+a, START+b), *range(DOUBLE+c, DOUBLE+d)]


def inspect(pack):
    x, y, meta = pack
    if (x.shape[1], y.shape[1], meta.shape[1]) != (112, 14, 9):
        raise ValueError("Wrong record type")
    if not len(x) or len(x) % 9 or not torch.all((y >= 0) & (y <= 1)):
        raise ValueError("Incomplete duel")
    assert torch.all(x.view(-1, 9, 112) == x[::9, None, :])
    m = meta.view(-1, 3, 3, 9)
    for i in [0, 1, 4, 6]:
        assert torch.all(m[:, :, :, i] == m[:, 0:1, 0:1, i])
    assert torch.all(m[:, :, :, 2] == torch.arange(3)[None, :, None])
    assert torch.all(m[:, :, :, 3] == torch.arange(3))
    assert torch.all((10*x[:, 1]).round() == meta[:, 1])
    return x[::9], y.view(-1, 3, 3, 14), m


def prepare(pack):
    x, y, m = inspect(pack)
    risk = y @ torch.tensor(COST)
    contrast = risk - risk.mean((1, 2), keepdims=True)
    # First nine outputs are the actual differences, relative to the
    # mean at this sighting. Predict marginal effects of either change
    # as auxiliary tasks. Scale small contrasts before normalisation.
    labels = torch.cat((4*contrast.flatten(1), 6*contrast.mean(2), 6*contrast.mean(1),
                        y.mean((1, 2))[:, [0, 1, 2, 3, 4, 5, 6, 8, 9]]), dim=1)
    return x, labels, pack


def serve(prediction):
    return prediction[:, :9].reshape(-1, 3, 3) / 4


def choose(matrix):
    # Hunters plan for a strong reply 70% of the time and for a
    # knight who holds course otherwise. A call is always public.
    row = (.70 * matrix.min(2) + .30 * matrix[:, :, 0]).argmax(1)
    col = matrix[np.arange(len(row)), row].argmin(1)
    return row, col


def scores(name, data, prediction):
    _, target, pack = data
    x, y, meta = [v.numpy() for v in inspect(pack)]
    score = evaluate(name, data, prediction)
    guess = serve(prediction).numpy()
    risk = y @ COST
    contrast = risk - risk.mean((1, 2), keepdims=True)
    order, reply = choose(guess)
    seeds = meta[:, 0, 0, 0]
    i = np.arange(len(risk))
    zero = np.zeros_like(i)
    score.update(labels=LABELS, orders=ORDERS, replies=REPLIES, cost=COST,
                 seeds=len(np.unique(seeds)), trials=len(risk)*9,
                 payoff=risk.mean(0).tolist(),
                 flatRMSE=target.square().mean(0).sqrt().tolist(),
                 correlation=coefficient(contrast, guess),
                 attackCorrelation=coefficient(contrast.mean(2), guess.mean(2)),
                 replyCorrelation=coefficient(contrast.mean(1), guess.mean(1)),
                 changedDamage=int((np.ptp(meta[:, :, :, 5], (1, 2)) > 0).sum()),
                 changedContact=int((np.ptp(y[:, :, :, 1], (1, 2)) > 0).sum()))
    def summary(rows, columns):
        data = y[i, rows, columns]
        mat = meta[i, rows, columns]
        return dict(risk=float(risk[i, rows, columns].mean()),
                    damageHP=float(mat[:, 5].mean()), hits=float(mat[:, 7].mean()),
                    **dict(zip(LABELS, data.mean(0).tolist())))
    def replies(rows):
        return guess[i, rows].argmin(1)
    def value(rows):
        # Against its own predicted opponent, using the actual outcomes.
        return .7*risk[i, rows, replies(rows)] + .3*risk[i, rows, zero]
    def worst(rows):
        return .7*risk[i, rows].min(1) + .3*risk[i, rows, zero]
    base = np.tile(np.arange(3), (len(i), 1))
    score["fixed"] = {o: {r: summary(a, b) for b, r in enumerate(REPLIES)}
                      for a, o in enumerate(ORDERS)}
    score["live"] = {
        "attacker": summary(order, zero),
        "both": summary(order, reply),
        "defender": summary(zero, replies(zero)),
        "oracle": summary(*choose(risk)),
        "choice": np.bincount(order, minlength=3).tolist(),
        "response": np.bincount(reply, minlength=3).tolist(),
        "joint": np.bincount(3*order+reply, minlength=9).reshape(3, 3).tolist(),
        "attackVsUnchanged": effect(risk[i, order, 0] - risk[i, 0, 0], seeds),
        "attackVsReply": effect(value(order) - value(zero), seeds),
        "attackVsPerfect": effect(worst(order) - worst(zero), seeds),
        "replyVsUnchanged": effect(risk[i, order, reply] - risk[i, order, 0], seeds),
        "attackVsUniform": effect(value(order) - np.stack([value(a) for a in base.T]).mean(0), seeds),
        "replyVsUniform": effect(risk[i, order, reply] - risk[i, order].mean(1), seeds),
    }
    return score


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "calls", seeds_for(name), digest))
               for name in SPLITS}
    return train("calls", samples, work, steps=3000, batch=192,
                 digest=digest.hexdigest(), metrics=scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
