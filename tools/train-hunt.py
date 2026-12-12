"""Adversarial search against two versions of particle6, in complete Torment games.

Use train-tracker.py first to train the position model. This second
experiment learns when and how the pack should act on its predictions.
No Python dependency in the game. See docs/HUNT.md.
"""
import argparse
import hashlib
import json
import random
import statistics
import subprocess
from pathlib import Path

from learn import ROOT, fingerprint, propose, store, top

REPORT = ROOT / "docs/run-reports/v22-players.json"
PLAYER = json.loads(REPORT.read_text())
assert PLAYER["names"]["particle"] == "particle6"
# Contiguous blocks chosen using only the layout from the first RNG draw.
TRAIN, SCREEN, VALIDATE, FINALS = (545048, 8), (552015, 8), (556010, 32), (464255, 128)
POPULATION, KEEP, SAMPLES = 72, 24, 32
# Starting example from a 24-seed development comparison. A hunter
# estimates which exit is still free while another keeps up the chase.
NET = [
    0.391644077167427, 0.8473611191791002, 0.6000646606529629, 0.40665771667036044,
    -0.38491624436184124, 0.7761134102303775, 0.38381065463065567, -0.3964325897915293,
    -0.2912574285758238, 0.6260850523057886, -0.027098977605457097, 0.7666611253416213,
    -0.581841461065493, 0.5525876410554047, -0.17074269092133432, -0.21598866421880247,
    1, -0.01956853245886614, 0.3913140701967781, -0.7941166698991617,
    0.3545131552216543, -0.20762918578216305, 0.8515498555395375, 0.1388660393031138,
    0.6017935618256289, -0.6590918278026452, -0.7577419796386493, 0.24764519481410008,
    0.99, -0.8437572281197883, -0.9147725388809007, 0.25977923951732884,
    -0.7013337003329256, 0.8838234057888466, -0.8163836525345025, 0.9167902904599596,
    0.8342314086626106, 0.9503709989325317, -0.17581044466687756, -0.1443583509598394,
    0.0621315895011092, 0.43357270437068296, -1, -1,
    1, 0.6, 0.77, 0.85,
    0.9,
]
OPPONENTS = {"original": False, "mobile": True}


def digest():
    h = hashlib.sha256(fingerprint(include_policy=False).encode())
    h.update(REPORT.read_bytes())
    h.update(Path(__file__).read_bytes())
    return h.hexdigest()


def death(r):
    return not r["win"] and r["cause"] != "Last light"


def active_kill(row):
    # Do not pay the knockout bonus when a stuck player barely moved.
    return death(row) and row["nights"][-1]["moving"] >= 5


def fitness(row):
    # The primary target is a dead knight. Taking all four flames is a
    # secondary success. Damage rate and wounded nights break close ties
    # without rewarding stalling or long farming sessions.
    pressure = min(1, row["loss"] / max(60, row["seconds"]) / 1.45)
    wounded = statistics.mean(max(0, 1 - n["min"] / 65) for n in row["nights"])
    return 3 * active_kill(row) + .25 * (row["cause"] == "Last light") + .92 * pressure + .75 * wounded


def summary(rows):
    return dict(games=len(rows), kills=sum(map(death, rows)), activeKills=sum(map(active_kill, rows)),
                lights=sum(r["cause"] == "Last light" for r in rows), wins=sum(r["win"] for r in rows),
                seconds=sum(r["seconds"] for r in rows), hits=sum(r["hits"] for r in rows),
                damage=sum(r["loss"] for r in rows))


def play(work, stage, roster, block, jobs):
    start, count = block
    settings = dict(digest=digest(), block=block, roster=roster)
    key = hashlib.sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest()
    done = work / (stage + ".sha256")
    raw = work / (stage + ".jsonl")
    if not done.exists() or done.read_text() != key or not raw.exists():
        matrix = work / (stage + ".json")
        trials = []
        for name, weights in roster.items():
            for opponent, recover in OPPONENTS.items():
                entry = dict(id=name + "/" + opponent, profile="planner",
                             policy=PLAYER["finalists"]["particle"], config=dict(recover=recover))
                if weights is None:
                    entry.update(horde="classic")
                else:
                    entry.update(monsterWeights=weights)
                trials.append(entry)
        store(matrix, trials)
        print(stage, len(roster), "packs x", count, "seeds x 2 knights", flush=True)
        with raw.open("w") as stream:
            subprocess.run([
                "node", "tools/trials.js", "--matrix", str(matrix), "--modes", "torment",
                "--seed", str(start), "--count", str(count), "--jobs", str(jobs)],
                cwd=ROOT, stdout=stream, check=True)
    results = {k: {v: {} for v in OPPONENTS} for k in roster}
    with raw.open() as stream:
        for line in stream:
            r = json.loads(line)
            name, opponent = r["id"].split("/")
            rows = results[name][opponent]
            assert r["seed"] not in rows and r["diff"] == "torment"
            assert r["profile"] == "planner" and r["nights"]
            assert bool(r["cause"]) == (not r["win"])
            rows[r["seed"]] = r
    scores = {}
    for name, entries in results.items():
        pairs = {}
        for opponent, group in entries.items():
            assert sorted(group) == list(range(start, start + count))
            pairs[opponent] = [group[k] for k in sorted(group)]
        # Both opponents have the same learned preferences. Give twice
        # the weight to the knight that can escape a tight turn.
        original, mobile = pairs["original"], pairs["mobile"]
        total = original + mobile
        scores[name] = dict(**summary(total), original=summary(original), mobile=summary(mobile),
                            score=round(statistics.mean(map(fitness, total + mobile)), 7))
    assert digest() == settings["digest"], "Simulation changed during search"
    store(work / (stage + "-scores.json"), scores)
    done.write_text(key)
    for k in top(scores, "", 4):
        print(stage, k, scores[k]["score"], scores[k]["activeKills"], "active kills", flush=True)
    return scores


def rank(row):
    original = row["original"]
    mobile = row["mobile"]
    return (original["activeKills"] + 2 * mobile["activeKills"], mobile["activeKills"],
            row["damage"] / row["seconds"], row["hits"] / row["seconds"])


def search(work, jobs):
    work.mkdir(parents=True, exist_ok=True)
    version = digest()
    names = json.loads(subprocess.check_output(
        ["node", "-p", "JSON.stringify(require('./hunt').names)"], cwd=ROOT))
    rng = random.Random(239)

    def uniform(n, label):
        return {label + str(i): [rng.uniform(-1, 1) for _ in names] for i in range(n)}

    # Two thirds start at random. One third explore near the interception
    # tactic from development games. The same point also enters the
    # validation round unchanged, as a check on the learned proposals.
    assert len(names) == len(NET)
    initial = uniform(POPULATION, "seed")
    for i in range(POPULATION // 3):
        initial["seed" + str(i)] = [
            min(1, max(-1, x + rng.gauss(0, .29))) for x in NET
        ]
    train = play(work, "train", initial, TRAIN, jobs)
    elite = [initial[k] for k in top(train, "seed", KEEP)]
    proposals = propose(elite, work, count=SAMPLES)
    candidates = uniform(SAMPLES, "uniform")
    candidates.update({"particle" + str(i): p for i, p in enumerate(proposals)})
    # A simple mutation/crossover control also sees the successful packs.
    for i in range(SAMPLES // 2):
        a, b = rng.sample(elite, 2)
        candidates["cross" + str(i)] = [
            min(1, max(-1, rng.choice(pair) + rng.gauss(0, .16))) for pair in zip(a, b)]
    candidates.update({k: initial[k] for k in top(train, "seed", 8)})
    screen = play(work, "screen", candidates, SCREEN, jobs)
    finalists = {"classic": None, "center": [0.] * len(names), "net": NET}
    families = ("particle", "uniform", "cross", "seed")
    for family in families:
        for name in top(screen, family, 4):
            finalists[name] = candidates[name]
    # Carry the best pack against the mobile knight into the last two
    # stages. Set the extra switches to -1 to preserve its behavior.
    prior = ROOT / "docs/run-reports/v23-recovery.json"
    previous = json.loads(prior.read_text())
    assert previous["player"] == PLAYER["names"]["particle"] and previous["recovered"]
    assert previous["preferences"] == names[:-5]
    finalists["previous"] = previous["selectedWeights"] + [-1.] * 5
    validation = play(work, "validation", finalists, VALIDATE, jobs)
    controls = ["classic", "previous", "net"]
    ranked = {k: v for k, v in validation.items() if k not in controls}
    field = {k: finalists[k] for k in controls + top(ranked, "", 4)}
    finals = play(work, "finals", field, FINALS, jobs)
    winner = max((k for k in finals if k != "classic"), key=lambda k: rank(finals[k]))
    assert version == digest()
    policies = {family: top(validation, family, 1)[0] for family in families}
    report = dict(
        digest=version, player=PLAYER["names"]["particle"], playerPolicy=PLAYER["finalists"]["particle"],
        mode="torment", selected=winner, preferences=names, selectedWeights=finalists[winner],
        families=policies, validation=validation, finals=finals, finalsGames=2*len(field)*FINALS[1],
        finalists=field, opponents=OPPONENTS, previous=previous["selected"], prior=hashlib.sha256(prior.read_bytes()).hexdigest(),
        splits=dict(train=TRAIN, screen=SCREEN, validation=VALIDATE, finals=FINALS),
        population=POPULATION, seeded=POPULATION // 3, elite=KEEP, trainedGames=2*len(initial)*TRAIN[1],
        screenGames=2*len(screen)*SCREEN[1], validationGames=2*len(finalists)*VALIDATE[1],
        screen={p: {metric: sum(v[metric] for k, v in screen.items() if k.startswith(p))
                    for metric in ("games", "kills", "activeKills", "lights", "wins", "hits", "damage")} for p in families})
    store(work / "hunt.json", report)
    output = f"""// Generated by tools/train-hunt.py. Validated pack {winner} against particle6.
(function (root, weights) {{
  if (typeof module !== "undefined" && module.exports) module.exports = weights;
  else root.HuntWeights = weights;
}})(globalThis, Object.freeze(""" + json.dumps(finalists[winner]) + "));\n"
    (work / "hunt-policy.js").write_text(output)
    print("Final selection", winner, finals[winner], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("--jobs", type=int, default=4, choices=range(1, 33))
    args = parser.parse_args()
    search(args.work.resolve(), args.jobs)
