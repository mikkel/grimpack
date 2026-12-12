"""Predict visible displacement directly at .5, 1.0 and 1.5 seconds.

The collection tool saved the old tracker's residual and its prediction in
the same observation. Sum them back to measured displacement and remove
the six predictions and six values derived from them from every input.
No parameters or predictions from that tracker in the forward path.
"""
from pathlib import Path
import argparse
import hashlib

from routed import read, train
import torch

START = 735200
PARTS = {"train": (0,704), "guard": (704,768), "validation": (768,896), "test": (896,1024)}


def prepare(data):
    x, y, previous = data
    assert x.shape[1] == 95 and torch.equal(x[:, 64:70], previous)
    # Rescaling the displacement gives room for a sudden dash.
    future = y + previous
    inputs = torch.cat((x[:, :64], x[:, 70:89]), dim=1)
    return inputs, future/2, previous


def errors(name, data, prediction):
    x, y, previous = data
    scale = torch.tensor([96.,144.,180.])
    def misses(v):
        distance = v.reshape(-1, 3, 2).norm(dim=2) * scale
        return {"mean": distance.mean(0).tolist(), "median": distance.median(0).values.tolist(),
                "p90": distance.quantile(.9, dim=0).tolist()}
    movement = y*2
    err = prediction.clamp(-1,1)*2-movement
    return {"rows": len(y), "rmse": err.square().mean(0).sqrt().tolist(),
            "model": misses(err), "release": misses(previous-movement), "stand": misses(movement)}


def fit(folder):
    steps = 8000
    torch.set_num_threads(1)
    h = hashlib.sha256()
    samples = {}
    for label, (start,end) in PARTS.items():
        keys = [START+i for i in range(start,end) if i%8 in (0,3,6)]
        samples[label] = prepare(read(folder,"pursuit",keys,h))
    return train("pursuit",samples,folder,steps=steps,batch=256,digest=h.hexdigest(),dims=(48,24,28), metrics=errors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    fit(parser.parse_args().folder)
