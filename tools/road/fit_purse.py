"""Which purchase will protect the fires through the next boss?

A pair is an upgrade and the pack it would rule out. The two branches
start from the same public state, including whatever price the dealer is
asking. The candidate learns only from differences in played outcomes.
It stays out of the game unless it earns its place against the simpler
strategy of taking the sealed pack.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import torch
import fit_embers as night
from paired import coefficient, effect
from routed import read, train, evaluate

START = 3798400
SPLITS = {"train": (0, 2016), "guard": (2016, 2232),
          "validation": (2232, 2448), "test": (2448, 2880)}
LABELS = night.LABELS + ["lostChapter", "nightsMissed", "firesTaken",
                         "endWounds", "meanLoss", "peakLoss", "meanNear", "meanCrowd"]
# Use the established pack objectives with both horizons ending at
# the next boss at the latest. Charge for fires lost after the fork.
TONIGHT = night.COST["all"] + [0.] * 8
CHAPTER = [0.] * 8 + [.62, .08, .10, .12, .08, 0., 0., 0.]
HEADS = ["tonight", "chapter", "loss", "time", "theft", "lostChapter",
         "firesTaken", "endWounds"]
VALUE = torch.tensor([TONIGHT, CHAPTER]).T
SCALE = 4.


def inspect(pack):
    x, y, meta = pack
    if (x.shape[1], y.shape[1], meta.shape[1]) != (83, 16, 32):
        raise ValueError("Wrong record type")
    m = meta[:, :16]
    p = meta[:, 16:]
    assert torch.all((y >= 0) & (y <= 1) & (p >= 0) & (p <= 1))
    assert torch.all(m[:, 2] == (10 * x[:, 1]).round())
    assert torch.all(m[:, 2] >= 2)
    assert torch.all((m[:, 6] >= 1) & (m[:, 6] < 5))
    assert torch.all((m[:, 8] <= m[:, 9]) & (m[:, 9] >= m[:, 10]))
    assert torch.all(m[:, 9] < m[:, 8] + m[:, 10])
    assert torch.all(m[:, 5] == x[:, 65:71].argmax(1))
    assert torch.all(m[:, 15] == torch.where(m[:, 2] <= 5, 5, 10))
    for z in (y, p):
        assert torch.all(z[:, 0] <= z[:, 8])
        assert torch.all((z[:, 9] > 0) == (z[:, 8] > 0))
        assert torch.all(z[:, 12] <= z[:, 13])
    begin = torch.where(m[:, 4] == 1)[0]
    sizes = m[begin, 3].long()
    assert int(sizes.sum()) == len(y) and torch.all((sizes >= 1) & (sizes <= 6))
    assert torch.all(begin == sizes.cumsum(0)-sizes)
    group = torch.repeat_interleave(torch.arange(len(begin)), sizes)
    start = begin[group]
    assert torch.all(m[:, 4] == torch.arange(len(m)) - start + 1)
    assert torch.all(x[:, :65] == x[start, :65])
    assert torch.all(p == p[start])
    assert torch.all(m[:, :4] == m[start, :4])
    assert torch.all(m[:, 9:] == m[start, 9:])
    assert torch.all((m[:, 12] >= 0) & (m[:, 12] <= m[:, 3]))
    return begin.numpy(), sizes.numpy()


def inputs(x):
    return x


def targets(delta):
    return torch.cat([delta @ VALUE, delta[:, [2, 5, 1, 8, 10, 11]]], 1) * SCALE


def prepare(pack):
    x, y, meta = pack
    inspect(pack)
    return inputs(x), targets(y-meta[:, 16:]), pack


def values(guesses):
    return guesses[:, :2].mean(1) / SCALE


def compare(pack, guesses):
    x, y, meta = pack
    starts, sizes = inspect(pack)
    m = meta[:, :16].long().numpy()
    # Position zero at each menu is the identical sealed-pack branch.
    # Index the rows by choice. A mask removes absent levels.
    rows = starts[:, None]+np.arange(int(sizes.max()))[None, :]
    valid = rows < (starts+sizes)[:, None]
    rows = np.minimum(rows, len(m)-1)
    original = m[starts, 12]
    idx = np.arange(len(starts))
    seeds = m[starts, 0]
    actual = np.concatenate([meta[starts, None, 16:].numpy(), y.numpy()[rows]], 1)
    risk = (actual @ VALUE.numpy()).mean(2)
    cost = risk[:, 1:] - risk[:, :1]
    full = np.column_stack([np.ones(len(starts), dtype=bool), valid])
    guess = np.column_stack([np.zeros(len(starts)), values(guesses)[rows]])
    chosen = np.argmin(np.where(full, guess, np.inf), 1)
    oracle = np.argmin(np.where(full, risk, np.inf), 1)
    average = (risk * full).sum(1) / (1 + sizes)
    cheapest = np.argmin(np.where(valid, m[:, 8][rows], np.inf), 1) + 1

    def summarize(selection):
        a = actual[idx, selection]
        return {"harm": float(risk[idx, selection].mean()),
                "packs": int((selection == 0).sum()),
                "outcomes": dict(zip(LABELS, a.mean(0).tolist()))}

    # The strongest simple alternative in development was to buy the pack
    # at every such fork. Keep unchanged decisions in all denominators.
    tonight = actual @ VALUE[:, 0].numpy()
    chapter = actual @ VALUE[:, 1].numpy()

    def versus_pack(selection, mask):
        def contrast(rows):
            return effect((rows[idx, selection] - rows[:, 0])[mask], seeds[mask])

        return {"harm": contrast(risk), "tonight": contrast(tonight),
                "chapter": contrast(chapter), "defeatTonight": contrast(actual[:, :, 0]),
                "defeatByBoss": contrast(actual[:, :, 8]),
                "firesTaken": contrast(actual[:, :, 10]*4)}

    def weigh(mask):
        ours = risk[idx, chosen]
        default = risk[idx, original]

        def paired(delta):
            return effect(delta[mask], seeds[mask])

        return {
            "choices": int(mask.sum()), "seeds": len(np.unique(seeds[mask])),
            "changes": int(((chosen != original) & mask).sum()),
            "fromPack": int(((original == 0) & (chosen != 0) & mask).sum()),
            "toPack": int(((original != 0) & (chosen == 0) & mask).sum()),
            "modelMinusPack": versus_pack(chosen, mask),
            "usualMinusPack": versus_pack(original, mask),
            "vsUsual": paired(ours - default), "vsUniform": paired(ours - average),
            "vsPack": paired(ours - risk[:, 0]),
            "vsCheapest": paired(ours - risk[idx, cheapest]),
            "vsOracle": paired(ours - risk[idx, oracle]),
            "chapterDefeatVsUsual": paired(actual[idx, chosen, 8]-actual[idx, original, 8]),
            "firesLostVsUsual": paired((actual[idx, chosen, 10]-actual[idx, original, 10])*4),
        }

    return {"model": summarize(chosen), "usual": summarize(original),
            "pack": summarize(np.zeros_like(original)), "cheapest": summarize(cheapest),
            "oracle": summarize(oracle),
            "pickSHA256": hashlib.sha256(chosen.astype("u1").tobytes()).hexdigest(),
            "opposite": int((((cost > 0) & valid).any(1) & ((cost < 0) & valid).any(1)).sum()),
            "decisionCorrelation": coefficient(guess[:, 1:][valid], cost[valid]),
            "all": weigh(np.ones(len(idx), dtype=bool)),
            "double": weigh(m[starts, 13] == 1),
            "usualUpgrade": weigh(original != 0),
            "vigil": weigh(m[starts, 14] == 1),
            "torment": weigh(m[starts, 14] == 0),
            "boss": weigh(m[starts, 2] == m[starts, 15]),
            "road": weigh(m[starts, 2] != m[starts, 15])}


def scores(name, data, prediction):
    score = evaluate(name, data, prediction)
    score.update(heads=HEADS, labels=LABELS, scale=SCALE, tonight=TONIGHT, chapter=CHAPTER,
                 collector="34f26aa1ac62dd603a759d659783bf3439f5dfc8",
                 intervention="One mutually exclusive purchase through the next boss. Resume the original policy after it.",
                 objective="Mean of tonight and chapter costs. Lower is better.",
                 policies={"pack": "Buy the sealed pack. Use the original pilot for the draft.",
                           "usual": "Original purchase and draft.",
                           "oracle": "Minimum observed cost in hindsight, including the sealed pack."},
                 uncertainty="Paired normal intervals clustered on the campaign seed.",
                 **compare(data[2], prediction.numpy()))
    return score


def fit(work):
    torch.set_num_threads(1)
    digest = hashlib.sha256()
    samples = {name: prepare(read(work, "purse", range(START+a, START+b), digest))
               for name, (a, b) in SPLITS.items()}
    return train("purse", samples, work, steps=2400, batch=256, digest=digest.hexdigest(),
                 metrics=scores, dims=(24, 12, 16), cohorts=((START, SPLITS),))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    fit(parser.parse_args().work)
