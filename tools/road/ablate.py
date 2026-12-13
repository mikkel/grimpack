"""How much does choosing particles by context affect predictions?

Load the exact exported E22 policies, not an optimizer checkpoint.
Repeat the test-set forward twice, replacing only the last mixed code.
The control using the average route adapts to the test input distribution
but never sees the labels. Neither control is refit. This is a dependence
test and does not estimate the benefit over training a new architecture.
"""
import argparse
import hashlib
import importlib
import json
import subprocess
from pathlib import Path

import numpy as np
import torch

from paired import effect
from routed import read, ROOT, evaluate
from verify import conditional, words

# Model names with non-default collection or preprocessing.
MODULES = {"director": "campaign", "pitch": "reading", "cord": "reading",
           "raid": "raids"}
PROJECT = ROOT/"docs"/"run-reports"


def withheld(name, folder, stories):
    digest = hashlib.sha256()
    if name in ("stride", "opportunity"):
        seeds = range(65704, 65728)
        mod = None
    else:
        mod = importlib.import_module("fit_" + MODULES.get(name, name))
        if hasattr(mod, "seeds_for"):
            seeds = mod.seeds_for("test")
        else:
            a, b = (mod.PARTS if hasattr(mod, "PARTS") else mod.SPLITS)["test"]
            seeds = [mod.START+j for j in range(a, b)
                     if name != "pursuit" or j % 8 in (0, 3, 6)]
    raw = read(folder, name, seeds, digest)
    if name == "fates":
        sample = mod.prepare(raw, mod.stories(stories), digest)
    elif name == "grounds":
        sample = mod.prepare(raw, read(folder, "prospect", seeds, digest))
    elif hasattr(mod, "prepare"):
        sample = mod.prepare(raw)
    else:
        sample = raw
    x, y = sample[:2]
    metric = next((getattr(mod, key) for key in ('scores', 'errors', 'metrics')
                   if hasattr(mod, key)), evaluate)
    # One E22 prediction can stand for multiple matched scenarios.
    # Collapse only complete groups, with each seed starting a new group.
    ratio, remainder = divmod(len(raw[0]), len(x))
    assert ratio and not remainder and len(y) == len(x)
    groups = []
    for seed in seeds:
        p = folder/f"{name}-{seed}.f32"
        n, _, tail = map(int, np.fromfile(p, dtype="<u4", count=3))
        count, excess = divmod(p.stat().st_size-12, 4*(n+tail)*ratio)
        assert excess == 0
        groups.extend([seed]*count)
    assert len(groups) == len(x)
    return sample, np.array(groups), digest.hexdigest(), metric


@torch.no_grad()
def measure(name, source, stories, m, manifest):
    row = manifest[name]
    digest = hashlib.sha256(json.dumps(m, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
    assert m["format"] == "f32le" and digest == row["sha256"]
    sample, ids, data_hash, metric = withheld(name, source, stories)
    x, y = sample[:2]
    assert len(y) == row["rows"]["test"]
    ready, bank = conditional(m, row["batch"])
    prediction = ready.routed_forward(x)
    goal = (y-words(m["mean"]))/words(m["std"])
    assert goal.shape == prediction.shape
    # Verify that the reloaded network reproduces the archived metric.
    n = len(y)
    native = prediction * words(m["std"]) + words(m["mean"])
    recorded = row["test"]["rmse"]
    rmse = metric(name, sample, native)["rmse"]
    np.testing.assert_allclose(rmse, recorded, rtol=2e-5, atol=1e-6)
    weights = ready.routing.weights_for(ready.models, x, bank)
    h = ready.encoder(x)
    def loss(v):
        return (v-goal).double().square().mean(1).numpy()
    live = loss(prediction)
    def lock(code):
        other = ready.generator(h, code.expand(n, -1))
        err = loss(other)
        assert np.isfinite(err).all()
        return {"mse": float(err.mean()), "extraError": effect(err-live, ids),
                "changed": int(((prediction-other).abs().amax(1)>1e-6).sum())}
    return {"sha256": digest, "data": data_hash, "rows": n, "seeds": len(np.unique(ids)),
            "heads": y.shape[1], "mse": float(live.mean()),
            "averageRoute": lock(weights.mean(0) @ bank.table),
            "equalShare": lock(bank.table.mean(0))}


def audit(folders, stories):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    manifest = json.loads((PROJECT/"v24-models.json").read_bytes())
    models = json.loads(subprocess.check_output(
        ["node", "-e", 'process.stdout.write(JSON.stringify(require("./road/trained.js")))'], cwd=ROOT))
    assert set(models) == set(manifest)
    assert folders.keys() == {k for k, m in models.items() if "particles" in m}
    checked = {}
    for name in sorted(folders):
        result = measure(name, folders[name], stories, models[name], manifest)
        print(name, result["rows"], "live", round(result["mse"], 5),
              "fixed", round(result["averageRoute"]["mse"], 5),
              "equal", round(result["equalShare"]["mse"], 5), flush=True)
        checked[name] = result
    return {
        "metric": "Mean squared error in training standard deviations across all heads including auxiliaries.",
        "change": "Hold the context, decoder and observations fixed. Replace only the mixed code with either the mean test route or equal particle shares.",
        "effect": "Positive extra error favors live routing. Approximate 95% intervals cluster observations by game seed and condition on the fixed code.",
        "scope": "E22 prediction only. This intervention on the trained decoder does not measure the value of the architecture relative to retraining or changes to game outcomes.",
        "models": checked,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("sources", nargs="+", help="name=folder for every conditional model")
    parser.add_argument("--stories", nargs="+", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    sources = {k: Path(v) for k, v in [a.split("=", 1) for a in args.sources]}
    results = audit(sources, args.stories)
    if args.out:
        args.out.write_text(json.dumps(results, indent=2, allow_nan=False)+"\n")
