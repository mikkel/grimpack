"""Read the published JavaScript back into ParticleGAN. No retraining.

Subprocess runs the actual engine and takes a deterministic reservoir of
inputs to each policy. Compare the deployed routing weights, mixed codes
and outputs against ParticleGAN's serving API on exactly those inputs.
"""
import argparse
import base64
import hashlib
from pathlib import Path
import json
import subprocess

import numpy as np
import torch
from torch import nn
import particlegan

import masonry
import routed


def words(raw):
    return torch.from_numpy(np.frombuffer(base64.b64decode(raw, validate=True), dtype="<f4").copy())


def restore(layer, params):
    size, width, values = params
    assert (layer.in_features, layer.out_features) == (size, width)
    w = words(values).reshape(width, size+1)
    layer.weight.copy_(w[:, :-1])
    layer.bias.copy_(w[:, -1])


def layers(mod, params):
    for block, values in zip((m for m in mod if isinstance(m, nn.Linear)), params, strict=True):
        restore(block, values)


@torch.no_grad()
def replay(item):
    m = item["model"]
    if m["format"] != "f32le":
        raise ValueError("Unexpected model format")
    # Rebuild the documented deterministic initial table to measure
    # learning separately from exact agreement with the served weights.
    torch.manual_seed(0)
    stats = {"calls": item["calls"], "samples": len(item["inputs"]),
             "sha256": item["digest"]}

    def rows(start, end):
        change = (start-end).norm(dim=1)
        stats["particles"] = len(change)
        stats["changedFromInit"] = int((change > 1e-6).sum())
        stats["meanDistanceFromInit"] = change.mean().item()

    def compare(field, target):
        actual = torch.tensor([o[field] for o in item["observations"]], dtype=torch.float64)
        assert actual.shape == target.shape
        error = (target.double()-actual).abs()
        stats[field] = {"max": error.max().item(), "mean": error.mean().item()}
        torch.testing.assert_close(actual, target.double(), atol=1e-4, rtol=0)

    if "prior" in m:
        _, trainer = masonry.construct(item["steps"])
        ready = trainer.served_model()
        table = words(m["prior"]).view(m["rows"], -1)
        rows(ready.table, table)
        ready.table.copy_(table)
        ready.prior.z.copy_(table)
        layers(ready.generator, m["layers"])
        compare("output", ready.generate(ready.table[item["inputs"]]))
    else:
        dims = (m["encode"][0][1], m["encode"][1][1], m["decode"][0][1])
        policy = routed.bind(m["encode"][0][0], m["decode"][-1][1], item["batch"], dims)
        ready = policy.served_model()
        layers(ready.encoder.layers, m["encode"])
        restore(ready.router.query, m["query"])
        layers(ready.generator.layers, m["decode"])
        candidate = routed.bank(ready)
        deployed = words(m["particles"]).view_as(candidate.table)
        rows(candidate.table, deployed)
        candidate.table.copy_(deployed)
        candidate.log_mass.copy_(words(m["mass"]))
        x = torch.tensor(item["inputs"], dtype=torch.float32)
        prediction = ready.routed_forward(x)
        weights = ready.routing.weights_for(ready.models, x, candidate)
        compare("routing", weights)
        compare("code", weights @ candidate.table)
        compare("output", prediction * words(m["std"]) + words(m["mean"]))
        fixed = weights.mean(0) @ candidate.table
        ablated = ready.generator(ready.encoder(x), fixed.expand(len(x), -1))
        delta = (prediction-ablated).abs()
        stats["routingEffect"] = {
            "meanVariation": float((weights - weights.mean(0)).abs().sum(1).mean()/2),
            "meanStd": delta.mean().item(), "maxStd": delta.max().item(),
            "outputsChanged": int((delta.amax(1) > 1e-6).sum()),
        }
    return stats


def verify(path=None):
    torch.manual_seed(0)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    home = Path(particlegan.__file__).resolve().parent
    logs = json.loads(subprocess.check_output(["node", str(Path(__file__).with_name("observations.js"))]))
    report = {"runs": logs["runs"], "torch": str(torch.__version__),
              "particleGAN": getattr(particlegan, "__version__", None),
              "upstream": {key: hashlib.sha256((home/key).read_bytes()).hexdigest()
                           for key in ("policy.py", "routing.py", "particle_prior.py")},
              "models": {}}
    for name, info in logs["data"].items():
        stats = replay(info)
        print(name, stats["calls"], stats["samples"], stats["output"]["max"], flush=True)
        report["models"][name] = stats
    if path:
        path.write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path)
    verify(parser.parse_args().out)
