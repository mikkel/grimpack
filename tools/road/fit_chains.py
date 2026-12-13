"""What can a chain catch, and will its post hold?

An observation ends before spending the free wall or any ash. Historical
and alternative placements are treated alike. Compare posts from the same
opening separately from the problem of predicting very different nights.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
from paired import coefficient, effect
from routed import read, train, evaluate

START = 3316110
SPLITS = {"train": (0, 1296), "guard": (1296, 1440),
          "validation": (1440, 1632), "test": (1632, 1920)}
LABELS = ["trips", "early", "standing", "stock", "remaining",
          "duration", "thief", "crack", "special", "whole"]
LIMIT = 12


def groups(pack):
    x, y, m = pack
    assert (x.shape[1], y.shape[1], m.shape[1]) == (69, len(LABELS), 15)
    starts = torch.where(m[:, 4] == 0)[0]
    sizes = m[starts, 3].long()
    assert torch.all((sizes >= 2) & (sizes <= 5))
    first = torch.repeat_interleave(starts, sizes)
    assert len(first) == len(x)
    assert torch.equal(m[:, 4], torch.arange(len(x))-first)
    assert torch.equal(x[:, :15], x[first, :15])
    for i in (0, 1, 2, 3, 8, 14):
        assert torch.equal(m[:, i], m[first, i])
    assert torch.equal((10*x[:, 1]).round(), m[:, 2])
    assert torch.equal(x[:, 33], m[:, 7])
    assert torch.equal(x[:, 63] > 0, m[:, 7] > 0)
    assert torch.equal(x[:, 11], m[:, 14])
    assert torch.all((y >= 0) & (y <= 1))
    assert torch.all(y[:, 1] <= y[:, 0])
    assert torch.all(y[:, 2] == (y[:, 3] > 0))
    assert torch.all(y[:, 4] <= y[:, 3])
    assert torch.all(y[:, 7] <= y[:, 6])
    assert torch.all(y[:, 9] == (m[:, 10] == 0))
    return starts, sizes


def prepare(pack):
    x, y, _ = pack
    groups(pack)
    return x, y, pack


def rank(y):
    crowd = y[:, 0]
    guard = (.40*y[:, 6] + .35*y[:, 7] + .10*y[:, 2] + .15*y[:, 3])
    return crowd, guard


def metrics(y, predicted, m, starts, sizes, secured):
    # Report all achieved snares for the crowd objective. For a guard,
    # compare only among actual geometric crossings of the thief route.
    eligible = m[:, 7] > 0
    group = np.repeat(np.arange(len(starts)), sizes)
    protects = np.add.reduceat(eligible.astype(int), starts)
    seeds = m[starts, 0]
    columns = m[:, 4].astype(int)
    crowd, guard = rank(predicted.clip(0, 1))
    ids = np.arange(len(starts))

    def best(values):
        choices = np.full((len(starts), 5), -np.inf)
        choices[group, columns] = values
        return starts+choices.argmax(1)

    horde = best(crowd)
    ward = best(np.where(eligible, guard, -np.inf))
    choose = np.where((protects > 0) & ~secured, ward, horde)
    panels = dict(trips=LIMIT*y[:, 0], standing=y[:, 2], stock=y[:, 3],
                  catch=y[:, 6], crack=y[:, 7], theft=m[:, 12], loss=m[:, 13])

    def summarize(pick, subset=ids, cross=False):
        rows = starts[subset]
        trials = pick[subset]
        def compare(out):
            avg = (np.add.reduceat(np.where(eligible, out, 0.), starts)[subset] /
                   protects[subset] if cross else np.add.reduceat(out, starts)[subset]/sizes[subset])
            a = out[trials]
            return {"actual": float(a.mean()), "control": float(avg.mean()),
                    "vsUniform": effect(a-avg, seeds[subset]),
                    "vsOriginal": effect(a-out[rows], seeds[subset])}
        return {"decisions": len(rows), "changed": int(np.sum(trials != rows)),
                **{k: compare(v) for k, v in panels.items()}}

    report = {"crowd": summarize(horde), "choice": summarize(choose)}
    multi = ids[protects >= 2]
    if len(multi):
        report["guard"] = summarize(ward, multi, True)
    return report


def scores(name, data, prediction):
    report = evaluate(name, data, prediction)
    raw = data[2]
    starts, sizes = (v.numpy() for v in groups(raw))
    x, y, m = (v.numpy() for v in raw)
    p = prediction[:, :len(LABELS)].numpy()
    # An early death censors the stake at the end of the observation.
    # Exclude it when estimating wear at a scheduled arrival.
    seen = m[:, 9] >= m[:, 8]
    group = np.repeat(np.arange(len(starts)), sizes)

    def contrast(v):
        return v - (np.add.reduceat(v, starts, axis=0)/sizes[:, None])[group]

    def corr(a, b):
        return [coefficient(u, v) for u, v in zip(a.T, b.T)]
    dif = (p.clip(0, 1)-y).astype(np.float64)
    report.update(labels=LABELS, boards=len(starts), seeds=len(np.unique(m[:, 0])),
                  corr=corr(p, y), withinBoardCorr=corr(contrast(p), contrast(y)),
                  observedBeforeEnd=int(seen.sum()),
                  intercepts=int(m[:, 7].sum()), catches=int(y[:, 6].sum()),
                  earlyBreaks=int(np.sum((m[:, 7] > 0) & seen & (y[:, 2] == 0))),
                  maeTrips=float(np.abs(dif[:, 0]).mean()*LIMIT),
                  maeStock=float(np.abs(dif[seen, 3]).mean()),
                  mean=y.mean(0).tolist(), predicted=p.clip(0, 1).mean(0).tolist(),
                  **metrics(y, p, m, starts, sizes, x[starts, 14] > 0))
    return report


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "chains", range(START+a, START+b), digest))
               for name, (a, b) in SPLITS.items()}
    return train("chains", samples, work, steps=3200, batch=256, metrics=scores,
                 digest=digest.hexdigest(), cohorts=((START, SPLITS),))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
