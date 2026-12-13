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
# Two distinct outcomes. Crowding an exposed knight and forcing a
# dodge now are valuable. In a screen, keeping the original pack on
# the field also buys the thief time or covers a binding caster.
PRESSURE = [.14, .12, 0, .08, .38, .09, 0, 0, .06, .035, 0, .095, 0, 0]
SCREEN = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -.22, 0, 1, 0]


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


def formation(x):
    # x is a delayed public sighting. The last feature prices a screen.
    # It does not select a call. A committed order lasts 150 ticks even
    # if the weight would change on a more recent sighting.
    cover = torch.full_like(x[:, 0], .08)
    cover[(x[:, 17] > 0) & (x[:, 18] > 0) & (x[:, 18] < 1)] = .56
    cover[(x[:, 19] > 0) | (x[:, 20] > 0)] = 1.
    cover[x[:, 21] > 0] = 1.2
    # Difficulty, elapsed time, nearby force, two dash observations,
    # the alignment of the wings, travel and distance to the thief.
    keys = [0, 2, 4, 12, 13, 19, 38, 39, 99, 101]
    lengths = [(x[:, j:j+2]**2).sum(1).sqrt() for j in [26, 67]]
    return torch.cat((x[:, keys], torch.stack([*lengths, cover], 1)), 1)


def center(v):
    return v - v.mean(1, keepdims=True)


def consequences(y, w):
    a = y @ torch.tensor(PRESSURE)
    b = y @ torch.tensor(SCREEN)
    return a, b, a + b*w[:, None, None]


def prepare(pack):
    x, y, _ = inspect(pack)
    z = formation(x)
    a, b, cost = consequences(y, z[:, -1])
    # Across stances, what changes when the pack switches orders?
    # Within each order, what changes when the knight switches stance?
    # All 21 outputs are measured contrasts, never a best-action label.
    within = cost - cost.mean(2, keepdims=True)
    labels = torch.cat((
        5*center(a.mean(2)), 8*center(b.mean(2)), 5*within.flatten(1),
        5*center(a.mean(1)), 8*center(b.mean(1)),
    ), dim=1)
    return z, labels, pack


def serve(p, w):
    # Reduce variance on individual cells by averaging the within-row
    # effects and the pooled effects for the same reply.
    attack = center(p[:, :3])/5 + center(p[:, 3:6])/8*w[:, None]
    mat = p[:, 6:15].reshape(-1, 3, 3)/5
    reply = mat - mat.mean(2, keepdims=True)
    pooled = center(p[:, 15:18])/5 + center(p[:, 18:21])/8*w[:, None]
    return attack[:, :, None] + (reply + pooled[:, None, :])*.5


def choose(matrix):
    # Hunters plan for a strong reply 70% of the time and for a
    # knight who holds course otherwise. A call is always public.
    row = (.70 * matrix.min(2) + .30 * matrix[:, :, 0]).argmax(1)
    col = matrix[np.arange(len(row)), row].argmin(1)
    return row, col


def contest(guess, risk, y, meta, cover):
    # Follow a chosen formation with the response predicted for that
    # formation. Do this afresh for every baseline. The perfect response
    # below is an offline bound and never touches an actual decision.
    seeds = meta[:, 0, 0, 0]
    i = np.arange(len(risk))
    order, reply = choose(guess)
    baseline = (cover > .3).astype(int)+1
    responses = guess.argmin(2)
    answered = np.take_along_axis(risk, responses[:, :, None], axis=2)[:, :, 0]
    actual = .70*answered + .30*risk[:, :, 0]
    worst = .70*risk.min(2) + .30*risk[:, :, 0]
    chosen = actual[i, order]
    yours = risk[i, order, reply]

    def compare(delta):
        return effect(delta, seeds)

    def counts(k):
        return np.bincount(k, minlength=3).tolist()

    contrast = risk - risk.mean((1, 2), keepdims=True)
    return {
        "seeds": len(np.unique(seeds)), "decisions": len(i),
        "choice": counts(order), "response": counts(reply),
        "joint": np.bincount(3*order+reply, minlength=9).reshape(3, 3).tolist(),
        "attackCorrelation": coefficient(contrast.mean(2), guess.mean(2)),
        "replyCorrelation": coefficient(contrast.mean(1), guess.mean(1)),
        "attackVsUniform": compare(chosen-actual.mean(1)),
        "attackVsFlank": compare(chosen-actual[:, 0]),
        "attackVsRush": compare(chosen-actual[:, 1]),
        "attackVsFeint": compare(chosen-actual[:, 2]),
        "attackVsRushUnlessScreen": compare(chosen-actual[i, baseline]),
        "attackVsPerfect": compare(worst[i, order]-worst[:, 0]),
        "attackVsUnchanged": compare(risk[i, order, 0]-risk[:, 0, 0]),
        "attackDamageHP": compare(meta[i, order, 0, 5]-meta[:, 0, 0, 5]),
        "replyVsUnchanged": compare(yours-risk[i, order, 0]),
        "replyVsUniform": compare(yours-risk[i, order].mean(1)),
        "replyVsKite": compare(yours-risk[i, order, 2]),
        "replyDamageHP": compare(meta[i, order, reply, 5]-meta[i, order, 0, 5]),
        "replyContact": compare(y[i, order, reply, 1]-y[i, order, 0, 1]),
    }


def scores(name, data, prediction):
    z, target, pack = data
    _, y, meta = inspect(pack)
    score = evaluate(name, data, prediction)
    w = z[:, -1]
    guess = serve(prediction, w).numpy()
    _, _, risk = consequences(y, w)
    risk = risk.numpy()
    y, meta, w = y.numpy(), meta.numpy(), w.numpy()
    contrast = risk - risk.mean((1, 2), keepdims=True)
    order, reply = choose(guess)
    i = np.arange(len(risk))
    score.update(labels=LABELS, orders=ORDERS, replies=REPLIES, pressure=PRESSURE, screen=SCREEN,
                 trials=len(i)*9, payoff=risk.mean(0).tolist(),
                 flatRMSE=target.square().mean(0).sqrt().tolist(),
                 correlation=coefficient(contrast, guess),
                 changedDamage=int((np.ptp(meta[:, :, :, 5], (1, 2)) > 0).sum()),
                 changedContact=int((np.ptp(y[:, :, :, 1], (1, 2)) > 0).sum()))

    def summary(rows, columns):
        data = y[i, rows, columns]
        mat = meta[i, rows, columns]
        return dict(risk=float(risk[i, rows, columns].mean()),
                    damageHP=float(mat[:, 5].mean()), hits=float(mat[:, 7].mean()),
                    **dict(zip(LABELS, data.mean(0).tolist())))

    score["fixed"] = {o: {r: summary(a, b) for b, r in enumerate(REPLIES)}
                      for a, o in enumerate(ORDERS)}
    score["live"] = {
        "attacker": summary(order, 0),
        "both": summary(order, reply),
        "oracle": summary(*choose(risk)),
        **contest(guess, risk, y, meta, w),
    }
    double = meta[:, 0, 0, 0] >= DOUBLE
    score["seeds"] = score["live"]["seeds"]
    for group, mask in (("double", double), ("other", ~double),
                        ("screened", w > .3), ("open", w <= .3)):
        if mask.any():
            score[group] = contest(guess[mask], risk[mask], y[mask], meta[mask], w[mask])
    return score


def fit(work):
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "calls", seeds_for(name), digest))
               for name in SPLITS}
    return train("calls", samples, work, steps=3000, batch=192,
                 digest=digest.hexdigest(), metrics=scores,
                 cohorts=((START, SPLITS), (DOUBLE, DOUBLE_SPLITS)), dims=(20, 10, 16))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
