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
UTILITY = torch.tensor([.36,.32,.22,.10])
# Watch geometry, perch reach, support and congestion. Also keep their
# absolute values so a narrow advantage on a weak board stays narrow.
CONTRASTS = [*range(18,32),35,38,41,43,44,45,51,59,60,61]


def relative(a):
    m = a.reshape(-1,4,a.shape[-1])
    return (m-m.mean(axis=1,keepdims=True)).reshape(a.shape)


def prepare(pack):
    x, y, index = pack
    if not (torch.all(x[:,:80].reshape(-1,4,80)==x[::4,None,:80])
            and torch.all(x[:,80:].reshape(-1,4,4)==torch.eye(4)[None])):
        raise ValueError("Defensive replies must share the pre-draft observation")
    raw = x[::4,:80]
    dx = relative(raw)[:,CONTRASTS]*2
    labels = y.reshape(-1,4,4)
    changes = relative(labels@UTILITY)
    return (torch.cat([raw,dx],axis=1),
            torch.cat([labels.flatten(1),changes],axis=1), pack)


def serve(prediction):
    # One forward per attack. Jointly predict all 4 actions with 4
    # measurements each, plus the relative advantage of this raid against
    # each placement rule. Demean across attacks, separately by defender.
    outcomes = prediction[:,:16].reshape(-1,4,4)
    raw = outcomes.clamp(0,1)@UTILITY
    advantages = prediction[:,16:]
    return (raw + .5*relative(advantages-raw)).clamp(0,1)



def scores(name, data, prediction):
    pack = data[2]
    x, y, index = pack
    forecast = prediction[:,:16].reshape(-1,4)
    score = evaluate(name, pack, forecast)
    score["forwardPasses"] = len(prediction)
    score["contrastFeatures"] = CONTRASTS
    score["styles"] = list(STYLES)
    score["utility"] = [.36, .32, .22, .10]
    score["target"] = ["approach", "stole", "injury", "pressure"]
    score["flat"] = y.std(0, unbiased=False).tolist()
    score["mean"] = y.mean(0).tolist()
    score["prediction"] = forecast.clamp(0,1).mean(0).tolist()
    v = index.reshape(-1,4,4,6).numpy()
    if not (np.all(v[:,:,:,1]==np.arange(4)[None,:,None]) and
            np.all(v[:,:,:,2]==np.arange(4)[None,None,:])):
        raise ValueError("Expected a complete attack by defense matrix")
    assert np.all(v[:,:,:,0]==v[:,0:1,0:1,0])
    value=(y@UTILITY).reshape(-1,4,4).numpy()
    predicted=serve(prediction).reshape(-1,4,4).numpy()
    score["pressureRMSE"]=float(np.mean((value-predicted)**2)**.5)
    def corr(rows, dim):
        return rows-rows.mean(axis=dim,keepdims=True)
    def within(f):
        return float(np.corrcoef(f(value).flatten(),f(predicted).flatten())[0,1])
    score["correlations"] = {
        "attack": within(lambda t: corr(t,1)),
        "reply": within(lambda t: corr(t,2)),
        "interaction": within(lambda t: corr(corr(t,1),2))
    }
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
    data={name:prepare(read(work,"raid",range(START+a,START+b),digest))
          for name,(a,b) in SPLITS.items()}
    return train("raid",data,work,steps=4800,batch=256,digest=digest.hexdigest(),metrics=scores)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    args=parser.parse_args()
    fit(args.folder)
