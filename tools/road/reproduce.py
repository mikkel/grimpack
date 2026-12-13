"""Replay the exact simulators that generated the Bell Road's training labels.

Examples (from the repository root):
  python tools/road/reproduce.py list
  python tools/road/reproduce.py sample /tmp/check --only calls
  python tools/road/reproduce.py collect /tmp/data --jobs 4
  python tools/road/reproduce.py train /tmp/data
  python tools/road/reproduce.py check /tmp/data

Collecting all labels takes hours. A sample plays only the first seed of
each cohort (or the full deterministic map search for the masonry model).
Training uses the current trainers on frozen inputs. Only the explicit
bundle command updates the game after checking parity probes.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

BASE = Path(__file__).resolve().parents[2]
TOOLS = BASE/"tools/road"
REPORTS = BASE/"docs/run-reports"
MANIFEST = REPORTS/"v24-samples.json"
# First use the game that trained the policy, then make decisions with
# the trained policy. Feeding it back into its own collector changes the
# opponents, the draft history and the data even when the seed is fixed.
A = "af402c5a1dcc897131880cb89df2c512e7bc76b8"
P = "9cee0943b9ae1d261b88af0edc54899bdaf5bb7c"
Q = "9d4c1a699dcbc906c84fac1e215e148c226af4f1"
OBSERVER = "aef573cbc478735cbee3d3b25730cb714e355fe0"
REHEARSAL = "b9ac9333219825e0c86b3533b923bfc28dc4208a"
# File stem, archived Git tree, game tool, seed, number, saved folder.
COHORTS = [
    ("shots", A, "flights", 65600, 128, "shots"),
    ("masonry", A, "lanes", None, 8192, "masonry"),
    ("campaign", A, "study", 735200, 1024, "campaign"),
    ("reading", "63631657b13001bb3eaadb503518ac064c19ae36", "study", 862200, 1200, "reading"),
    ("habit", "b614f04e08d375acd8fa3652cdb2daa4bc6936a6", "formations", 794400, 512, "habit"),
    ("raid", "84ba026b07d9b4c56bb66b470b9ab3206c24cee4", "raids", 713200, 864, "raid"),
    ("pulse1", "4af4dbe298aeff284a3c485c3c7782ab4464dc23", "pulse", 758100, 320, "pulse"),
    ("pulse2", P, "pulse", 758420, 480, "pulse"),
    ("fate1", "b76701c58194fb044125f9d753ad8caf3126a324", "fate-trials", 914400, 576, "fate"),
    ("fate2", P, "fate-trials", 914976, 1488, "fate"),
    ("plots", Q, "plots", 1804300, 1600, "plots"),
    ("prospects", Q, "prospects", 1804300, 1600, "plots"),
    ("embers1", "8cec0545fd17442376cd943fca729c002b7bbd9c", "embers", 2735200, 648, "embers"),
    ("embers2", Q, "embers", 2735848, 1944, "embers"),
    ("vow", "69352301595682f6dc25b5c4f76498f0530a4d0b", "embers", 3025400, 3000, "vow"),
    ("calls", "f5fd33d80e80636d935c9763cd03447ba28527f5", "clashes", 2210058, 2160, "calls"),
    ("double", "0798699e110ca5f29492514474d1ef879583d6dc", "clashes", 2264058, 1728, "calls"),
    ("steps", "bf7e4b71a5d9a9dea288397c23072363b832f364", "steps", 3821900, 1280, "steps"),
    ("defense", Q, "garrison", 1804300, 1600, "defense"),
    ("chains", "f9b159d633a74dbcba1848598d1bc8e4aabafc96", "chains", 3316110, 1920, "chains"),
    ("purse", "34f26aa1ac62dd603a759d659783bf3439f5dfc8", "purse", 3798400, 2880, "purse"),
]
# Model name, inputs and trainer (the order of this table is also the bundle order).
MODELS = {
    "stride": ("shots", "routed"),
    "opportunity": ("shots", "routed"),
    "masonry": ("masonry", "masonry"),
    "director": ("campaign", "fit_campaign"),
    "pursuit": ("campaign", "fit_pursuit"),
    "pitch": ("reading", "fit_reading"),
    "cord": ("reading", "fit_reading"),
    "habit": ("habit", "fit_habit"),
    "raid": ("raid", "fit_raids"),
    "pulse": ("pulse", "fit_pulse"),
    "fates": ("fate", "fit_fates"),
    "grounds": ("plots", "fit_grounds"),
    "embers": ("embers", "fit_embers"),
    "calls": ("calls", "fit_calls"),
    "footwork": ("steps", "fit_footwork"),
    "garrison": ("defense", "fit_garrison"),
    "vow": ("vow", "fit_vow"),
    "chains": ("chains", "fit_chains"),
    "purse": ("purse", "fit_purse"),
}
# Reproduce a candidate with --only purse. It is not part of the live bundle.
EXPERIMENTS = {"purse": "v24-purse.json"}
SERVED = [k for k in MODELS if k not in EXPERIMENTS]


def run(argv, here=BASE):
    subprocess.run(list(map(str, argv)), cwd=here, check=True)


def checkout(src, revision, *paths):
    with tempfile.TemporaryFile() as archive:
        subprocess.run(["git", "archive", revision, "--", *paths], cwd=BASE, stdout=archive, check=True)
        archive.seek(0)
        subprocess.run(["tar", "x", "-C", src], stdin=archive, check=True)


def fingerprints(folder, seed, label):
    files = [folder/"stone.f32"] if seed is None else sorted(folder.glob(f"*-{seed}.f32"))
    # A later training run joins deployments under the garrison prefix.
    if folder.name == "defense":
        files = [f for f in files if f.name.startswith("defense-")]
    # Raw outcomes and advance floor readings share a folder and seed.
    if label in ("plots", "prospects"):
        prefix = "grounds-" if label == "plots" else "prospect-"
        files = [f for f in files if f.name.startswith(prefix)]
    if not files:
        raise FileNotFoundError(f"No observations in {folder} for {seed}")
    return {f.name: sha256(f.read_bytes()).hexdigest() for f in files}


def collect(row, work, jobs, sample):
    label, revision, tool, start, n, key = row
    folder = work/key
    folder.mkdir(exist_ok=True)
    count = 1 if sample and start is not None else n
    with tempfile.TemporaryDirectory(prefix="grimpack-replay-") as src:
        checkout(src, revision, "*.js")
        if key == "defense":
            # Add the observation functions without changing the engine or
            # weights. The join checks that all four deployments still match.
            checkout(src, OBSERVER, "road/garrison.js", "tools/road/garrison.js", "tools/road/plots.js")
        elif label == "prospects":
            checkout(src, REHEARSAL, "road/garrison.js", "road/prospect.js",
                     "tools/road/plots.js", "tools/road/prospects.js")
        cmd = ["node", f"tools/road/{tool}.js"]
        if key == "masonry":
            run([*cmd, folder, count], src)
        elif key == "shots":
            def shots(seed):
                run([*cmd, folder, *range(seed, min(seed+8, start+count))], src)
            with ThreadPoolExecutor(jobs) as pool:
                list(pool.map(shots, range(start, start+count, 8)))
        else:
            option = {"reading": "learn", "campaign": "collect"}.get(key, "work")
            cmd += [f"--{option}={folder}", f"--start={start}", f"--count={count}", f"--jobs={jobs}"]
            if label in ("double","vow"):
                cmd.append("--" + label)
            if label not in ("defense", "prospects"):
                cmd.append(f"--output={work/(label+'.jsonl')}")
            run(cmd, src)
    return fingerprints(folder, start, label)


def fit(name, work):
    key, trainer = MODELS[name]
    cmd = [sys.executable, TOOLS/f"{trainer}.py", work/key]
    if trainer in ("routed", "fit_reading", "fit_campaign"):
        cmd.append(name)
    if name == "fates":
        cmd += ["--stories", work/"fate1.jsonl", work/"fate2.jsonl"]
    if name == "garrison":
        cmd += ["--join", work/"plots"]
    run(cmd)
    check(name, work)


def check(name, work):
    key, _ = MODELS[name]
    obs = json.loads((work/key/(name+"-report.json")).read_text())
    if name in EXPERIMENTS:
        expected = json.loads((REPORTS/EXPERIMENTS[name]).read_text())
    else:
        expected = json.loads((REPORTS/"v24-models.json").read_text())[name]
    for label in ["data", "sha256"]:
        if obs[label] != expected[label]:
            raise RuntimeError(f"{name} {label} mismatch. Expected {expected[label]}, got {obs[label]}")
    # The stored export is a compact, stable-order UTF-8 encoding. Check
    # the actual parameter bytes as well as the trainer's record.
    digest = sha256((work/key/(name+".json")).read_bytes()).hexdigest()
    if digest != expected["sha256"]:
        raise RuntimeError(f"Changed parameters for {name}: {digest}")
    print("Matched", name, digest, flush=True)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["list", "sample", "collect", "train", "check", "bundle"])
    parser.add_argument("folder", nargs="?", type=Path)
    parser.add_argument("--jobs", type=int, default=2)
    parser.add_argument("--only", nargs="+", choices=MODELS)
    args = parser.parse_args()
    names = args.only or SERVED
    keys = {MODELS[k][0] for k in names}
    if "garrison" in names:
        keys.add("plots")
    rows = [row for row in COHORTS if row[-1] in keys and
            (row[0] != "prospects" or "grounds" in names)]
    if args.action == "list":
        for label, sha, tool, seed, n, key in rows:
            print(label, sha, tool, seed if seed is not None else "map pool", n, key)
        return
    if not args.folder or args.jobs <= 0:
        parser.error("Expected a work directory and a positive worker count")
    work = args.folder.resolve()
    if args.action == "check":
        for name in names:
            check(name, work)
        return
    if args.action == "bundle":
        if args.only:
            parser.error("A bundle needs all models")
        for name in names:
            check(name, work)
        run(["node", TOOLS/"bundle.js", *[f"{k}={work/MODELS[k][0]}" for k in SERVED]])
        return
    if args.action == "train":
        os.environ["PYTHONHASHSEED"] = "0"
        os.environ["OPENBLAS_NUM_THREADS"] = "1"
        os.environ["OMP_NUM_THREADS"] = "1"
        import pg_source
        print("ParticleGAN", pg_source.release(), flush=True)
        for name in names:
            fit(name, work)
        return
    work.mkdir(exist_ok=True, parents=True)
    expected = json.loads(MANIFEST.read_text())
    for row in rows:
        label = row[0]
        print("Collecting", label, flush=True)
        result = collect(row, work, args.jobs, args.action == "sample")
        if result != expected[label]:
            raise RuntimeError(f"First record mismatch in {label}: {result}")
        print("Verified", label, result, flush=True)


if __name__ == "__main__":
    main()
