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
def conditional(m, batch, check=None):
    # Load the very same conditional network for parity tests and for
    # interventions. Start from the documented seed to compare the bank.
    torch.manual_seed(0)
    dims = (m["encode"][0][1], m["encode"][1][1], m["decode"][0][1])
    policy = routed.bind(m["encode"][0][0], m["decode"][-1][1], batch, dims)
    ready = policy.served_model()
    layers(ready.encoder.layers, m["encode"])
    restore(ready.router.query, m["query"])
    layers(ready.generator.layers, m["decode"])
    candidate = routed.bank(ready)
    deployed = words(m["particles"]).view_as(candidate.table)
    if check:
        check(candidate.table, deployed)
    candidate.table.copy_(deployed)
    candidate.log_mass.copy_(words(m["mass"]))
    return ready, candidate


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
        ready, candidate = conditional(m, item["batch"], rows)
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


def verify(path=None, captured=None):
    torch.manual_seed(0)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    home = Path(particlegan.__file__).resolve().parent
    script = Path(__file__)
    logs = json.loads(captured.read_bytes() if captured else
                      subprocess.check_output(["node", str(script.with_name("observations.js"))]))
    manifest = json.loads((script.parents[2]/"docs/run-reports/v24-models.json").read_bytes())
    if set(logs["data"]) != set(manifest):
        raise ValueError("Incomplete model set")
    report = {"runs": logs["runs"], "runtime": logs["runtime"], "torch": str(torch.__version__),
              "particleGAN": getattr(particlegan, "__version__", None),
              "upstream": {key: hashlib.sha256((home/key).read_bytes()).hexdigest()
                           for key in ("policy.py", "routing.py", "particle_prior.py")},
              "models": {}}
    if "site" in logs:
        report["site"] = logs["site"]
    for name, info in logs["data"].items():
        data = json.dumps(info["model"], separators=(",",":"), allow_nan=False)
        expected = manifest[name]
        if not (hashlib.sha256(data.encode()).hexdigest() == info["digest"] == expected["sha256"]
                and info["batch"] == expected["batch"] and info["steps"] == expected["steps"]):
            raise ValueError("Model differs from release: "+name)
        assert len(info["observations"]) == len(info["inputs"]) == min(96, info["calls"]) > 0
        stats = replay(info)
        print(name, stats["calls"], stats["samples"], stats["output"]["max"], flush=True)
        report["models"][name] = stats
    if path:
        path.write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")
    return report


def compare_clients(paths, *, exact=False):
    """Run one release across browser engines and a reference Node trace.

    Counters include repeated evaluations on alternative actions. Compare
    samples only after matching the exact sequence of nights and call counts.
    """
    sources = [json.loads(p.read_bytes()) for p in paths]
    reference = sources[0]
    report = {"runs": reference["runs"], "clients": []}
    assert reference["runtime"].startswith("node ")
    for path, source in zip(paths, sources):
        result = verify(captured=path)
        assert len(source["runs"]) == len(reference["runs"])
        for run, expected in zip(source["runs"], reference["runs"]):
            for k in ("seed","diff","profile","route","nights","trace"):
                if run[k] != expected[k]:
                    raise ValueError(f"{path.name} mismatch in {k} on {run['seed']}")
        client = {"runtime": source["runtime"], "site": source.get("site"),
                  "compared": 0, "maxOutputError": 0., "maxRoutingError": 0.,
                  "maxCodeError": 0., "maxDifferenceFromNode": 0.}
        for key, values in result["models"].items():
            item, ref = source["data"][key], reference["data"][key]
            if values["calls"] != ref["calls"]:
                raise ValueError(f"Diverging {key} call count in {path.name}")
            np.testing.assert_allclose(item["inputs"], ref["inputs"], atol=1e-5, rtol=0)
            if exact and (item["inputs"] != ref["inputs"] or item["observations"] != ref["observations"]):
                raise ValueError(f"{path.name} differs from the release runtime for {key}")
            client["compared"] += values["samples"]
            for attr, field in (("maxOutputError","output"),("maxRoutingError","routing"),("maxCodeError","code")):
                if field in values:
                    client[attr] = max(client[attr],values[field]["max"])
                    actual = np.array([o[field] for o in item["observations"]])
                    baseline = np.array([o[field] for o in ref["observations"]])
                    np.testing.assert_allclose(actual, baseline, atol=1e-5, rtol=0)
                    client["maxDifferenceFromNode"] = max(client["maxDifferenceFromNode"],
                                                           float(np.max(np.abs(actual-baseline))))
        report["clients"].append(client)
        if source is reference:
            report["models"] = result["models"]
            for k in ("torch","particleGAN","upstream"):
                report[k] = result[k]
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path)
    parser.add_argument("--capture", type=Path, help="BROWSER_CAPTURE from tools/check-inference.js")
    parser.add_argument("--clients", nargs="+", type=Path,
                        help="Node capture followed by browser captures of the same release")
    parser.add_argument("--exact", action="store_true",
                        help="Require identical sampled inputs and readings across JavaScript clients")
    args = parser.parse_args()
    if args.exact and not args.clients:
        parser.error("--exact requires --clients")
    if args.clients:
        if not args.out or args.capture or len(args.clients)<2:
            parser.error("--clients expects a reference, browser captures and --out")
        args.out.write_text(json.dumps(compare_clients(args.clients, exact=args.exact),indent=2,allow_nan=False)+"\n")
    else:
        verify(args.out, args.capture)
