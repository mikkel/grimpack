"""Which card should a knight carry all the way to Vesper?

Each observation is a real open pack. No future draft, random state,
route, controller type, or outcomes are inputs. For every legal choice,
replay the rest of the game with the same controller and random state.
The future may change with the choice. All packs from a seed stay together.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
import fit_embers as dawn
from routed import read, train

START = 3025400
SPLITS = {"train": (0, 2160), "guard": (2160, 2380),
          "validation": (2380, 2600), "test": (2600, 3000)}
LABELS = dawn.LABELS + ["defeat", "nightsMissed", "firesDark", "finalWounds",
                        "meanLoss", "peakLoss", "meanNear", "meanCrowd"]
# All eight immediate targets are auxiliary. Compare primarily on
# winning the game. Leave a smaller stake in keeping the fires bright.
COST = {"last": [0.] * 8 + [.62, .08, .10, .12, .08, 0., 0., 0.],
        "survival": [0.] * 8 + [1.] + [0.] * 7}


def inspect(pack):
    x, y, meta = pack
    group, starts, sizes = dawn.groups(pack, len(LABELS))
    assert torch.equal(x[:, 1].mul(10).round(), meta[:, 2])
    assert torch.all(meta[:, 2] < 10)
    assert torch.all((y[:, 9] > 0) == (y[:, 8] > 0))
    assert torch.all(y[:, 0] <= y[:, 8])
    assert torch.all(y[:, 12] <= y[:, 13])
    assert torch.all((y[:, 10] < 1) | (y[:, 8] > 0))
    return group, starts, sizes


def prepare(pack):
    x, y, meta = pack
    group, starts, sizes = inspect(pack)
    k = dawn.CONTEXT
    context = x[:, :k]
    choices = dawn.center(x[:, k:], group, sizes)
    # Center changes in card effects over just this menu. A card on its
    # own cannot tell the player which alternative they are giving up.
    inputs = torch.cat((context, choices * 2), dim=1)
    return inputs, dawn.center(y, group, sizes), pack


def scores(name, data, prediction):
    x, y, m = data[2]
    report = dawn.scores(name, data, prediction, LABELS, COST)
    _, starts, _ = inspect(data[2])
    def changes(column):
        out = y[:, column].numpy()
        return int((np.maximum.reduceat(out, starts) != np.minimum.reduceat(out, starts)).sum())
    report.update(winnerChanges=changes(8), lightChanges=changes(10), dawnChanges=changes(0))
    return report


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "vow", range(START + a, START + b), digest))
               for name, (a, b) in SPLITS.items()}
    return train("vow", samples, work, steps=3600, batch=256, digest=digest.hexdigest(),
                 metrics=scores,
                 cohorts=((START, SPLITS),))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
