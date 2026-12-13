"""Learn which pick changes *this* night's outcome, at the real dealer.

Three or four futures share the same pack and starting position. Each is
played through the evening by the same player. Never teach the policy to
imitate the pilot or its own recommendation. Only measured consequences
are targets. A run, including later purchases, belongs to one block.
"""
import argparse
from pathlib import Path
import hashlib

import numpy as np
import torch
from paired import effect, coefficient
from routed import read, train, evaluate

START = 2735200
SPLITS = {"train": (0, 1728), "guard": (1728, 1944),
          "validation": (1944, 2160), "test": (2160, 2592)}
LABELS = ["fall", "theft", "loss", "wounds", "worstWounds", "time", "near", "crowd"]
# Pre-declared utilities. A consequence is counted only through the
# next dawn. A spent revival or missed synergy can still matter later.
COST = {
    "all": [.32, .21, .07, .12, .10, .10, .05, .03],
    "fire": [.22, .60, .01, .03, .01, .05, .05, .03],
    "health": [.38, .06, .04, .23, .21, .02, .04, .02],
    "speed": [.18, .10, .02, .01, .03, .48, .09, .09],
}
CONTEXT = 55


def groups(pack, heads=8):
    x, y, m = pack
    if (x.shape[1], y.shape[1], m.shape[1]) != (115, heads, 15):
        raise ValueError("Wrong record type")
    starts = torch.where(m[:, 4] == 0)[0]
    sizes = m[starts, 3].long()
    assert len(starts) > 0 and torch.all((sizes == 3) | (sizes == 4))
    assert sizes.sum() == len(x)
    assert torch.equal(starts, sizes.cumsum(0)-sizes)
    group = torch.arange(len(starts)).repeat_interleave(sizes)
    common = starts[group]
    assert torch.all(x[:, :CONTEXT] == x[common, :CONTEXT])
    for i in (0, 1, 2, 3, 7, 8):
        assert torch.all(m[:, i] == m[common, i])
    assert torch.all(m[:, 4] == torch.arange(len(x))-common)
    assert torch.all((m[:, 7] >= 0) & (m[:, 7] < m[:, 3]))
    assert torch.all((y >= 0) & (y <= 1))
    return group, starts, sizes


def center(a, group, sizes):
    sums = torch.zeros(len(sizes), a.shape[1]).index_add_(0, group, a)
    return a - (sums / sizes[:, None])[group]


def prepare(pack):
    x, y, m = pack
    group, starts, sizes = groups(pack)
    relative = center(x[:, CONTEXT:], group, sizes)
    inputs = torch.cat((x[:, :CONTEXT], relative * 2), dim=1)
    labels = center(y, group, sizes)
    return inputs, labels, pack


def scores(name, data, prediction, fields=LABELS, costs=COST):
    _, target, pack = data
    group, starts, sizes = groups(pack, len(fields))
    prediction = center(prediction, group, sizes)
    report = evaluate(name, data, prediction)
    report.update(labels=fields, costs=costs, packs=len(starts),
                  flatRMSE=target.square().mean(0).sqrt().tolist(),
                  correlation=[coefficient(a, b) for a, b in zip(target.T, prediction.T)])
    x, y, m = [v.numpy() for v in pack]
    starts = starts.numpy()
    sizes = sizes.numpy()
    positions = group.numpy()
    report["seeds"] = len(np.unique(m[:, 0]))
    report["choices"] = np.bincount(sizes, minlength=5).tolist()[3:]
    report["paid"] = int(m[starts, 8].sum())
    report["original"] = np.bincount(m[starts, 7].astype(int), minlength=4).tolist()
    out = np.column_stack((y, m[:, 9:]))
    labels = fields + ["hpOut", "rawDamage", "minHP", "seconds", "ash", "hits"]

    def reduce(a):
        return np.add.reduceat(a, starts, axis=0) / (sizes[:, None] if a.ndim == 2 else sizes)

    def best(cost):
        # Mask a fourth option if the player was only dealt three.
        matrix = np.full((len(starts), 4), np.inf)
        matrix[positions, m[:, 4].astype(int)] = cost
        return starts + matrix.argmin(1)

    baseline = starts + m[starts, 7].astype(int)
    rarity = best(-m[:, 6])
    match = {}
    for role, weights in costs.items():
        truth = y @ weights
        guess = prediction.numpy() @ weights
        chosen = best(guess)
        oracle = best(truth)
        seeds = m[starts, 0]
        def summary(cost, outcomes):
            return {"cost": float(cost.mean()), **dict(zip(labels, outcomes.mean(0).tolist()))}
        def policy(index):
            return summary(truth[index], out[index])
        match[role] = dict(
            learned=policy(chosen), uniform=summary(reduce(truth), reduce(out)),
            original=policy(baseline), rarity=policy(rarity), oracle=policy(oracle),
            changes=int((chosen != baseline).sum()),
            relativeToUniform=effect(truth[chosen]-reduce(truth), seeds),
            relativeToOriginal=effect(truth[chosen]-truth[baseline], seeds),
            top=float((truth[chosen] == truth[oracle]).mean()),
            correlation=coefficient(target.numpy() @ weights, guess),
            picks=np.bincount(m[chosen, 5].astype(int), minlength=24).tolist())
    report["choice"] = match
    return report


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "embers", range(START + a, START + b), digest))
               for name, (a, b) in SPLITS.items()}
    return train("embers", samples, work, steps=3600, batch=256,
                 digest=digest.hexdigest(), metrics=scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
