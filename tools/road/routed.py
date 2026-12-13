"""Small conditional ParticleGANs trained on game observations.

ParticleGAN E22 uses the same forward for its row proposals, training and
serving. Models bind the public RoutedRows interface. The game ships the
served encoder, query, particle table, log masses and decoder only.
"""
import argparse
import base64
import copy
import hashlib
import json
import math
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from particlegan import E22Policy, RoutedBatch, RoutedRows, get_recipe, init

ROOT = Path(__file__).resolve().parents[2]
# Training target normalization, frozen across the experiments. No
# parameter rounding or surrogate fitting in the serving path.
TARGET_GRID = 4096
BANK, LATENT = 12, 6


class Context(nn.Module):
    def __init__(self, size, hidden, width):
        super().__init__()
        self.layers = nn.Sequential(nn.Linear(size, hidden), nn.LeakyReLU(.2),
                                    nn.Linear(hidden, width), nn.LeakyReLU(.2))

    def forward(self, x):
        return self.layers(x)


class Router(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.query = nn.Linear(width, LATENT)
        self.register_buffer("log_mass", torch.zeros(BANK))


class Decode(nn.Module):
    def __init__(self, outputs, width, hidden):
        super().__init__()
        self.layers = nn.Sequential(nn.Linear(width + LATENT, hidden), nn.LeakyReLU(.2),
                                    nn.Linear(hidden, outputs))

    def forward(self, encoded, latent):
        return self.layers(torch.cat((encoded, latent), 1))


class Critic(nn.Module):
    def __init__(self, size):
        super().__init__()
        self.view = nn.Sequential(nn.Linear(size, 20), nn.Tanh(), nn.Linear(20, 12), nn.Tanh())
        self.score = nn.Linear(12, 1)

    def forward(self, error):
        return self.score(self.view(error))


def route(modules, context, candidate):
    q = modules["router"].query(modules["encoder"](context))
    logits = q @ candidate.table.T / math.sqrt(LATENT) + candidate.log_mass
    return logits.softmax(-1)


def generate(modules, context, candidate, weights):
    return modules["generator"](modules["encoder"](context), candidate.codes)


def features(modules, context, samples, targets):
    return modules["critic"].view(samples - targets)


DEFAULT = (32, 16, 20)


def bind(size, outputs, batch, dims=DEFAULT):
    hidden, width, decode = dims
    recipe = get_recipe("e22_routed", num_particles=BANK, z_dim=LATENT,
                        batch_size=batch, output_noise_std=.125)
    g, e, r, d = Decode(outputs, width, decode), Context(size, hidden, width), Router(width), Critic(outputs)
    for model in (g, e, r.query, d):
        init.deterministic_orthogonal_(model, seed=0)
    particle = nn.Parameter(torch.empty(BANK, LATENT))
    with torch.no_grad():
        nn.init.orthogonal_(particle, gain=math.sqrt(BANK))
    optim = recipe.make_generator_optimizer([
        {"params": list(module.parameters())} for module in (g, e, r)
    ] + [{"params": [particle], "lr": recipe.lr * recipe.prior_lr_mult}],
        latent_table=particle, foreach=False)
    opponent = recipe.make_critic_optimizer(d, ema_critic=copy.deepcopy(d), foreach=False)
    interface = RoutedRows(route=route, generate=generate, features=features,
                           probe_budget=4, reservoir_size=64, min_observations=8,
                           min_effect=1e-7, improvement_margin=1e-8, max_context_harm=1e-4,
                           persistence_threshold=.75, split_scale=.1)
    return E22Policy(recipe, g, d, table=particle, encoder=e, router=r, generator_optimizer=optim,
                     critic_optimizer=opponent, roles=[["generator", "encoder", "router", "table"],
                                                       ["critic"]], routed_rows=interface, seed=0)


def step(p, batch, guard, robust):
    x, y = batch
    scale = p.begin_step(y, routed=RoutedBatch(x, y, *guard))
    objective = p.recipe.make_loss()
    # The critic sees the error against a recorded future, paired with a
    # zero-error reference under the same noise. Separate draws per player.
    def perturb():
        return torch.randn(y.shape, generator=p.noise_generator) * scale.output_sigma

    p.D.train()
    for part in (p.G, p.router, p.encoder):
        part.eval()
    with torch.no_grad():
        reference = perturb()
        err = p.routed_generate(x, sigma=0, perturb=True) - y
        observed = reference + err
    p.observe_critic_pair(reference, observed)
    contrast = objective.d_loss(p.D(reference), p.D(observed))
    critic = contrast + p.penalty(p.D, reference, observed)
    p.opt_d.zero_grad()
    p.before_critic_backward()
    critic.backward()
    p.opt_d.step()
    p.after_critic_step()

    p.D.eval()
    for part in (p.G, p.router, p.encoder):
        part.train()
    p.D.requires_grad_(False)
    try:
        err = p.routed_generate(x, sigma=0, perturb=True) - y
        reference = perturb()
        logits = p.D(reference.detach())
        adversarial = objective.g_loss(p.D(reference + err), logits)
        # Future motion is noisy. Anchor the game to a calibrated point
        # forecast. Use a bounded slope for exceptional dashes and slams.
        anchor = ((.14 + err.square()).sqrt() if robust else err.square()).mean()
        loss = adversarial + 1.5 * anchor
        p.opt_g.zero_grad()
        p.before_generator_backward()
        loss.backward()
        p.after_generator_backward(loss_gan=adversarial.detach(), loss_critic=contrast.detach())
        p.opt_g.step()
        p.after_generator_step()
    finally:
        p.D.requires_grad_(True)
    p.finish_step()


def read(folder, name, seeds, digest):
    rows = []
    for seed in seeds:
        data = (folder / f"{name}-{seed}.f32").read_bytes()
        digest.update(data)
        n, m, tail = (int(k) for k in np.frombuffer(data, np.uint32, 3))
        rows.append(np.frombuffer(data, np.float32, offset=12).reshape(-1, n + tail))
    a = torch.from_numpy(np.vstack(rows))
    if not torch.isfinite(a).all():
        raise ValueError("Non-finite observations")
    return a[:, :n], a[:, n:n+m], a[:, n+m:]


def floats(values):
    """Pack the same IEEE-754 words used in the PyTorch forward pass."""
    v = values.detach().contiguous().cpu()
    if v.dtype != torch.float32 or not torch.isfinite(v).all():
        raise ValueError("Expected finite float32 parameters")
    return base64.b64encode(v.numpy().astype("<f4", copy=False).tobytes()).decode("ascii")


def linear(m):
    matrix = torch.cat((m.weight, m.bias[:, None]), dim=1)
    return [m.in_features, m.out_features, floats(matrix)]


def bank(served):
    return served.routing.candidate_for(served.models, served.table, averaged=served.source == "averaged")


@torch.no_grad()
def snapshot(served, mean, std):
    candidate = bank(served)
    return {
        "format": "f32le",
        "mean": floats(mean),
        "std": floats(std),
        "encode": [linear(m) for m in served.encoder.layers if isinstance(m, nn.Linear)],
        "query": linear(served.router.query),
        "particles": floats(candidate.table),
        "mass": floats(candidate.log_mass),
        "decode": [linear(m) for m in served.generator.layers if isinstance(m, nn.Linear)],
    }


@torch.no_grad()
def usage(served, x, prediction, mean, std):
    # Audit how much the routes actually change. Never replace the bank
    # with the ablated version for serving. These are diagnostics only.
    candidate = bank(served)
    weights = route(served.models, x, candidate)
    typical = weights.mean(0)
    constant = typical @ candidate.table
    ablated = served.generator(served.encoder(x), constant.expand(len(x), -1)) * std + mean
    diffusion = ((weights - typical).abs().sum(1) / 2).mean()
    response = (prediction - ablated).abs() / std
    return {"particles": len(candidate.table), "width": candidate.table.shape[1],
            "averageWeights": typical.tolist(), "meanRouteChange": diffusion.item(),
            "fixedMixMeanOutputChangeInStd": response.mean(0).tolist(),
            "maxOutputChangeInStd": response.max().item()}


def evaluate(name, data, prediction):
    x, y, other = data
    error = (prediction - y)
    score = {"rows": len(y), "rmse": error.square().mean(0).sqrt().tolist()}
    if name == "stride":
        radius = x[:, 0] * .72 * 150
        def stats(v):
            d = v.norm(dim=1) * radius
            return {"mae": d.mean().item(), "p90": d.quantile(.90).item(),
                    "within20": (d < 20).float().mean().item()}
        score["model"] = stats(error)
        score["release"] = stats(other - y)
        score["noLead"] = stats(y)
    elif name == "opportunity":
        baseline = torch.stack((torch.ones_like(x[:, 0]), 1 - x[:, 6],
                                x[:, 2] * 5/3, x[:, 4] * 5/2), 1)
        score["release"] = (baseline - y).square().mean(0).sqrt().tolist()
    elif name == "pursuit":
        scale = torch.tensor([96.,144.,180.])
        def misses(v):
            distance = v.reshape(-1, 3, 2).norm(dim=2) * scale
            return {"mean": distance.mean(0).tolist(), "median": distance.median(0).values.tolist(),
                    "p90": distance.quantile(.9, dim=0).tolist()}
        score["model"] = misses(prediction.clamp(-1,1) - y)
        score["release"] = misses(y)
        score["stand"] = misses(y + other)
    elif name in ("pitch","cord"):
        score["flat_rmse"] = y.std(0, unbiased=False).tolist()
        # Each board is logged as one contiguous group of candidate towers.
        target=(y[:,0]+.45*y[:,1]).numpy()
        inferred=(prediction[:,0]+.45*prediction[:,1]).numpy()
        meta=other.numpy()
        rows=[]
        start=0
        while start < len(target):
            end=start+int(meta[start,0])
            assert start<end<=len(target) and np.all(meta[start:end,0]==end-start)
            a=target[start:end]
            if len(a)>1 and np.ptp(a)>0:
                best=a.max()
                raw=a[meta[start:end,1].argmax()]
                model=a[inferred[start:end].argmax()]
                rows.append((a.mean(),raw,model,best,float(raw==best),float(model==best)))
            start=end
        score["contested"] = len(rows)
        keys=("uniform","nominalDps","model","oracle","nominalBest","modelBest")
        score["choice"]=dict(zip(keys,np.mean(rows,axis=0).tolist()))
    elif name == "director":
        score["flat"] = y.std(dim=0,unbiased=False).tolist()
        score["mean"] = y.mean(0).tolist()
        score["prediction"] = prediction.mean(0).tolist()
        score["mae"] = error.abs().mean(0).tolist()
    return score


def train(name, samples, folder, steps=2400, batch=256, digest=None, metrics=evaluate, dims=DEFAULT,
          cohorts=()):
    # The held-out JS studies must use the same campaigns even when
    # the training collection grows. Keep this outside the model.
    partitions = {}
    for start, splits in cohorts:
        assert set(splits) == set(samples)
        for key, (a, b) in splits.items():
            assert 0 <= a < b
            partitions.setdefault(key, []).append([start+a, start+b])
    blocks = sorted(pair for fold in partitions.values() for pair in fold)
    if any(left[1] > right[0] for left, right in zip(blocks, blocks[1:])):
        raise ValueError("Overlapping campaign splits")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    torch.manual_seed(0)
    x, y, _ = samples["train"]
    mean = (y.mean(0) * TARGET_GRID).round() / TARGET_GRID
    std = (y.std(0).clamp_min(.12) * TARGET_GRID).round() / TARGET_GRID
    p = bind(x.shape[1], y.shape[1], batch, dims)
    inputs = {}
    for split in ("train", "guard"):
        a, b, _ = samples[split]
        inputs[split] = a, (b - mean) / std
    # Different seed blocks can produce the exact same observation,
    # especially on an empty lane. Reserve only contexts that never occur
    # in training for PG's guard. Do not inspect the validation/test blocks.
    # Hash raw f32 after canonicalising -0 to +0. Preserve draw order.
    def keys(tensor):
        a = tensor.numpy()
        return map(bytes, np.where(a == 0, np.float32(0), a))
    seen = set(keys(x))
    ga, gb = inputs["guard"]
    keep = torch.tensor([key not in seen for key in keys(ga)])
    del seen
    removed = len(ga) - int(keep.sum())
    if removed:
        inputs["guard"] = ga[keep], gb[keep]
        print(name,"excluded repeated guard observations",removed,flush=True)
    rng = torch.Generator().manual_seed(1)
    def draw(split, count):
        a, b = inputs[split]
        idx = torch.randint(len(a), (count,), generator=rng)
        return a[idx], b[idx]

    best = float("inf")
    chosen = None
    t = time.time()
    trace = []
    # The first few passes can already predict how a card changes the
    # outcome ten nights away. Compare them before fitting very noisy
    # differences between complete runs. Keep the other schedules fixed.
    inspect = {1, steps}
    if name in ("vow", "purse"):
        inspect.update((20, 40, 60, 80, 120, 140, 160, 180, 250, 350, 450))
    for i in range(1, steps + 1):
        step(p, draw("train", batch), draw("guard", 48), name in ("stride","pursuit"))
        if i % 100 and i not in inspect:
            continue
        v, target, _ = samples["validation"]
        served = p.served_model()
        model = snapshot(served, mean, std)
        pred = served.routed_forward(v) * std + mean
        err = pred - target
        if name == "stride":
            value = (err.norm(dim=1) * v[:, 0]).mean().item()
        elif name == "pursuit":
            value = (pred.clamp(-1,1)-target).reshape(-1,3,2).norm(dim=2).mean().item()
        else:
            value = (err/std).square().mean().item()
        if not math.isfinite(value):
            raise ValueError("Non-finite validation loss")
        if value < best:
            best = value
            chosen = (i, model, served)
        trace.append([i, round(value, 7)])
        print(name, i, round(value, 6), "best", chosen[0], "time", round(time.time() - t, 1), flush=True)
    i, model, served = chosen
    v, target, _ = samples["test"]
    pred = served.routed_forward(v) * std + mean
    results = metrics(name, samples["test"], pred)
    # Export a parity probe from validation, separate from final evaluation.
    val = samples["validation"][0][:16]
    probe = {"x": val.tolist(), "y": (served.routed_forward(val) * std + mean).tolist(),
             "routing": route(served.models, val, bank(served)).tolist()}
    data = json.dumps(model, separators=(",", ":"), allow_nan=False)
    report = {"name": name, "trainer": "ParticleGAN e22_routed", "steps": steps,
              "batch": batch, "selected": i, "source": served.source,
              "rows": {k: len(v[0]) for k, v in samples.items()}, "validation": trace,
              "data": digest, "sha256": hashlib.sha256(data.encode()).hexdigest(),
              "routing": usage(served, v, pred, mean, std),
              "format": "f32le", "test": results, "rowUpdates": p.birth_death.diagnostics()["counters"]}
    if partitions:
        report["seedIntervals"] = partitions
    if removed:
        report["excludedGuardRows"] = removed
    (folder / f"{name}.json").write_text(data)
    for suffix, obj in (("probe", probe), ("report", report)):
        (folder / f"{name}-{suffix}.json").write_text(json.dumps(obj, indent=2, allow_nan=False)+"\n")
    print(name, results, flush=True)
    return model, report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("work", type=Path)
    parser.add_argument("name", choices=("stride", "opportunity"))
    parser.add_argument("--steps", type=int, default=2400)
    args = parser.parse_args()
    intervals = {"train": (65600, 65680), "guard": (65680, 65688),
                 "validation": (65688, 65704), "test": (65704, 65728)}
    digest = hashlib.sha256()
    samples = {k: read(args.work, args.name, range(*v), digest) for k, v in intervals.items()}
    train(args.name, samples, args.work, steps=args.steps, digest=digest.hexdigest())
