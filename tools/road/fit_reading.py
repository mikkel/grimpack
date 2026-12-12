"""Use the two held-out tower tasks after training the first five models.

Each block includes the eight frozen ParticleGAN knight variants on both
difficulties and all five route strategies. Group metrics compare which
of the available attack towers the model and raw paper DPS would select.
They describe production before interference, not the causal cost of a cut.
"""
import argparse
import hashlib
from routed import Path, read, train

START = 862200
PARTS = {"train": (0, 840), "guard": (840, 960),
         "validation": (960, 1080), "test": (1080, 1200)}


def fit(folder, name):
    digest = hashlib.sha256()
    samples = {part:read(folder, name, range(START+i, START+j), digest)
               for part,(i,j) in PARTS.items()}
    return train(name,samples,folder,steps=3200 if name=="cord" else 2000,
                 batch=256,digest=digest.hexdigest())


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("name",choices=("cord","pitch"))
    args=parser.parse_args()
    fit(args.folder,args.name)
