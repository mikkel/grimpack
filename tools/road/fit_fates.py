"""Learn relative advantages, grouped by the four turns at one dawn.

The network never has to predict if a seed was easy. For each measurable
outcome, remove the mean across actions sharing a checkpoint. The serving
policy compares scores within a fork. It cannot call the simulator. Reserve
complete campaigns, including all their forks, for evaluation.
"""
from pathlib import Path
import argparse
import hashlib

import torch
import numpy as np
from routed import read, train, evaluate

START = 914400
# The first 576 seeds use a rotating, fixed thief order. The remaining
# 1488 seeds use the served adversary, including every withheld campaign.
SPLITS = {"train": (0, 1536), "guard": (1536, 1680),
          "validation": (1680, 1824), "test": (1824, 2064)}
WEIGHTS = [.54, .16, .13, .10, .07, 0, 0]
LABELS = ["fallenBeforeBell", "thefts", "missingHealth", "lowestHealthDeficit",
          "tonightDamage", "tonightTheft", "tonightFall"]


def center(a):
    groups = a.reshape((-1,4,a.shape[1]))
    return (groups-groups.mean(axis=1,keepdims=True)).reshape(a.shape)


def prepare(raw):
    x,y,meta = raw
    ids = meta.reshape(-1,4,8)
    if not (torch.all(ids[:,:,1] == torch.arange(4)) and
            torch.all(ids[:,:,0] == ids[:,0:1,0]) and torch.all(ids[:,:,7] == ids[:,0:1,7])):
        raise ValueError("The four actions at each dawn must stay adjacent")
    for k in (2,3,4):
        assert torch.all(ids[:,:,k].sum(dim=1) == 1)
    return x,center(y),torch.cat([meta,y],dim=1)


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
    night=m[:,0,0]
    hard=x[::4,0].numpy()>.5
    base["full"]=summary(night>0)
    base["vigil"]=summary(~hard)
    base["torment"]=summary(hard)
    base["valley"]=summary(night<5)
    base["ascent"]=summary(night>5)
    return base


def fit(work):
    digest=hashlib.sha256()
    samples={name:prepare(read(work,"fates",range(START+a,START+b),digest))
             for name,(a,b) in SPLITS.items()}
    return train("fates",samples,work,steps=4000,batch=256,digest=digest.hexdigest(),metrics=scores)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    args=parser.parse_args()
    fit(args.folder)
