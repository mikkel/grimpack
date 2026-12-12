"""Fit two conditional heads after the generator and tower AI are frozen.

Regenerate all examples via study.js --collect, on runs with both these
heads disabled. The four splits include whole runs and complete blocks of
16 (all eight controllers twice, once per difficulty). Only the ParticleGAN
knight supplies observations to the enemy. The director sees all profiles.
"""
import argparse
import hashlib
from routed import read, train, Path

START = 735200
PARTS = {"train": (0,704), "guard": (704,768), "validation": (768,896), "test": (896,1024)}


def fit(folder, name):
    h = hashlib.sha256()
    samples = {}
    for part, (start,end) in PARTS.items():
        keys = [START+i for i in range(start,end) if name == "director" or i%8 in (0,3,6)]
        samples[part] = read(folder,name,keys,h)
    return train(name,samples,folder,steps=3400 if name=="pursuit" else 1400,
                 batch=256 if name=="pursuit" else 128,digest=h.hexdigest())

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("head",choices=("director","pursuit"))
    args=parser.parse_args()
    fit(args.folder,args.head)
