# The hunt

[Watch the two fights](https://mikkel.github.io/grimpack/hunt/) · [Play Torment](https://mikkel.github.io/grimpack/?mode=torment) · [Try Classic](https://mikkel.github.io/grimpack/?mode=torment&horde=classic)

A hunter leaving the chase wears **copper fangs**. If you turn back,
it may end up on the wrong side of a column. If you keep running, a
second hunter with **gold fangs** can meet you at the fire. Try to draw a charge, wait for
the line to lock and cut behind it. Step into fog or put stone
between yourself and every hunter. Watch the eye disappear in the
spectator.

## Can one decision change the fight?

[Watch one hex](https://mikkel.github.io/grimpack/hunt/#hex) at quarter
speed, or [open the MP4](https://mikkel.github.io/grimpack/hunt/hex.mp4?v=23.0.0).
Both games use the same hunting pack and the same mobile ParticleGAN
knight. The [experiment](../tools/one-hex.js) changes one decision
in the lower game. It runs separately from the public game.

On Night 7 in [the Cloister](https://mikkel.github.io/grimpack/hunt/?seed=464361&night=7)
the knight has 27 HP. The cultist on the left sees it moving across
the aisle. At tick 1,142 the cultist adjusts its aim from 73.8° to 65.4°.
In the lower game it keeps the engine’s original 73.8° for that cast.
The spell still splits in two in both fights. Its warning locks both
angles before the bolts fly at tick 1,170.

In the upper fight, the first bolt hits at tick 1,210 for 14 damage.
An elite’s echo leaves the knight with 1 HP. A wraith finishes it
at tick 1,468. Below, the knight dodges the hex and survives all ten
nights. Even the knight’s path changes in response to the different
warnings. Both controllers were free to react throughout.
[Positions, angles and outcomes](run-reports/v23-hex.json)

Use [Inspect the cast](https://mikkel.github.io/grimpack/hunt/?seed=464361&mode=torment&night=7&tick=1142)
to pause the live game on the upper cast. The amber brackets mark
the cultist. Tap **Test the eye**. It stops at tick 1,190. The knight
has moved 57 pixels from the sighting and is 38 pixels from the guess.
Tap the clock twice more to reach the impact. You can share the address
of a paused turn. The link encodes the seed, rules and time. It sends
no player inputs. In the live spectator the other camera always
shows Classic. The one-hex change exists only in the experiment.

We found this example by testing individual decisions in development
fights where the hunters killed the knight. In one other test on this
seed, stopping the wraith’s flanking move made it kill the knight
15 ticks **earlier**. An order can backfire. The tables below give
the full comparison on independent seeds.

## Results on new seeds

**The hunters land more hits. We could not establish a higher kill
rate.** Against the original ParticleGAN knight, the hunters dealt 8%
more damage per minute than Classic. Against the version with two
movement fixes, called **mobile** here, they dealt 17% more. The mobile
knight beat them in 318 of 320 games. These rates describe simulated
players. A human can dodge differently, and a demanding fight can
still end in a win.

We ran [2,880 campaigns](run-reports/v23-hunt.json) including the original
knight and [960 with the movement fixes](run-reports/v23-mobile.json).
The 3,840 games covered 35,336 nights. None timed out. Every one of the
1,024 Classic runs in the common block matched a separate replay in the
previous release, down to the per-night records.

### Did the pack kill the knight?

Each row covers the same 320 Torment seeds, 80 in each cathedral.
**No predictor** keeps the winning pack's decisions and sidestep memory
but removes the learned movement network. It can still lead a moving
target from recent sightings. **Killed** counts every direct death.
**Active kills** is the subset where the knight was moving in at least
5% of the last night's samples. Losing the last fire ends the game
separately.

| Pack | Knight won | Killed | Active kills | Last fire lost | Hits/min | Damage/min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original · Classic | 300 | 20 | 19 | 0 | 2.85 | 43.05 |
| Original · No predictor | 293 | 23 | 19 | 4 | 3.08 | 46.36 |
| Original · Hunt | 296 | 21 | 18 | 3 | 3.10 | 46.36 |
| Mobile · Classic | 319 | 1 | 1 | 0 | 1.67 | 26.25 |
| Mobile · No predictor | 317 | 3 | 3 | 0 | 1.90 | 29.48 |
| Mobile · Hunt | 318 | 2 | 2 | 0 | 1.95 | 30.71 |

Against the original knight, Hunt alone scored a kill on 16 seeds,
Classic alone on 15 and both on five. With the movement fixes the
counts were two, one and zero. Both comparisons have a two-sided
exact paired p-value of 1.0. The resulting kill rates remain uncertain.
The pack without the learned forecast actually scored more kills
in both sets. The forecast predicts movement better, but the fights
do not establish an advantage for that component alone.

Here are all three direct deaths against Hunt or Classic with the
movement fixes. Each link pauses four seconds before the fatal hit.
Press play or advance with the clock.

* [Vesper in Night 10](https://mikkel.github.io/grimpack/hunt/?seed=201751&night=10&tick=3045).
  The hunters land 20 hits across the campaign. Classic lands seven.
* [An elite’s echo in Night 7](https://mikkel.github.io/grimpack/hunt/?seed=201827&night=7&tick=1402).
  Twelve hits for the hunters, six for Classic.
* [Classic wins in Night 10](https://mikkel.github.io/grimpack/hunt/?seed=201666&night=10&horde=classic&tick=2550).
  Vesper kills the knight. The hunters let it through with 19 hits.

In the last 7½ seconds before the hunters' two wins, the knight
traveled 1,645 and 1,433 pixels, respectively, on a floor 960 pixels
wide. These distances include dashes and knockback. It moved more
than one pixel in 354 and 329 of the last 450 ticks.

### How much did the fight change?

Each entry subtracts the named control from Hunt. Parentheses give
95% intervals from 4,096 paired bootstrap samples. We drew whole
seeds within each cathedral and kept both runs together. Kill changes
are percentage points. Rates divide total hits or damage by total
time in combat. The rare death counts make bootstrap limits for kills
especially imprecise.

| Knight against control | Kill change (pp) | Hits/min change | Damage/min change |
| --- | ---: | ---: | ---: |
| Original · Classic | +0.31 (−3.12 to +3.75) | +0.25 (+0.08 to +0.43) | +3.31 (+0.67 to +5.97) |
| Original · No predictor | −0.62 (−4.06 to +2.81) | +0.02 (−0.15 to +0.19) | 0.00 (−2.64 to +2.61) |
| Mobile · Classic | +0.31 (−0.62 to +1.25) | +0.27 (+0.17 to +0.37) | +4.46 (+2.86 to +6.10) |
| Mobile · No predictor | −0.31 (−1.56 to +0.94) | +0.05 (−0.06 to +0.14) | +1.22 (−0.45 to +2.81) |

### Where did the pressure come from?

Each pair lists **Hunt / Classic**. Kills are counts. Hits are means
among runs that reached the night. Threat measures the share of samples
with nearby enemies, projectiles or blasts, a visible attack winding
up or underway, a Grasp, or an incoming ring. We sampled ten times a
second after the first spawn. It includes threats the knight avoided.

| Night | Original kills | Mobile kills | Original hits | Mobile hits | Mobile under threat |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 0 | 0 / 0 | 0.481 / 0.503 | 0.259 / 0.231 | 51% / 51% |
| 2 | 1 / 0 | 0 / 0 | 0.878 / 0.797 | 0.35 / 0.309 | 58% / 58% |
| 3 | 1 / 0 | 0 / 0 | 1.138 / 1.175 | 0.447 / 0.409 | 55% / 54% |
| 4 | 3 / 3 | 0 / 0 | 1.393 / 1.213 | 0.588 / 0.559 | 57% / 58% |
| 5 | 2 / 3 | 0 / 0 | 1.378 / 1.319 | 0.709 / 0.591 | 70% / 69% |
| 6 | 2 / 1 | 0 / 0 | 1.38 / 1.121 | 0.9 / 0.628 | 70% / 67% |
| 7 | 2 / 1 | 1 / 0 | 1.717 / 1.61 | 1.378 / 1.109 | 70% / 68% |
| 8 | 0 / 1 | 0 / 0 | 1.685 / 1.635 | 0.997 / 0.969 | 69% / 69% |
| 9 | 5 / 5 | 0 / 0 | 2.617 / 2.212 | 1.749 / 1.409 | 78% / 76% |
| 10 | 5 / 6 | 1 / 1 | 2.841 / 2.585 | 2.176 / 1.953 | 79% / 77% |

The mobile knight took more hits on average in each of the ten nights.
The largest gaps came in nights 6, 7 and 9. The eighth night gave it a
breather. Night 10 still landed the most hits in both versions.

| Floor | Original kills | Mobile kills | Original damage/min | Mobile damage/min |
| --- | ---: | ---: | ---: | ---: |
| The Colonnade | 0 / 0 | 0 / 0 | 32.30 / 32.37 | 24.06 / 20.78 |
| The Crooked Choir | 16 / 13 | 0 / 0 | 63.75 / 56.82 | 30.38 / 27.64 |
| The Cloister | 2 / 3 | 2 / 1 | 43.91 / 37.60 | 37.20 / 26.98 |
| The Shattered Nave | 3 / 4 | 0 / 0 | 46.35 / 45.71 | 31.19 / 29.47 |

The Cloister accounted for both kills against the mobile knight. Many
of the original knight’s deaths happened in the Crooked Choir, where
the movement fixes made a large difference. Each group has only 80
seeds. Treat the floor and night breakdowns as descriptions.

### Do other players notice?

The common block used seeds 93021–93084. These 64 seeds already
contribute to the full results above. The extra 256 Torment seeds
201600–201855 only tested the ParticleGAN knight. For the common
block we kept the [v22 controllers](BALANCE.md), including the original
movement code. Each pair lists **Hunt / Classic** out of 64 games in
each difficulty.

| Knight | Vigil wins | Torment wins | Torment deaths | Torment last fire lost |
| --- | ---: | ---: | ---: | ---: |
| Original ParticleGAN | 64 / 64 | 58 / 60 | 4 / 4 | 2 / 0 |
| Best v22 planner | 64 / 64 | 61 / 62 | 2 / 0 | 1 / 2 |
| Planner, counter movement | 63 / 63 | 13 / 23 | 50 / 41 | 1 / 0 |
| Counter | 57 / 61 | 1 / 3 | 55 / 47 | 8 / 14 |
| Pilgrim | 8 / 9 | 0 / 0 | 64 / 64 | 0 / 0 |
| Planner, center towers | 63 / 64 | 39 / 39 | 2 / 2 | 23 / 23 |
| Center towers, no walls | 62 / 62 | 23 / 35 | 2 / 3 | 39 / 26 |
| Planner, pilgrim movement | 59 / 59 | 2 / 3 | 62 / 61 | 0 / 0 |

For example, on Torment the best v22 planner still won 61 of 64
games. Keeping its draft plan and replacing its movement with the
older counter controller brought wins down to 13. With towers near
the center and no barricades, that planner often lost the fires
while keeping the knight alive. Vigil was more forgiving.

## What the dead learned

The opponent was [particle6](run-reports/v22-players.json), the strongest
ParticleGAN proposal in the v22 player search. Its sixteen preferences
stay fixed. It still [drafts, builds, aims, rings and moves](../tools/tactician.js)
in response to the fight. The overall v22 validation winner, uniform23,
is a separate opponent. Read the [original player study](BALANCE.md)
for that distinction.

We kept the v22 controller intact for comparison and fixed two ways
it could get stuck. In the spectator, the knight can make a slight
turn if none of the eight compass directions fits. It can also ease
off the stick to reach a corner if a full step would overshoot it.
Both packs face the same version of the knight in each match.

Two experiments answer different questions.

1. **Where will the knight go?** We recorded its play against the
   classic pack. A small network learned from 79,555 sightings across 64
   campaigns. Its inputs include recent visible positions, open space,
   the distribution of nearby monsters, bolts and marked dangers, and
   the location of a threatened fire. Only the training labels look
   ahead. A label is the knight's actual displacement later that night.
   No window crosses dawn. Another 16 campaigns chose the checkpoint,
   then 16 more measured its accuracy.
2. **What should monsters do with that guess?** We tested packs against
   the same knight in full Torment campaigns. The search changes which
   ranks come first, how many hunters split off, how far they lead,
   where to mark an ambush and when to hold back. Each candidate has
   to fight through the real draft, terrain, economy and combat clock.

### How far off was the prediction?

Mean distance from the knight's true location, in pixels on a 960 × 640
floor. These are 19,109 sightings in the predictor test campaigns. A
series of sightings from the same fight is correlated.

| Estimate | ½ second | 1 second | 1½ seconds |
| --- | ---: | ---: | ---: |
| Stay at the last sighting | 60.6 | 96.3 | 122.2 |
| Continue at recent speed, capped at 225 pixels/s | 72.2 | 143.3 | 215.4 |
| Straight-line lead fitted on the training set | 57.4 | 94.1 | 121.1 |
| Learned movement | **46.3** | **67.7** | **83.8** |

The [tracker](../tracking.js) takes 64 numbers per sighting. Its two
hidden layers have 48 and 32 units. The six outputs are horizontal and
vertical offsets at the three horizons. We rounded the coefficients to
multiples of 1/8,192 before evaluating. On 190 spot checks the JS
predictions agreed with the training implementation to within 0.001
pixels. [Tracker measurements](run-reports/v23-tracker.json)

### Did that work against the hunters themselves?

We also [scored the live predictions](run-reports/v23-eyes.json) on
the common block, with the pack acting on its guesses. The errors
below are mean distances in pixels one second after the sighting.
The final column counts guesses within 32 pixels of the knight.

| Knight | Samples | Stay put | Constant velocity | Fitted velocity | Learned | Within 32 px |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 75296 | 98.6 | 150.1 | 96.8 | 71.3 | 27.8% |
| Mobile | 79339 | 108.0 | 162.7 | 105.6 | 72.4 | 25.6% |

The learned forecast was closer on average than each baseline in all
64 campaigns for each knight. Individual guesses can still miss badly.
A quarter of the mobile knight's sightings were within 32 pixels.
The eye shows the raw one-second projection. Each hunter also considers
range, wind-up, projectile travel and how the knight dodged before.

## What happens in a fight

The pack updates its estimate six times a second. It needs a live hunter
within 440 pixels with a clear line of sight. A thief alone cannot track
the knight. Fog or loss of sight breaks the trail. Torment acts on a
sighting at least ten ticks old. Vigil allows twenty ticks and gives
fewer monsters flanking roles.

One monster keeps up the chase. Others can split around it, block the
approach to a thief, hold a second wind-up or try to avoid the Grasp.
A caster can cover one side of a predicted escape with its second shot.
A creature rising inside the cathedral can choose among legal sites
before the breach is marked. Once the warning appears, its position is
fixed. Rush lines, volleys and the two arms of the Grasp lock before
their impacts.

On Torment a ground hunter can time one stride to meet the knight.
It chooses once among the eight existing start positions of its walk
cycle. A full cycle still has 16 fast frames in 120 for a husk or
31 in 240 for a brute. Cultists can circle between shots, then return
to the usual casting stance. The number of enemies, their health,
contact damage, base speed, delays and the times shown on warnings
all follow the original rules.

A flanker on Torment can also look for a gap. It tests 16 directions
out of the knight's last observed position. A short dead end is a poor
bet. So is a passage that another hunter already covers. An open aisle
near the predicted path scores higher. Once one hunter takes an aisle,
it becomes a less attractive choice for the next. If you see copper
fangs at the mouth of a corridor, try doubling back through the pack.

The pack also remembers which way the knight moved across a recent
attack line. It needs multiple visible examples before this affects
aim. The message **They read your dodge** means the pack just used
that memory to shift an attack. More urgent warnings take priority.
The Grimoire counts those adjustments even if you missed the tell.
That tendency fades at dawn. Starting another run resets it.
The model has no access to player commands, the knight's cooldowns,
the controller's identity or future positions. The existing contact,
attack, collision and damage rules still use the current game state.
The two learned files run locally. Your games do not train a remote
model or upload movement data.

## Watch both versions

**Hunting pack** and **Classic pack** play simultaneously. Selecting a
pack switches the camera. The eye shows the estimate one second after
the sighting, before the pack adjusts for the attack or the time it
took to react. It is visible only to spectators.

The two knights see the same seed and use the same policy. They can
make different decisions as soon as their fights diverge. The games
wait for one another at dawn. Choosing a later night plays out all the
earlier encounters, including lost fires, broken walls and drafts.
Sound works at normal speed. Reduced motion starts the viewer paused.
Spectating leaves your records untouched.

When the hunters have a prediction, tap **Test the eye**. The eye stays at
that one predicted spot while a blue trail traces the knight's actual
path. Both fights stop exactly one second after the original sighting.
Compare the miss distance with the distance from where the knight
started. A small number for the first and a large one for the second
means the pack saw a move coming. The game never feeds those measured
positions back into the prediction.

Tap the clock or press **→** to pause and advance both fights by ten
ticks. That is the time between two pack decisions. With the eye on,
pause to see the short waypoints the flankers and guards are using.
Copper arrows show flanking orders and gold arrows show interceptions
near a thief. A collision can still push a hunter off course.

[Browse all 320 Torment seeds](https://mikkel.github.io/grimpack/hunt/#trials)
for the knight with both movement fixes. The first entries show seeds
where the hunting pack killed a knight that beat Classic. Filter by cathedral or sort by
the difference in hits to find games where Classic did better. **Watch**
opens the first night a knight lost. If both held, it picks the night
when the two packs landed the most hits between them. Ties go to the
earliest night. **Play** starts a fresh campaign on the same seed.

Use **Watch the knight** when your game ends. The viewer carries over
your seed, difficulty, pack and night. It plays its own earlier nights
and may have lost before it reaches yours. Open your Grimoire to
review the pack's attempts to cut you off alongside your own defenses
for each night.

The [split-screen recording](https://mikkel.github.io/grimpack/hunt/duel.mp4?v=23.0.0)
shows a specific example in Chromium. The [smaller WebM](https://mikkel.github.io/grimpack/hunt/small.webm?v=23.0.0)
shows the same frames. Only the upper fight is audible. We chose the
seed because the hunters killed the knight and Classic failed to stop
it. Each tactical caption comes from an order used in the recorded
game. The lower caption changes after the knight falls.
The clip illustrates a possibility. Use the paired games for frequency.
Choose **Two packs** to see this comparison and **One hex** to
see the same pack twice. Both recordings have English sound captions.
Links that open a recording directly start muted.

### Matching the simulator

On development seed 82126 a small difference in direction changed a
Night 10 loss into a win in Chromium. Some JavaScript engines round
sines, cosines, angles and distances differently. A tiny discrepancy
can change the first collision, then a draft and the rest of the game.
The spectator runs those four calculations with [matching arithmetic](../hunt/math.js)
on the same inputs. It uses the same Matter.js bodies, decisions and
clock as the simulator. The player page keeps its native math functions.
The replay carries no stored movements or instructions for the knight.

We [replayed every public pair](run-reports/v23-replays.json) in
Chromium 160.0.8195.19, Firefox 162.0 and WebKit 27.2. All 640 games
in each engine matched the simulator on cathedral, chosen night,
nights cleared, cause of defeat, hits, total damage and elapsed seconds.
These were automated browser checks. Other browser versions and devices
can still produce differences.

The title settings include **Classic monsters** for the original
encounters. Seed links from the [tower trials](https://mikkel.github.io/grimpack/strategy/)
and [recorded trailer](https://mikkel.github.io/grimpack/trailer/)
select Classic automatically.

## How we chose the pack

A pack is a vector of bounded preferences for decisions the enemies
can actually make. Higher scores favor killing the knight. A game in
which the last light goes out earns a smaller bonus. Damage per second
and the fraction of each night's health bar in danger give feedback
on games the knight survives.

The first three searches used the same campaign score. A direct kill is
worth 3. A last-light defeat is worth 0.25. One term adds up to 0.92
for damage per second, reaching its cap at 1.45 HP/s. Elapsed time has
a 60-second floor. The remaining term is 0.75 times the average of
`max(0, 1 − minimum HP / 65)` over the nights reached.

Each of those searches started with 72 packs against 16 seeds. The best 24
became examples for ParticleGAN. Its generator produced 32 new packs
after 1,200 optimization steps. The next 16 seeds tested those packs
alongside 32 fresh random vectors, 16 mixtures of successful parents
and eight returning competitors. The top four of each family faced
new seeds, with the midpoint of every preference as a neutral pack
and Classic as a control. Classic could never win selection.

| Search | Training seeds | Screening seeds | Validation seeds |
| --- | --- | --- | --- |
| Pursuit and stride | 131014–131029 | 141099–141114 | 162017–162048 |
| Intercepting a rescue | 161198–161213 | 172317–172332 | 182454–182517 |
| Against the mobile knight | 351303–351318 | 355688–355703 | 360013–360076 |

In the second and third searches, 24 of the 72 starting packs explored variations
on an escort tactic from development games. We also kept that tactic
unchanged for validation. Each search preserved every gate, arrival
slot, enemy type count, elite identity and warning duration. Within a
rank the order may change.

Earlier trials included a pack that did more damage but killed the
knight just six times in 128 development games. Classic killed it ten
times. Another experiment mixed up seconds and radians in a stride. We
discarded it and added [cycle and timing checks](../test/hunt.test.js).
Moving strong troops to the start or end of a night reduced the damage
they did in a smaller pilot. The released game keeps the original
timetable.

We compared the first two validation winners on a further 128 development
seeds, 311967–312094. We chose the pack with more direct kills, using
damage per second and then hits per second to break ties. We reserved
a separate set of seeds for the final results. [Development comparison](run-reports/v23-playoff.json)

| Pack against the original knight | Direct kills | Last lights | Damage per minute |
| --- | ---: | ---: | ---: |
| Classic | 5 | 2 | 39.63 |
| Pursuit | 8 | 1 | 42.48 |
| Intercepting a rescue | 8 | 1 | 43.50 |

The last pack advanced on damage rate. Its midpoint settings had
won its validation round, ahead of the generator's proposals. These
numbers include deaths when the knight barely moved.

### A corner that fooled the test

On seed 311979 the knight spent the entire third night trapped in a
one-tile passage. The body stopped against a corner a fraction of a
pixel closer to the wall than the planner expected. A straight step
failed its clearance check and a diagonal step hit the opposite wall.
An elite's echo killed the knight after 12.75 seconds. We threw out
that recording and added [movement tests](../test/hunt.test.js).

On that same set of 128 development seeds, the first pursuit pack
killed the original knight eight times and Classic killed it five
times. Allowing a slight turn reduced those counts to three and one.
On seed 311972 we found a second problem. The knight could miss a
turn because the waypoint was closer than half a step. With both
fixes it won every game against these two packs. Its decision clock,
equipment rules, health and learned preferences stayed the same.

That prompted a [third search](run-reports/v23-recovery.json) against the mobile knight. The winner
of the first comparison entered validation alongside the new packs.
The top four new scores, that returning winner and Classic then faced
128 more seeds, 390922–391049. Direct kills came first, followed by
damage and hits per second. Three challengers managed one kill each,
as did Classic. The winner, `seed65`, came from the initial population.
It dealt 29.64 damage per minute and landed 1,209 hits. Classic dealt
27.00 and landed 1,064. The best ParticleGAN proposal in that round,
`particle5`, dealt 28.24 and landed 1,137. These small death counts
leave considerable uncertainty. The winning settings entered the
last search unchanged.

### Closing an open route

We tested a pack that can look for an uncovered exit, time its fast
steps for an interception, send a wraith straight for a moving target
and place a breach near a gap. In a pilot on seeds 401042–401065, the
combination did 29.16 damage per minute against the mobile knight. The
first pursuit pack did 23.29 and Classic did 21. None killed the knight.

We then tried those three packs on another 64 seeds, 421975–422038.
The mobile knight survived all of them. The same damage rates came
to 24.99, 24.01 and 21.52. The original knight died seven, four and
three times respectively. A small pilot can exaggerate an advantage.
These are development results. We also added a check that prevents
the new stride calculation from extending an ongoing fast step.

We tried a variation where a second hunter would wait beyond the
front line to meet a dash through the crowd. It came with more
aggressive pursuit at close range. On 32 development seeds starting
at 612055, the combined tactic increased damage per minute from 24.36
to 28.21. On a further 128 starting at 647249, the combined tactic
did 30.48 and the original did 30.87. It killed the mobile knight four
times against two, too few to say which was better. The apparent
damage gain disappeared and we left that variation out.

### A pack that has to fight both knights

The last [search](run-reports/v23-search.json) gave every candidate
both versions of particle6 on the same seeds. It explored 49 preferences.
The mobile knight counted twice. A death earned the knockout bonus
only if the knight was moving on at least 5% of samples on its last
night. We sample ten times a second after the first spawn and count
movement above 60 pixels per second. The fraction is rounded to a whole
percent. We still count **all** deaths in the final evaluation.
Each report also lists the final night's movement percentage for every
Torment seed in the same order as the results. A low value can reflect
standing still by choice. A high one cannot guarantee that the knight
was free at the instant of a hit.

| Stage | Seeds | Packs | Campaigns |
| --- | --- | ---: | ---: |
| Training | 545048–545055 | 72 | 1,152 |
| Screening | 552015–552022 | 88 | 1,408 |
| Validation | 556010–556041 | 20 | 1,280 |
| Final selection | 464255–464382 | 7 | 1,792 |

Twenty-four initial packs varied the pilot tactic. The other 48 started
at random. The best 24 trained the same ParticleGAN proposal generator.
The screening round used the same four families as before. Validation
kept four per family, the neutral midpoint, Classic, the pilot tactic
and the winner against the mobile knight. The four highest scoring
challengers joined the last three reference packs in final selection.
Classic always remained a control.

The deciding score counted qualifying deaths, with two points against
the mobile knight and one against the original. Ties favored more
qualifying deaths against the mobile knight, then damage per second,
then hits per second. The final evaluation uses fresh seeds and reports
the two knights separately.

**ParticleGAN proposed the winning pack**, `particle15`. It is a different
model from the knight called `particle6`. The last search ran 5,632
campaigns. These counts are from the final 1,792 of them. Each pack
played 128 games against each knight. Only the qualifying kills count
in this table.

| Pack | Original kills | Mobile kills | Points |
| --- | ---: | ---: | ---: |
| **particle15** | **12** | **3** | **18** |
| Previous winner | 10 | 3 | 16 |
| seed7 | 14 | 1 | 16 |
| cross9 | 13 | 1 | 15 |
| Pilot tactic | 14 | 0 | 14 |
| cross4 | 13 | 0 | 13 |
| Classic | 11 | 1 | 13 |

We locked the [49 settings](../hunt-policy.js) before the independent
games. The winner favors blocking open aisles and trusting the movement
forecast. When it sees the knight rushing to save a fire it can send a
guard. Its escort setting is too low to dispatch one before the thief arrives.

## Reproduce the study

The browser runs plain JavaScript. It loads the trained
[movement coefficients](../hunt-tracker.js) and
[pack preferences](../hunt-policy.js) from the same site. The frozen
[knight](../hunt/knight.js) and its controller load in the spectator.
They do not play for you in a normal run.

Use Node.js 24.22.1 on Linux for comparisons with the published reports.
On the release revision, from the project root, run

```sh
mkdir -p runs
node tools/hunt-study.js --quick --jobs=2 --work=runs/hunt-smoke > runs/smoke.json
node tools/hunt-study.js --jobs=4 --work=runs/hunt-final > runs/hunt.json
node tools/hunt-study.js --recovered --jobs=4 --work=runs/hunt-final > runs/mobile.json
node tools/check-tracker.js > runs/sight.json
cmp runs/hunt.json docs/run-reports/v23-hunt.json
cmp runs/mobile.json docs/run-reports/v23-mobile.json
cmp runs/sight.json docs/run-reports/v23-eyes.json
VERIFY_RELEASE=1 npm test
```

The first study runs 2,880 campaigns. The second plays another 960
with the movement fixes. Completed rows are saved by
simulation fingerprint, Node version and job list. Repeating the
command resumes an interrupted run. The final report sorts games back
into job order before hashing them. `--quick` uses its own 8 seeds and
72 games to check the machinery. The [search report](run-reports/v23-search.json)
names the deployed pack, records its actual weights and includes the
results for every finalist in its search. The tracker check replays
the first 64 hunting pack campaigns with each controller. It saves each
guess at the instant the pack acts on it, before the target time arrives.
It counts misses even if the knight turns into fog. When a fight ends
before a guess comes due, that guess has no target to score. Each check
reports both the mean across all sightings and the mean across games,
giving a short campaign the same weight as a long one in the latter.

### Train the tracker and repeat the last search

The optional training tools use Python 3.12.16, NumPy 2.5.5, CPU
PyTorch 2.15.0 and [ParticleGAN 0.16.0](https://github.com/HyperGAN/ParticleGAN/tree/0ee34a042146c8cfda9e0200783870b6b33eee83).
Use the checkout of ParticleGAN at that revision. The
[original player training](BALANCE.md#optional-offline-training)
describes the recipe used by the shared proposal generator.

```sh
python3.12 -m venv runs/learner
runs/learner/bin/python -m pip install 'numpy==2.5.5'
runs/learner/bin/python -m pip install 'torch==2.15.0' --index-url https://download.pytorch.org/whl/cpu
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 PYTHONHASHSEED=0
export PYTHONPATH=/path/to/ParticleGAN
runs/learner/bin/python tools/train-tracker.py runs/tracker --jobs=4
cmp runs/tracker/hunt-tracker.js hunt-tracker.js
cmp runs/tracker/tracker.json docs/run-reports/v23-tracker.json
runs/learner/bin/python tools/train-hunt.py runs/pack --jobs=4
cmp runs/pack/hunt-policy.js hunt-policy.js
cmp runs/pack/hunt.json docs/run-reports/v23-search.json
```

The second step reads the tracker in the project root. It uses the
pilot vector in the script and the saved winner from
`docs/run-reports/v23-recovery.json` as fixed competitors. The older
development searches are summarized in their receipts. If you train
a different tracker, replace it in the project root before training the pack.
For a new experiment choose fresh evaluation seeds.

### Check or record a fight

With the [local server](../README.md#local-play-and-development)
running and Playwright installed, the browser test checks both
campaigns in a single viewer against two separate runs. The recorder
uses Chromium and FFmpeg with H.264, AAC, VP9 and Opus.

```sh
FULL=1 npm run test:hunt
node tools/check-replays.js --all --jobs=2 > runs/replays.json
cmp runs/replays.json docs/run-reports/v23-replays.json
node tools/record-hunt.js --survey
node tools/record-hunt.js --survey --seed=201751
node tools/record-hunt.js --survey --seed=201827
node tools/record-hunt.js --out=runs/duel
node tools/record-hunt.js --hex --out=runs/duel
node tools/one-hex.js > runs/hex.json
cmp runs/hex.json docs/run-reports/v23-hex.json
```

The replay check plays out both campaigns on every seed in the viewer.
It verifies the cathedral, the selected night, nights cleared, hits,
cause of defeat, damage and elapsed seconds against the study. For a
smaller sample use `--offset=0 --count=4`. Use `--all` for the three
engines, or omit it and choose one with `BROWSER=firefox`,
`BROWSER=webkit` or `BROWSER=chromium`. The receipt includes browser
versions, so a change of build can change that field even if every
record matches. Set `GAME_URL` to the base
address of a hosted copy to test that version.

The recorder first plays both games to the end. It then plays them
again for the capture, verifies the fatal hit against the first run
and exports the normal arenas at 30 fps over the 60 Hz simulation.
[Capture details and audio cues](run-reports/v23-duel.json) give the
seed, tick, outcome and browser used in the published recording.

The second recording reuses the first one’s audio from the upper game.
It compares two hunting packs through the decision described above.
The ring follows the caster and then its first bolt. The extra dashed
line follows the locked angle. The close-up plays 15 simulation ticks
per second for 10 seconds, then returns to normal speed. Each controller
finishes its own campaign before the recorder accepts the result.
