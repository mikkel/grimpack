"""Identify a *past* defense using only its visible footprint.

Same seed, draft and budget for all four labels. Sometimes several rules
put every tower on the same tile. Preserve the conflict instead of letting
a target leak into the observation. Never label the next real player move.
"""
from pathlib import Path
import argparse
import hashlib

import torch
from routed import read, train, evaluate

START = 794400
SPLITS = {"train": (0, 320), "guard": (320, 368),
          "validation": (368, 416), "test": (416, 512)}
ORDERS = ["adapt", "stay", "crowd", "flame"]


def probabilities(x, y):
    p = y.clamp(0, 1)
    # With no returning towers these two scripts are the same rule.
    first = x[:, 1] == 0
    p[first, :2] = p[first, :2].mean(1, keepdim=True)
    return (p + .01) / (p.sum(1, keepdim=True) + .04)


def scores(name, data, prediction):
    x, target, meta = data
    score = evaluate(name, data, prediction)
    if not torch.equal(meta[:, 1].long(), target.argmax(1)):
        raise ValueError("Expected four ordered placement rules")
    assert torch.all(meta[:, 1].reshape(-1, 4) == torch.arange(4))
    assert torch.all(meta[:, 2].reshape(-1, 4) == meta[::4, 2:3])
    p = probabilities(x, prediction)
    score["orders"] = ORDERS
    score["seeds"] = len(torch.unique(meta[:, 2]))
    score["boards"] = len(target) // 4
    # A small read using only carried towers, fire cover and chains,
    # with no cross-night smoothing. Compare both as classifiers.
    stay = x[:, 2].where(x[:, 1] > 0, .4)
    guard = x[:, 11]
    wall = x[:, 20]
    prior = torch.stack([.28+.34*(1-stay)+.23*wall, .12+.9*stay,
                         .1+.6*(1-guard)*(1-.5*wall), .1+.78*guard], 1)
    prior = prior / prior.sum(1, keepdim=True)
    def summarize(mask):
        y = target[mask]
        # Count true aliases within the same checkpoint only.
        blocks = x[mask].reshape(-1, 4, x.shape[-1])
        matches = (blocks[:, :, None, :] == blocks[:, None, :, :]).all(-1)
        optimum = 1 / matches.sum(-1).float()
        def measure(estimate):
            z = estimate[mask]
            return {
                "correct": (z.argmax(1)==y.argmax(1)).float().mean().item(),
                "brier": (z-y).square().sum(1).mean().item(),
                "confidence": z.max(1).values.mean().item(),
                "meanMassByRule": z.reshape(-1, 4, 4).mean(0).tolist(),
            }
        return dict(rows=len(y), boards=len(blocks),
                    maxIfOnlyIdenticalPlacementsAmbiguous=optimum.mean().item(),
                    uniformBrier=.75, model=measure(p), coverage=measure(prior))
    score["all"] = summarize(meta[:, 0] >= 1)
    score["first"] = summarize(meta[:, 0] == 1)
    score["later"] = summarize(meta[:, 0] >= 2)
    return score


def fit(work):
    digest = hashlib.sha256()
    samples = {name: read(work, "habit", range(START+a, START+b), digest)
               for name, (a, b) in SPLITS.items()}
    return train("habit", samples, work, steps=3000, batch=256,
                 digest=digest.hexdigest(), metrics=scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    fit(args.folder)
