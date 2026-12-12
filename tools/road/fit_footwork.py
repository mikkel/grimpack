"""Likelihood of an actual blow, a broken ward or crowding after a step.

Include randomly chosen and ordinary steps. Keep complete runs on one
side of each split. These are observations under exploration. Use
separate paired campaigns to evaluate the deployed control policy.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
from routed import read, train, evaluate
from fit_pulse import auc

START = 3821900
SPLITS = {"train": (0, 800), "guard": (800, 928),
          "validation": (928, 1056), "test": (1056, 1280)}
LABELS = ["contact12", "contact24", "contact42", "harm", "crowd"]


def metrics(name, data, prediction):
    x, y, m = [v.numpy() for v in data]
    p = prediction.clamp(0, 1).numpy()
    danger, explore, night, tick, seeds = m.T
    report = evaluate(name, data, prediction)
    report["seeds"] = len(np.unique(seeds))
    report["labels"] = LABELS
    for label, mask in (("all", night > 0), ("usual", explore == 0), ("alternative", explore == 1),
                        ("torment", x[:, 0] > .5), ("vigil", x[:, 0] <= .5)):
        sub = {"rows": int(mask.sum())}
        for i in range(3):
            outcome = y[mask, i]
            forecast = p[mask, i]
            peak = forecast >= np.quantile(forecast, .9)
            sub[LABELS[i]] = {
                "observed": float(outcome.mean()), "meanForecast": float(forecast.mean()),
                "topDecileObserved": float(outcome[peak].mean()),
                "modelAuc": float(auc(forecast, outcome)),
                "oldDangerAuc": float(auc(danger[mask], outcome)),
                "brier": float(np.mean((forecast - outcome)**2)),
            }
        report[label] = sub
    return report


def fit(folder, steps=4600):
    torch.set_num_threads(1)
    h = hashlib.sha256()
    samples = {}
    for label, (a, b) in SPLITS.items():
        x, y, meta = read(folder, "footwork", range(START+a, START+b), h)
        assert x.shape[1] == 45 and y.shape[1] == len(LABELS) and meta.shape[1] == 5
        assert (y >= 0).all() and (y <= 1.00001).all()
        assert (y[:, :2] <= y[:, 1:3]).all()
        assert torch.allclose(10*x[:, 1], meta[:, 2])
        samples[label] = x, y, meta
    return train("footwork", samples, folder, steps=steps, batch=256, digest=h.hexdigest(), metrics=metrics)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    fit(parser.parse_args().folder)
