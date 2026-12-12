# Grimpack v22 · Testing a defense

These results describe **Classic monsters**. The [v23 hunt](HUNT.md)
tests the new pack against the frozen ParticleGAN knight. The tower
comparison below continues to use its original encounters.

[Compare the towers](https://mikkel.github.io/grimpack/strategy/) · [Play the game](https://mikkel.github.io/grimpack/) · [Download the results](run-reports/v22-balance.json) · [Previous version](https://github.com/mikkel/grimpack/blob/dc81590/docs/BALANCE.md)

## What a good position buys you

**Moving the defense mattered most when a fire was at risk.** On Torment,
the planner won 61 of 64 games and kept every fire in 30 of them. The
same player instructed to build near the center and stay there won 47
and kept every fire in four. Both could use barricades and chains. Taking
those away from the central builder cut it to 34 wins and zero Unbroken.

A good defense buys the knight time to be somewhere else. The ring gives
15% more damage or healing but shrinks during the fight. Perches reach 30%
farther and see over stone. Moving one tower there can leave a different
tower outside the Font’s haste aura, change which tower a barricade links
to, and open a gap in a line of fire. The best position can change even
when nobody buys a card.

Try these two comparisons. Select a tower under either map to see which
parts of the opening approach it can reach.

* [The Colonnade, Night 3](https://mikkel.github.io/grimpack/strategy/?mode=torment&vs=core&night=3&seed=69641).
  Both players have the same level 2 Grave Bell, Blood Font and Frost Obelisk.
  The obelisk in the ring deals 1,149 damage, the one on the perch 971.
  The central formation loses the southwest fire and takes four hits.
  The planner keeps it and takes two. The walls and the Font move too.
* [The Crooked Choir, Night 1](https://mikkel.github.io/grimpack/strategy/?mode=torment&vs=core&night=1&seed=69647).
  One Grave Bell and a free barricade on each side. The planner snares
  twelve enemies and loses the northeast fire. The central formation
  snares two and keeps it. Both knights escape unhurt.

A placement decision can change later kills, ash, upgrades, movement,
broken walls and the thief’s next target. These comparisons measure the
whole strategy over a campaign. They cannot tell us exactly how much one
extra tile of range is worth. The viewer reconstructs the **start** of a
night, with actual results from the whole fight. It rounds the knight’s
position and remaining cover health. The ground arrows show the first
approach. The dead can turn to follow you.

## The matched campaigns

Each strategy played both difficulties on seeds **69641 through 69704**.
Each set of 64 contains 16 of each cathedral. We chose the first such
consecutive block starting at or after 68100 using map IDs alone.
The reference player was selected on separate seeds before the test.
All **2,688** games finished, covering **24,203** nights. A win requires
beating Vesper with a fire still lit. An Unbroken win requires zero thefts,
even if a lost fire was rekindled along the way.

| Player | Vigil W | Vigil U | Torment W | Torment U | Planner alone | Other alone |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Planner | 64 | 53 | 61 | 30 | — | — |
| Fixed sites | 63 | 48 | 56 | 23 | 6 | 1 |
| Central with walls | 64 | 23 | 47 | 4 | 14 | 0 |
| No walls | 64 | 50 | 55 | 20 | 8 | 2 |
| Center only | 61 | 20 | 34 | 0 | 27 | 0 |
| Perches first | 64 | 52 | 58 | 24 | 4 | 1 |
| Slower | 64 | 50 | 54 | 18 | 8 | 1 |
| Auto | 63 | 50 | 60 | 21 | 3 | 2 |
| Silent | 63 | 47 | 50 | 24 | 12 | 1 |
| Simple combat | 64 | 61 | 28 | 20 | 34 | 1 |
| Cautious combat | 57 | 51 | 2 | 2 | 59 | 0 |
| Ignore fires | 2 | 0 | 0 | 0 | 61 | 0 |
| Counter | 59 | 28 | 1 | 0 | 60 | 0 |
| Kiting | 29 | 13 | 0 | 0 | 61 | 0 |
| Pilgrim | 12 | 4 | 0 | 0 | 61 | 0 |
| Default | 64 | 55 | 60 | 21 | 2 | 1 |
| Initial finalist | 64 | 60 | 60 | 36 | 3 | 2 |
| ParticleGAN finalist | 63 | 58 | 59 | 28 | 4 | 2 |
| Pilot initial | 63 | 56 | 56 | 31 | 8 | 3 |
| Pilot random | 64 | 53 | 62 | 30 | 1 | 2 |
| Pilot ParticleGAN | 64 | 54 | 60 | 26 | 4 | 3 |

Each W and U column counts campaigns out of 64. U is a subset of W.
The last two columns count Torment seeds won by just one side of the
comparison. For example, a high number in both columns means the two
players tend to struggle on different seeds. Small gaps here deserve a
replay on fresh seeds. These are deterministic games on a finite set of
maps with shared starting conditions.

The planner and central builder took a median of eight and nine hits
respectively on Torment. They lost 61 and 151 fires in total. Losing the
last light ended two planner campaigns and 16 central campaigns. A player
who only watches the health bar can miss what went wrong.

Good building also helped a simpler fighter. On Torment, Counter won once
with its basic builder and 28 times with the planner doing the shopping
and placement. That change includes drafting and spending. The comparison
between central and adaptive sites above keeps those decision rules the
same. On Vigil, a cautious Pilgrim won 12 times unaided and 57 with the
planner's build. There's considerable room between merely clearing Vigil
and keeping all four fires lit on Torment.

### How the floor plan changes the opening

| Floor plan | Planner | Central with walls | Center only | Simple combat |
| --- | ---: | ---: | ---: | ---: |
| The Colonnade | 16 / 11 | 15 / 2 | 13 / 0 | 6 / 6 |
| The Crooked Choir | 13 / 1 | 3 / 0 | 0 / 0 | 4 / 1 |
| The Cloister | 16 / 10 | 15 / 1 | 10 / 0 | 10 / 7 |
| The Shattered Nave | 16 / 8 | 14 / 1 | 11 / 0 | 8 / 6 |

Each entry is **Torment wins / Unbroken wins** out of 16. Two layouts
in the same family can still differ in orientation, rubble and approaches.
Open *Play any test seed* in the viewer to start a game on any of the 64 maps.
The [saved formations](run-reports/v22-plans.json) use the first seed
of each family. All 168 example campaigns were replayed from Night 1
and checked against the original outcome.

All three Torment losses for the reference player came on the Crooked
Choir, two to a final theft and one to a Wraith. That floor has offset
doors and long, bent walls. To separate the geometry from the fighting,
[the opening check](../tools/openings.js) moves the first draft pick to
each legal tile center, then tests where its free barricade could catch
the first thief. A site counts once if any legal stake gives it a
crossing. These are opening opportunities, before any wear, knockback,
weapon fire or changes to the walls.

| Floor plan | Openings with a ring site | With a perch | Fewest sites | Median sites |
| --- | ---: | ---: | ---: | ---: |
| The Colonnade | 16/16 | 16/16 | 78 | 116 |
| The Crooked Choir | 3/16 | 16/16 | 29 | 44.5 |
| The Cloister | 16/16 | 10/16 | 45 | 84.5 |
| The Shattered Nave | 14/16 | 15/16 | 61 | 94 |

On the Crooked Choir, try a flank before committing to the ring. On the
Cloister, high ground sometimes leaves no clear line to a stake. The
gold studs in barricade mode show available angles for the towers on
the floor right now. A busy chain can wear through its wall before the
thief arrives. You can also defend the fire yourself.

## Ten nights

Each row follows the validation winner on Torment. It includes everyone
who started that night, including those who died on it.

| Night | In | Out | Seconds | Quiet | Close | Pressure | Hits | Towers | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 · The Wake | 64 | 64 | 18.9 | 3.0 | 47% | 58% | 0.27 | 33% | 6 |
| 2 · Hollow Choir | 64 | 64 | 19.8 | 2.5 | 50% | 64% | 0.41 | 36% | 9 |
| 3 · Pale Riders | 64 | 64 | 22.5 | 2.6 | 46% | 62% | 0.92 | 44% | 10 |
| 4 · The Rot | 64 | 64 | 24.9 | 2.9 | 50% | 64% | 0.83 | 51% | 15 |
| 5 · The Abbot | 64 | 64 | 29.7 | 2.4 | 60% | 73% | 0.48 | 54% | — |
| 6 · Broken Doors | 64 | 64 | 30.0 | 2.5 | 53% | 70% | 0.86 | 51% | 2 |
| 7 · The Procession | 64 | 63 | 30.6 | 2.5 | 58% | 72% | 1.34 | 46% | 11 |
| 8 · Cold Vigil | 63 | 62 | 33.3 | 2.0 | 55% | 73% | 1.25 | 46% | 6 |
| 9 · Last Rites | 62 | 62 | 37.5 | 2.2 | 63% | 77% | 1.34 | 45% | 2 |
| 10 · Mother of Bells | 62 | 61 | 50.1 | 2.2 | 65% | 80% | 1.40 | 42% | — |

* **Seconds** is median combat time. **Quiet** is the median of each
  run’s longest stretch without a recorded threat after enemies appear.
  Drafts and shopping take as long as you want.
* **Close** measures the fraction of samples with a visible enemy within
  124 units of its edge, a hostile bolt within 132 of the knight or a
  blast within 94 of its edge. **Pressure** also counts a visible enemy
  winding up, charging or aiming, an active Grasp, or a funeral wave
  that has yet to pass. The simulator samples these signals at 10 Hz
  after the first spawn, then averages the per-run percentages.
* **Hits** is the mean number of hits taken. **Towers** is the mean share
  of recorded damage credited directly to tower names. Chain damage and
  reactions have their own entries. A Font can help without dealing damage.
* **Lost** counts thefts, including one that ends a run. The two bosses
  have no thief. A warning can be on the other side of the floor. High
  pressure measures activity and gives us places to look for lulls.
  Only people can tell us which parts are fun.

The planner’s median Torment victory took 301 seconds of combat. Measured
pressure rose from 58% on Night 1 to 80% against Vesper, with breaks after
the first charge lesson and the Abbot. The highest median cleanup across
the ten nights was 1.7 seconds. We measure cleanup from the last tick
with reinforcements due, a living boss or more than four enemies.

**Where to watch human play.** The planner reached Night 7 in every run
and lost the most fires on Night 4, when the detonation of a plague
bearer can cut off the return to a corner. The Abbot landed few hits
against this player. A slower reaction reduced Torment wins to 54. Basic
players often died before seeing the late attacks. A first playtest
should check whether people spot the curved route early enough to act,
whether they can read cover on Night 5, and whether the final volley is
clear on a phone. The strong player can still win consistently. The
harder goal is an Unbroken run.

## The simulated players

[The planner](../tools/tactician.js) reads the forecast and compares legal
sites at dawn. It scores traffic along the marked paths, shot clearance,
piercing angles, overlap with towers already on the floor, the route to the
threatened fire and the Font’s reach. It tries chains across lanes and
checks the changed path around a proposed wall. It can trade an upgrade
against another pack or barricade. It can move an existing tower for free.

Every twelve ticks it compares moves in eight directions. It can focus
fire, dash through an attack, interrupt the thief, time a Knell or take
shelter. The game still runs its normal 60 physics steps per second.
It gets exact positions and timers, reacts consistently and never tires.
There is no manual input error, practice effect or player frustration in
these numbers. A clear rate here is **not an estimate of a human clear rate**.

The comparison players use the same engine, packs and legal commands.

* **Fixed** chooses the first site adaptively and leaves that tower there.
  **Central** uses available places near the middle and leaves towers
  there. Both still build walls. **Perches first** gives high ground
  priority when choosing sites.
* **No walls** gives up cover, rerouting and chains, which also frees up
  ash. **Center only** combines central sites and no walls. **Ignore fires**
  adds a combat policy with no special priority for the thief.
* **Slower** decides every 18 ticks with a correspondingly longer movement
  estimate. **Auto** turns off manual aim. **Silent** disables the Knell.
* **Simple combat** keeps the planner in charge at dawn and hands the
  fight to the [Counter player](../tools/bot.js). **Cautious combat**
  does the same with Pilgrim. Their corresponding basic players also
  handle their own drafts and placements. Kiting relies on movement
  without ringing the Knell.

## How ParticleGAN entered the test

We searched over 16 preferences for the planner. These cover drafting,
spending ash, choosing sites, target priority, movement and timing.
[The search](../tools/learn.py) used Torment for **1,104** campaigns,
separate from the 2,688 above.

| Stage | Seeds | Players | Games | Result |
| --- | --- | ---: | ---: | --- |
| Initial | 41103–41110 | 64 | 512 | 416 wins, 150 Unbroken. Keep the best 20 vectors. |
| Screen | 42213–42220 | 48 | 384 | ParticleGAN proposals won 183/192. Fresh random proposals won 166/192. |
| Validate | 43159–43174 | 13 | 208 | Four from each group and one default player. The fresh random finalist won selection. |

The initial and fresh random groups sample each preference uniformly
from −1 to 1. ParticleGAN learned from the best initial vectors and
proposed 24 more. The fresh random group also had 24. Each candidate
played every seed in its stage. Each block included equal numbers of
the four cathedrals. The score averaged across those games was

```
nights cleared + 3 × win + 0.065 × fires saved + 0.45 × Unbroken
    + 0.18 × max(0, 1 − total damage taken / 300)
```

The last term counts damage received over the whole run, even if healed.
We ranked each group by this score. Here are the four group winners
on the 16 validation seeds.

| Source | Player | Wins | Unbroken | Fires saved | Hits |
| --- | --- | ---: | ---: | ---: | ---: |
| Original preferences | default | 15 | 4 | 105 | 178 |
| Initial draw | seed33 | 15 | 6 | 112 | 193 |
| ParticleGAN | particle6 | 15 | 6 | 111 | 246 |
| Fresh random | **uniform23** | **16** | **8** | **116** | **154** |

ParticleGAN proposed more winning runs in this screen. The best single
validation result came from the fresh random draw. One search and eight
shared screening seeds give limited evidence about the method. We kept
that validation winner as the reference even when another strategy beat
it on a test seed. [All finalists and scores](run-reports/v22-players.json)
are available. We also ran the three distinct [pilot finalists](run-reports/v22-pilot.json)
on the final rules to check transfer. The pilot predates the curved thief
paths and armor. Its original scores belong to the older rules.

## Reproduce the results

Use Node.js v24.22.1. For exact file comparisons and the historical
player training below, start in a separate checkout of
[the v22 release](https://github.com/mikkel/grimpack/tree/1a6d066).
From the current checkout, run `node tools/formations.js` to replay
the archived examples under Classic rules, or pass `--classic` to
`tools/playsim.js` and `tools/sim.js`.

```sh
git worktree add --detach ../grimpack-v22 1a6d066
cd ../grimpack-v22
mkdir -p runs
node tools/openings.js
node tools/playsim.js 1 torment trained 69641
npm run balance -- 2 69641 --profiles=trained,core,fixed,stack,field --jobs=2
node tools/audit.js --work=runs/smoke --count=2 --smoke --jobs=2 > runs/smoke.json
node tools/audit.js --work=runs/audit --jobs=4 > runs/balance.json
node tools/formations.js runs/balance.json > runs/plans.json
cmp runs/balance.json docs/run-reports/v22-balance.json
cmp runs/plans.json docs/run-reports/v22-plans.json
```

In the quick simulator, `planner` uses the original preferences and
`trained` uses the validation winner. The smoke test runs just three
profiles. The [full audit](../tools/audit.js) checks each run, saves
completed games as JSON Lines and resumes on the same rules, policies,
seed range and Node version. The outcome hash uses the same job order
regardless of which worker finished first. Each `record` in the published
report follows seed order. U means Unbroken, W means another win and a
digit records nights cleared before defeat. For instance, 3 means the
player died on Night 4. The [replay tool](../tools/formations.js)
regenerates the four example maps from the saved players. Physics and
floating-point differences can change a run on a different runtime.

### Optional offline training

The v22 game itself needs no Python or model. For the search we used Python
3.12.16, PyTorch 2.15.0 on CPU, NumPy 2.5.5 and
[ParticleGAN 0.16.0](https://github.com/HyperGAN/ParticleGAN/tree/0ee34a042146c8cfda9e0200783870b6b33eee83).
The `unified_v17` recipe used 256 particles, batches of 128, 12 latent
dimensions and 1,200 steps on one CPU thread. The generator and critic
each have one hidden layer of width 64. Seeds and initialization are in
the script. With the library checked out at the revision above, run

```sh
python3.12 -m venv runs/learner
runs/learner/bin/python -m pip install 'numpy==2.5.5'
runs/learner/bin/python -m pip install 'torch==2.15.0' --index-url https://download.pytorch.org/whl/cpu
PYTHONPATH=/path/to/ParticleGAN runs/learner/bin/python tools/learn.py runs/search --jobs=4
cmp runs/search/players.json docs/run-reports/v22-players.json
```

If you change combat or player code, run the search again, use
`--players=runs/search/players.json` for the audit and reserve fresh
seeds for a new evaluation. Keep the old results for comparison.
