"""Learn how four proposed raids fare against four defensive responses.

The first six hundred or so campaigns are for fitting. All four raids
and all four placement policies at the same dawn belong to one split.
The holdout estimates are for observed in-game responses. The after-game
reports separately evaluate the selected policy through both bosses.
"""
import hashlib
import argparse

import numpy as np
import torch
from routed import Path, read, train, evaluate

START = 713200
SPLITS = {"train": (0, 576), "guard": (576, 672),
          "validation": (672, 768), "test": (768, 864)}
STYLES = ("adapt","stay","crowd","flame")


def scores(name, data, prediction):
    x, y, index = data
    score = evaluate(name, data, prediction)
    score["target"] = ["approach", "stole", "injury", "pressure"]
    score["flat"] = y.std(0, unbiased=False).tolist()
    score["mean"] = y.mean(0).tolist()
    score["prediction"] = prediction.clamp(0,1).mean(0).tolist()
    v = index.reshape(-1,4,4,6).numpy()
    if not (np.all(v[:,:,:,1]==np.arange(4)[None,:,None]) and
            np.all(v[:,:,:,2]==np.arange(4)[None,None,:])):
        raise ValueError("Expected a complete attack by defense matrix")
    assert np.all(v[:,:,:,0]==v[:,0:1,0:1,0])
    weight = torch.tensor([.36,.32,.22,.1])
    value=(y@weight).reshape(-1,4,4).numpy()
    predicted=(prediction.clamp(0,1)@weight).reshape(-1,4,4).numpy()
    risk=lambda a: np.mean(a,axis=2)
    # The status quo is the score's original thief (form zero).
    # The walking distance is an alternative heuristic using the known map.
    assert np.all(v[:,0,:,4]==0)
    dist=x[:,18].reshape(-1,4,4)[:,:,0].numpy()
    def decision(truth,est):
        ix=np.arange(len(truth))
        learned=est.argmax(axis=1)
        best=truth.max(axis=1)
        chosen=truth[ix,learned]
        dynamic=truth-truth.mean(axis=1,keepdims=True)
        ordered=est-est.mean(axis=1,keepdims=True)
        correlation = np.corrcoef(dynamic.flatten(),ordered.flatten())[0,1]
        return dict(scenarios=len(ix),baseline=truth[:,0].mean().item(),
                    uniform=truth.mean().item(),
                    farthest=truth[ix,dist.argmax(axis=1)].mean().item(),
                    model=chosen.mean().item(),oracle=best.mean().item(),
                    within=float(correlation),
                    best=float((best==chosen).mean()))
    score["all"]=decision(risk(value),risk(predicted))
    score["placement"]={k:decision(value[:,:,j],predicted[:,:,j]) for j,k in enumerate(STYLES)}
    score["nightCount"]={str(n):int((v[:,0,0,0]==n).sum()) for n in [2,3,4,6,7,8,9]}
    return score


def fit(work):
    digest=hashlib.sha256()
    data={name:read(work,"raid",range(START+a,START+b),digest)
          for name,(a,b) in SPLITS.items()}
    return train("raid",data,work,steps=5600,batch=384,digest=digest.hexdigest(),metrics=scores)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    args=parser.parse_args()
    fit(args.folder)
