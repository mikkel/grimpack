"""Fit a tiny generative prior over good game boards.

The browser evaluates the actual trained generator on seeds from the
served prior. Each town builds several different floors before choosing
its offer, so legality and counterplay are still checked after training.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from particlegan import GANTrainer, get_recipe, init
from routed import floats, linear


def construct(steps):
    recipe = get_recipe("unified_v17", total_steps=steps, num_particles=256, batch_size=128, z_dim=16)
    gen = nn.Sequential(nn.Linear(recipe.z_dim, 64), nn.LeakyReLU(.2), nn.Linear(64, 40), nn.Tanh())
    critic = nn.Sequential(nn.Linear(40, 64), nn.LeakyReLU(.2), nn.Linear(64, 1))
    for part in (gen,critic):
        init.deterministic_orthogonal_(part, seed=0)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    trainer = GANTrainer(recipe, gen, critic, prior=prior, seed=0)
    return recipe, trainer


def train(work, steps):
    torch.manual_seed(0)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    raw = (work / "stone.f32").read_bytes()
    data = torch.from_numpy(np.frombuffer(raw, np.float32).reshape(-1, 40).copy())
    assert data.isfinite().all() and data.abs().max() <= 1
    recipe, trainer = construct(steps)
    picks = torch.Generator().manual_seed(1)
    for i in range(steps):
        trainer.step(data[torch.randint(len(data), (recipe.batch_size,), generator=picks)])
        if not (i+1)%200:
            print("masonry", i+1, flush=True)

    deploy(trainer.served_model(), work, steps, recipe.batch_size)


@torch.no_grad()
def deploy(ready, work, steps, batch):
    # This recipe serves independent uniformly sampled rows without
    # perturbation. Export each atom once, in its original row order.
    # Require an explicit runtime change for any different prior law.
    if (ready.row_semantics != "independent" or ready.prior.code_law != "table"
            or ready.controller is not None or ready.feature_sampler is not None
            or ready.generation is not None or not torch.equal(ready.prior.z, ready.table)):
        raise ValueError("Unsupported sampling contract")
    raw = (work / "stone.f32").read_bytes()
    data = np.frombuffer(raw, np.float32).reshape(-1, 40)
    z = ready.table
    assert z.shape == (256, 16)
    result = ready.generate(z)
    params = {"format": "f32le", "rows": len(z), "prior": floats(z),
              "layers": [linear(m) for m in ready.generator if isinstance(m, nn.Linear)]}
    data_out = json.dumps(params, separators=(",", ":"), allow_nan=False)
    report = {"name": "masonry", "trainer": "ParticleGAN unified_v17",
              "format": "f32le", "steps": steps, "batch": batch, "source": str(ready.source),
              "pool": len(data)*8, "rows": len(data), "particles": len(z),
              "latent": z.shape[1], "sampling": "uniform independent rows",
              "data": hashlib.sha256(raw).hexdigest(), "sha256": hashlib.sha256(data_out.encode()).hexdigest(),
              "std": float(result.std(0).mean()), "referenceStd": float(data.std(0, ddof=1).mean())}
    probe = {"x": z.tolist(), "y": result.tolist()}
    (work / "masonry.json").write_text(data_out)
    for suffix, values in (("report", report), ("probe", probe)):
        (work / ("masonry-" + suffix + ".json")).write_text(json.dumps(values, indent=2, allow_nan=False)+"\n")
    print(report, flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("work",type=Path)
    parser.add_argument("--steps",type=int,default=3200)
    args=parser.parse_args()
    train(args.work,args.steps)
