"""Offline policy search for Grimpack. Nothing here runs in the game.

The job of ParticleGAN is to propose combinations of continuous preferences
from successful players. Only legal game outcomes can select a player.
No approximate combat, gradients through the game, or tuning on final
test seeds. See docs/BALANCE.md for the exact scope of the experiment.
"""

import argparse
import hashlib
import json
import os
import random
import statistics
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIMENSIONS = 16
POPULATION, KEEP, TRIALS, FINALISTS = 64, 20, 24, 4
# The first contiguous blocks from 41100, 42100 and 43100 that put
# equal numbers on the four floor plans. Chosen using map IDs alone.
TRAIN, SCREEN, VALIDATE = (41103, 8), (42213, 8), (43159, 16)
STEPS = 1200


def store(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")


def fingerprint(*, include_policy=True):
    files = [
        "engine.js",
        "physics.js",
        "procession.js",
        "cathedral.js",
        "balance.js",
        "ritual.js",
        "cards.js",
        "assets/matter.min.js",
        "tools/bot.js",
        "tools/tactician.js",
        "tools/trials.js",
        "tools/learn.py",
        "hunt.js",
        "tracking.js",
        "hunt-tracker.js",
    ]
    if include_policy:
        files.append("hunt-policy.js")
    h = hashlib.sha256()
    for name in files:
        h.update((ROOT / name).read_bytes())
    return h.hexdigest()


def rows(policies, seeds, work, name, jobs):
    seed, count = seeds
    matrix = work / (name + ".json")
    results = work / (name + ".jsonl")
    settings = {"digest": fingerprint(), "seeds": seeds, "policies": policies}
    key = hashlib.sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest()
    done = work / (name + ".sha256")
    if not done.exists() or done.read_text() != key:
        print(name, len(policies), "policies on", seeds, flush=True)
        store(matrix, [{"id": k, "policy": v} for k, v in policies.items()])
        with results.open("w") as log:
            subprocess.run(
                [
                    "node",
                    "tools/trials.js",
                    "--matrix",
                    str(matrix),
                    "--modes",
                    "torment",
                    "--count",
                    str(count),
                    "--seed",
                    str(seed),
                    "--jobs",
                    str(jobs),
                ],
                check=True,
                cwd=ROOT,
                stdout=log,
            )
        done.write_text(key)
    data = {k: {} for k in policies}
    for line in results.read_text().splitlines():
        row = json.loads(line)
        assert row["diff"] == "torment" and row["seed"] not in data[row["id"]]
        data[row["id"]][row["seed"]] = row
    summary = {}
    for k, trials in data.items():
        assert sorted(trials) == list(range(seed, seed + count))
        sample = [trials[i] for i in sorted(trials)]

        # Reaching another night pays more than a flawless partial run.
        # Survival has priority. Break close ties on flames and damage.
        def utility(r):
            return (
                r["done"]
                + 3 * int(r["win"])
                + 0.065 * r["saved"]
                + 0.45 * int(r["unbroken"])
                + 0.18 * max(0, 1 - r["loss"] / 300)
            )

        summary[k] = dict(
            score=round(statistics.mean(map(utility, sample)), 6),
            wins=sum(r["win"] for r in sample),
            unbroken=sum(r["unbroken"] for r in sample),
            saved=sum(r["saved"] for r in sample),
            hits=sum(r["hits"] for r in sample),
        )
    store(work / (name + "-scores.json"), summary)
    return summary


def propose(elite, work, count=TRIALS, steps=STEPS):
    import torch
    from torch import nn
    from particlegan import GANTrainer, get_recipe, init

    torch.set_num_threads(1)
    torch.manual_seed(0)
    torch.use_deterministic_algorithms(True)
    dimensions = len(elite[0])
    recipe = get_recipe("unified_v17", total_steps=steps, num_particles=256, batch_size=128, z_dim=12)
    net = nn.Sequential(
        nn.Linear(recipe.z_dim, 64), nn.LeakyReLU(0.2), nn.Linear(64, dimensions), nn.Tanh()
    )
    critic = nn.Sequential(nn.Linear(dimensions, 64), nn.LeakyReLU(0.2), nn.Linear(64, 1))
    for module in (net, critic):
        init.deterministic_orthogonal_(module, seed=0)
    prior = init.deterministic_orthogonal_(recipe.make_prior())
    trainer = GANTrainer(recipe, net, critic, prior=prior, seed=0)
    data = torch.tensor(elite, dtype=torch.float32)
    data_rng = torch.Generator().manual_seed(1)
    for i in range(steps):
        index = torch.randint(len(data), (recipe.batch_size,), generator=data_rng)
        trainer.step(data[index])
        if (i + 1) % 200 == 0:
            print("ParticleGAN", i + 1, "/", steps, flush=True)
    sample = trainer.sample(count, generator=torch.Generator().manual_seed(2))
    assert tuple(sample.shape) == (count, dimensions)
    assert torch.isfinite(sample).all() and sample.abs().max() <= 1
    print(
        "Generated",
        len(sample),
        "proposals. Mean marginal std",
        round(sample.std(dim=0).mean().item(), 3),
        flush=True,
    )
    store(work / "proposed.json", sample.tolist())
    return sample.tolist()


def top(table, prefix, n):
    return sorted((k for k in table if k.startswith(prefix)), key=lambda k: (-table[k]["score"], k))[:n]


def search(work, jobs):
    work.mkdir(exist_ok=True, parents=True)
    version = fingerprint()
    rng = random.Random(0)

    def random_pool(prefix, n):
        return {prefix + str(i): [rng.uniform(-1, 1) for _ in range(DIMENSIONS)] for i in range(n)}

    initial = random_pool("seed", POPULATION)
    scores = rows(initial, TRAIN, work, "train", jobs)
    elite = [initial[k] for k in top(scores, "seed", KEEP)]
    samples = propose(elite, work)
    # Same number of fresh uniform controls and learned proposals.
    screen = random_pool("uniform", TRIALS)
    screen.update({"particle" + str(i): v for i, v in enumerate(samples)})
    screened = rows(screen, SCREEN, work, "screen", jobs)
    finalists = {"default": [0.0] * DIMENSIONS}
    for prefix in ("uniform", "particle"):
        for key in top(screened, prefix, FINALISTS):
            finalists[key] = screen[key]
    for k in top(scores, "seed", FINALISTS):
        finalists[k] = initial[k]
    validation = rows(finalists, VALIDATE, work, "validation", jobs)
    assert version == fingerprint(), "Run inside a fixed copy of the simulation"
    winner = top(validation, "", 1)[0]
    winners = {p: top(validation, p, 1)[0] for p in ["seed", "particle", "uniform", "default"]}
    result = dict(
        digest=version,
        selected=winner,
        validation=validation,
        screen={
            p: {
                "wins": sum(v["wins"] for k, v in screened.items() if k.startswith(p)),
                "runs": TRIALS * SCREEN[1],
            }
            for p in ["uniform", "particle"]
        },
        finalists={k: finalists[v] for k, v in winners.items()},
        names=winners,
    )
    store(work / "players.json", result)
    print(json.dumps(result, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("--jobs", type=int, default=min(os.cpu_count() or 1, 4))
    args = parser.parse_args()
    search(args.work.resolve(), args.jobs)
