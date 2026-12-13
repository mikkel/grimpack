"""What changes if the same towers defend the same floor in new places?

Inputs stop before the knight commits to Begin. Labels are the outcomes
of real nights from plots.js. Match on the seed, location in the trial,
proposal, bell and every bit of the pre-draft battlefield description.
The grouping information is never an inference input.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
from paired import coefficient, effect
from fit_grounds import START, SPLITS, STYLES, WEIGHTS
from routed import read, train, evaluate


def join(work, plots, start=0, stop=1600):
    def load(path, shape):
        header = np.fromfile(path, "<u4", 3)
        if tuple(header) != shape:
            raise ValueError(f"Record shape mismatch in {path}")
        return np.fromfile(path, "<f4", offset=12).reshape(-1, shape[0]+shape[2])

    for k in range(start, stop):
        seed = START+k
        observed = load(work/f"defense-{seed}.f32", (89, 109, 115))
        outcome = load(plots/f"grounds-{seed}.f32", (109, 6, 19))
        key = outcome[:, [115, 116, 117, 118, 119, 121]]
        if (len(outcome) % 12 or not np.all(key[:, 0] == seed) or
                not np.array_equal(key, observed[:, 198:]) or
                not np.array_equal(outcome[:, :109], observed[:, 89:198])):
            raise ValueError(f"Misaligned battlefield {seed}")
        data = np.hstack((observed[:, :89], outcome[:, 109:]))
        assert data.shape[1] == 108 and np.isfinite(data).all()
        with (work/f"garrison-{seed}.f32").open("wb") as f:
            np.array([89, 6, 19], dtype="<u4").tofile(f)
            data.astype("<f4", copy=False).tofile(f)


def center(y):
    a = y.view(-1, 4, y.shape[1])
    return (a-a.mean(1, keepdims=True)).reshape(y.shape)


def inspect(pack):
    x, y, m = pack
    if (x.shape[1], y.shape[1], m.shape[1]) != (89, 6, 13):
        raise ValueError("Incorrect defense record")
    rows = m.reshape(-1, 4, 13)
    assert torch.all(rows[:, :, 3] == torch.arange(4))
    assert torch.all(rows[:, :, [0, 1, 2, 4, 6]] == rows[:, :1, [0, 1, 2, 4, 6]])
    assert torch.all(x[:, 0].mul(10).round() == m[:, 1])
    assert torch.all(x[:, :36].reshape(-1, 4, 36) == x[::4, None, :36])
    assert torch.all((y >= 0) & (y <= 1))
    return x, y, y[:, :4] @ WEIGHTS


def prepare(pack):
    x, y, harm = inspect(pack)
    # Include both the absolute measures and how much a player could
    # change them by moving the same towers. Neither sees the play style.
    z = torch.cat((harm[:, None], y), dim=1)
    return x, torch.cat((z, 2*center(z)), dim=1), pack


def reading(raw):
    return raw[:, 0] + .5 * raw[:, 7]


def scores(name, data, prediction):
    x, y, harm = inspect(data[2])
    results = evaluate(name, data, prediction)
    r = harm.reshape(-1, 4).numpy()
    index = np.arange(len(r))
    ids = data[2][2][::4, 0].numpy()
    predicted = reading(prediction).reshape(-1, 4).numpy()
    best = predicted.argmin(1)
    def centered(v):
        return v - v.mean(1, keepdims=True)

    def measure(which):
        result = y.numpy().reshape(-1, 4, 6)[index, which]
        return {"harm": float(r[index, which].mean()), "fall": float(result[:, 2].mean()),
                "theft": float(result[:, 1].mean()), "damage": float(result[:, 0].mean()),
                "clean": float(((result[:, 1]+result[:, 2]) == 0).mean())}

    results["boards"] = len(r)
    results["seeds"] = len(np.unique(ids))
    results["stances"] = STYLES
    results["rank"] = np.bincount(best, minlength=4).tolist()
    results["contrast"] = coefficient(centered(predicted), centered(r))
    results["correlation"] = coefficient(prediction[:, 0].numpy(), harm.numpy())
    results["absolute"] = {k: measure(i) for i, k in enumerate(STYLES)}
    results["learned"] = measure(best)
    results["oracle"] = measure(r.argmin(1))
    results["paired"] = {k: effect(r[index, best] - r[:, i], ids) for i, k in enumerate(STYLES)}
    results["uniform"] = effect(r[index, best]-r.mean(1), ids)
    results["byNight"] = {}
    for n in range(1, 11):
        selected = (10*x[::4, 0]).round().numpy() == n
        if selected.any():
            results["byNight"][n] = effect((r[index, best]-r[:, 0])[selected], ids[selected])
    return results


def fit(work):
    digest = hashlib.sha256()
    packs = {label: prepare(read(work, "garrison", range(START+a, START+b), digest))
             for label, (a, b) in SPLITS.items()}
    return train("garrison", packs, work, steps=3200, batch=192,
                 digest=digest.hexdigest(), metrics=scores,
                 cohorts=((START, SPLITS),), dims=(28, 12, 20))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    parser.add_argument("--join", type=Path, help="Path to the paired plots, before fitting")
    args = parser.parse_args()
    if args.join:
        join(args.work, args.join)
    fit(args.work)
