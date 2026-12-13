"""Learn relative advantages, grouped by the four turns at one dawn.

The network never has to predict if a seed was easy. For each measurable
outcome, remove the mean across actions sharing a checkpoint. The serving
policy compares scores within a fork. It cannot call the simulator. Reserve
complete campaigns, including all their forks, for evaluation.
"""
from pathlib import Path
import argparse
import hashlib
import json
from paired import effect, coefficient

import torch
import numpy as np
from routed import read, train, evaluate

START = 914400
# The first 576 seeds use a rotating, fixed thief order. The remaining
# 1488 seeds use the served adversary, including every withheld campaign.
SPLITS = {"train": (0, 1536), "guard": (1536, 1680),
          "validation": (1680, 1824), "test": (1824, 2064)}
WEIGHTS = [.54, .16, .13, .10, .07, 0, 0, 0, 0, 0, 0]
LABELS = ["fallenBeforeBell", "thefts", "missingHealth", "lowestHealthDeficit",
          "tonightDamage", "tonightTheft", "tonightFall", "failedToReachBoss",
          "bossDamageIfAllReach", "tonightLowHealth", "weightedLoss"]


def center(a):
    groups = a.reshape((-1,4,a.shape[1]))
    return (groups-groups.mean(axis=1,keepdims=True)).reshape(a.shape)


def stories(files):
    """Index the counterfactual rollouts by seed, fork and action.

    Only the four values from the *menu* enter the observation. The
    remaining quantities use the actual future held in a separate array.
    When any reply fails to reach the boss there is no paired boss damage
    comparison. In that case all four contrasts on that head are zero.
    """
    index = {}
    for path in files:
        for line in path.read_text().splitlines():
            run = json.loads(line)
            for row in run["forks"]:
                all_reached = all(z["boss"] is not None for z in row["cases"])
                assert len(row["menu"]) == len(row["cases"]) == 4
                for j, (menu, outcome) in enumerate(zip(row["menu"], row["cases"])):
                    key = run["seed"], row["night"], j
                    if key in index or menu["called"] != bool(j%2) or menu["index"] != j//2:
                        raise ValueError("Duplicate or misaligned decisions")
                    public = [menu["cost"], *(menu["danger"] or [0]*3)]
                    extra = [
                        float(outcome["boss"] is None),
                        min(1, outcome["boss"]/106) if all_reached else 0.,
                        1-min(1, outcome["firstMin"]/100) if outcome["first"] else 1.,
                        (.54*float(not outcome["cleared"]) + .16*min(1, outcome["fires"]/2)
                         + .13*(1-min(1, outcome["hp"]/100)) + .10*(1-min(1, outcome["min"]/100))
                         + .07*min(1, outcome["blows"]/70)),
                    ]
                    index[key] = public + extra
    return index


def forward_inputs(x, menu):
    """Compare all four alternatives from the same real fork.

    Keep the knight's health, equipment and progress. Contextualize the
    public costs and take differences between the current choices, so a
    change of gift can matter more to a wounded or under-equipped player.
    """
    attack, defense = x[:, 8], x[:, 19]
    call, fight, debt = x[:, 38], x[:, 69], x[:, 70]
    dark = 1 - x[:, 7]
    injury = (1 - x[:, 1] * 1.3).clamp(0, 1)
    extras = torch.stack([
        (1 - menu[:, 0] * .45) * 1.6, *(menu[:, i] * 4.5 for i in (1, 2, 3)),
        call * 1.45, call * dark, call * x[:, 37], call * injury * 2,
        call * x[:, 0], (1 - call) * x[:, 43] * injury * 4, .6 * x[:, 71],
        x[:, 44], x[:, 74], 4 * fight, 4 * debt, 3 * (debt - fight),
        dark.square() * x[:, 97] * 3, dark * x[:, 105] * 3, attack * fight,
        defense * fight, defense * x[:, 73], 1.6 * x[:, 45],
        (x[:, 42] + x[:, 44]) * (1 - attack),
        (x[:, 40] + x[:, 47]) * (1 - attack),
        (x[:, 39] + x[:, 46]) * (1 - defense),
        .4 * x[:, 41], x[:, 100] * 3, x[:, 93] * 4, x[:, 113] * 5,
    ], dim=1)
    return torch.cat((x[:, :38], center(x[:, 38:]), center(extras)), dim=1)


def prepare(raw, index, digest):
    x,y,meta = raw
    ids = meta.reshape(-1,4,8)
    if not (torch.all(ids[:,:,1] == torch.arange(4)) and
            torch.all(ids[:,:,0] == ids[:,0:1,0]) and torch.all(ids[:,:,7] == ids[:,0:1,7])):
        raise ValueError("The four actions at each dawn must stay adjacent")
    for k in (2,3,4):
        assert torch.all(ids[:,:,k].sum(dim=1) == 1)
    assert (x.shape[1], y.shape[1]) == (137, 7)
    assert torch.all(x[:, :38].view(-1,4,38) == x[::4, None, :38])
    assert torch.all(x[:, 38] == (meta[:, 1] % 2))
    rows = torch.tensor([index[(int(z[7]), int(z[0]), int(z[1]))] for z in meta.tolist()],
                        dtype=torch.float32)
    assert torch.isfinite(rows).all()
    digest.update(rows.numpy().astype("<f4",copy=False).tobytes())
    y = torch.cat((y, rows[:, 4:]), dim=1)
    torch.testing.assert_close(y[:,10], y @ torch.tensor(WEIGHTS), atol=1e-6, rtol=0)
    return forward_inputs(x,rows[:, :4]), center(y), torch.cat([meta,y],dim=1)


def scores(name,data,prediction):
    x,target,meta = data
    actual = meta[:,8:].reshape(-1,4,len(LABELS)).numpy()
    m = meta[:,:8].reshape(-1,4,8).numpy()
    weights = np.array(WEIGHTS)
    prediction = center(prediction)
    predicted = prediction.reshape(-1,4,len(LABELS)).numpy()
    estimate = predicted @ weights
    observed = actual @ weights
    base = evaluate(name,data,prediction)
    base["labels"] = LABELS
    base["weights"] = WEIGHTS
    base["uniformRMSE"] = target.square().mean(0).sqrt().tolist()
    base["correlation"] = [
        float(np.corrcoef(truth,guess)[0,1]) if truth.std() and guess.std() else None
        for truth,guess in zip(target.numpy().T,prediction.numpy().T)
    ]

    def summary(mask):
        ix = np.where(mask)[0]
        if not len(ix):
            return None
        def compare(choice):
            rows = (ix,choice[ix])
            return {
                "score": float(observed[rows].mean()),
                "clear": float(1-actual[rows][:,0].mean()),
                "lost": float(m[rows][:,5].mean()),
                "damage": float(m[rows][:,6].mean()),
                "picks": np.bincount(choice[ix],minlength=4).tolist()
            }
        return dict(
            forks=len(ix),seeds=len(np.unique(m[ix,0,7])),
            uniform=dict(score=float(observed[ix].mean()),clear=float(1-actual[ix,:,0].mean()),
                         damage=float(m[ix,:,6].mean()),lost=float(m[ix,:,5].mean())),
            read=compare(m[:,:,2].argmax(1)),careful=compare(m[:,:,3].argmax(1)),
            learned=compare(estimate.argmin(1)),oracle=compare(observed.argmin(1)),
            tonight=compare(predicted[:,:,4].argmin(1)),
        )
    learned = estimate.argmin(1)
    read_choice = m[:, :, 2].argmax(1)
    ix = np.arange(len(m))
    seeds = m[:, 0, 7]
    base["decision"] = dict(
        weightedCorrelation=coefficient(observed-observed.mean(1, keepdims=True), estimate),
        versusUniform=effect(observed[ix, learned]-observed.mean(1), seeds),
        versusOriginal=effect(observed[ix, learned]-observed[ix, read_choice], seeds),
        fallVersusOriginal=effect(actual[ix, learned, 0]-actual[ix, read_choice, 0], seeds),
        tonightVersusOriginal=effect(m[ix, learned, 6]-m[ix, read_choice, 6], seeds),
        changed=int((learned != read_choice).sum()))
    night=m[:,0,0]
    hard=x[::4,0].numpy()>.5
    base["full"]=summary(night>0)
    base["vigil"]=summary(~hard)
    base["torment"]=summary(hard)
    base["valley"]=summary(night<5)
    base["ascent"]=summary(night>5)
    return base


def fit(work, history):
    digest=hashlib.sha256()
    index=stories(history)
    samples={name:prepare(read(work,"fates",range(START+a,START+b),digest), index, digest)
             for name,(a,b) in SPLITS.items()}
    return train("fates",samples,work,steps=4000,batch=256,digest=digest.hexdigest(),metrics=scores,
                 cohorts=((START, SPLITS),))


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("--stories", type=Path, nargs="+", required=True)
    args=parser.parse_args()
    fit(args.folder, args.stories)
