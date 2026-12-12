"""Predict the coming musical phrase from visible events, 6 2/3 times a second.

A contact is damage or a ward breaking. A reaction also counts a dash or
Knell. No label is used to change a creature or a combat rule. Measure the
same moments with the previous conductor and a moving-crowd baseline.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
from routed import evaluate, read, train

START = 758100
# A whole seed goes to just one part. The first 320 use the rotating
# attack orders. Validation and test hear only the trained thief.
SPLITS = {"train": (0, 560), "guard": (560, 640),
          "validation": (640, 720), "test": (720, 800)}
LABELS = ["contact45", "contact90", "reaction45", "meanNearby27to72"]


def auc(score, target):
    # Mann-Whitney with half credit for ties, including saturation.
    order = np.argsort(score, kind="stable")
    values = score[order]
    at = np.flatnonzero(np.r_[True, values[1:] != values[:-1]])
    count = np.diff(np.r_[at, len(values)])
    rank = np.repeat(at + (count + 1) / 2, count)
    positive = target[order] != 0
    n = int(positive.sum())
    return float((rank[positive].sum() - n * (n + 1) / 2) / (n * (len(values) - n)))


def comparison(estimate, actual, binary=True):
    score = dict(mean=float(estimate.mean()), std=float(estimate.std()),
                 corr=float(np.corrcoef(estimate, actual)[0, 1]))
    if binary:
        score["auc"] = auc(estimate, actual)
    # Keep ties together. In particular the original pressure can
    # saturate for more than ten percent of ticks.
    top = estimate >= np.quantile(estimate, .90)
    score["topShare"] = float(top.mean())
    score["topActual"] = float(actual[top].mean())
    return score


def scores(name, data, prediction):
    x, y, meta = data
    result = evaluate(name, data, prediction)
    actual = y.numpy()
    predicted = prediction.clamp(0, 1).numpy()
    nearby, pressure, night, _, seed = meta.numpy().T
    result["seeds"] = len(np.unique(seed))
    result["labels"] = LABELS

    def group(mask):
        report = dict(rows=int(np.sum(mask)))
        for i, label in enumerate(LABELS):
            goal, estimate = actual[mask, i], predicted[mask, i]
            report[label] = {
                "rate": float(goal.mean()),
                "constantRmse": float(goal.std()),
                "boundedRmse": float(np.mean((estimate - goal) ** 2) ** .5),
                "model": comparison(estimate, goal, i < 3),
                "original": comparison(pressure[mask], goal, i < 3),
                "nearby": comparison(nearby[mask], goal, i < 3),
            }
        return report

    hard = x[:, 1].numpy() > .5
    result["all"] = group(night > 0)
    result["vigil"] = group(~hard)
    result["torment"] = group(hard)
    # Is it still useful where current crowding is low?
    result["sparse"] = group(nearby < .08)
    return result


def fit(work):
    digest = hashlib.sha256()
    samples = {}
    for name, (a, b) in SPLITS.items():
        data = read(work, "pulse", range(START + a, START + b), digest)
        x, y, m = data
        assert x.shape[1] == 44 and y.shape[1] == 4 and m.shape[1] == 5
        assert torch.all((y >= 0) & (y <= 1))
        assert torch.all(y[:, 0] <= y[:, 1]) and torch.all(y[:, 0] <= y[:, 2])
        assert len(m[:, -1].unique()) == b - a
        samples[name] = data
    return train("pulse", samples, work, steps=3400, batch=256,
                 digest=digest.hexdigest(), metrics=scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
