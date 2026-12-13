# The Bell Road

[Play](https://mikkel.github.io/grimpack/) · [Inspect a prediction](https://mikkel.github.io/grimpack/road/?seed=100&mode=vigil&night=2&tick=405&net=pursuit) · [Read the controls](../README.md#controls) · [See the balance results](ROAD_BALANCE.md)

The first thing to learn is the gold line. Follow it to the fire.
The second is what it costs to guard that line. At the next fork, find
a position that catches the thief. Now switch to the crowd. If those
two marks disagree, look at the other road before committing.

## One tower, two perches

[Try the opening lesson](https://mikkel.github.io/grimpack/?guide=posts)
before reading the result. This is a real first pack on Vigil, seed 31.
The knight places a Bone Spire on a perch with no barricade. The
[lesson](../road/lessons.js) plays the usual engine with no player input.
Only the tower’s position changes. Pressing **Skip to result** or turning
on reduced motion skips the pictures. The simulation still runs.

| Perch | Red lanes in reach | Thief in reach | Knight stands still | Mobile pilot takes over |
| --- | ---: | --- | --- | --- |
| A, east of the circle | 2 | No | Survives with three fires | Survives with four fires |
| B, under the north gate | 1 | Yes | Falls after saving the fire | Survives with four fires |

**Fight from A** or **Fight from B** restores the exact prepared defense
before the first attack. Both outcomes are open again. A simple example
of the value of leaving the circle is to take A and cover the gold path
yourself. [The regression test](../test/lessons.test.js) also plays each
post with the slower touch controller and automatic aim.

The four other lessons follow the Double into actual fights on seed 100.
The engine measures each escape, toll, broken cord and counter and can
fail the attempt. [The browser test](../tools/check-lessons.js) includes
a failed attempt and retry, checks the save and returns to a different
knight’s unfinished journey.

## Two nights to the bridge

[Choose a toll](https://mikkel.github.io/grimpack/?guide=bell) starts
before the fourth draft. On Vigil the Double took no damage in Ash
Chapel either way. With the blessing, two brutes joined the Abbot and
the knight took 50 damage at the bridge. Calling them early brought
that down to 18. Changing the blessing can change a build as well.
Those numbers describe the entire choice and the Double’s response.
[On Torment](https://mikkel.github.io/grimpack/?guide=bell&mode=torment)
the guide has a different starting position. Try Widow’s Ford.

The [scorecard](../road/trial.js) counts only the nights you control.
It ranks a clear above any defeat, then later defeats above earlier
ones. Ties go to fewer thefts and then less damage before healing.
Vigil rekindling a fire after the Abbot cannot erase a theft.
**Elites** counts only the enemies sent by the first decision. The boss
can already have a guard, and later choices can add to it.

**Compare Double** plays an independent run from that dawn with your
first road and bell. After the first fork it picks for itself. The
[browser test](../tools/check-trial.js) makes the same choices with the
same controller, checks that both return the same result, and verifies
that your save and records survive. To recreate the two cached dawns
run `node tools/road/bridge.js`. With `--check` it compares them instead.

At any fork in the spectator, open **Roads and bells** and choose
**Play this fork**. Or finish your own run and open **Roads untaken**.
Leave practice to return to the same set of results. A public link
like [Night 2](https://mikkel.github.io/grimpack/?seed=100&mode=vigil&cross=2)
only needs a seed, difficulty and starting night. Use `way` and
`posts` if the Double needs to reach it by a particular path.
Private forks stay in the game.

## Three chances to beat the Double

Play **How to play → Beat the Double**. Each Torment challenge begins
before a draft. You get four choices. Survive through Vesper on a path
the Double lost to earn a mark in the field guide for this visit.
No setup, award or result replaces your own run.

The examples come from [the fork study](run-reports/v24-forks.json).
Across 144 campaigns, three controllers reached 986 forks. Replaying
each fork four ways changed survival through the next boss at 205 of
them. At 39 only one path worked. At 22 the knight needed the blessing
on one road and the early bell on the other. At 33 the pilot failed
every way. These counts describe choices at the start of the replay.
The knight can change its mind at the following fork.

[Two Fates](https://mikkel.github.io/grimpack/compare/) starts two copies
of the Double at a public dawn. A reads the field. B changes its tower
priority for the **first night only**. The knight controls each fight
independently. Barricades, chains, raid orders, where the knight stands
and every subsequent draft can change. Choose the floor and bell yourself
with **Play the fork**.

Tap a tower to compare its range and the portion of the opening thief or
boss path within reach. Each card shows the damage credited by the engine
to that tower type this night, A then B. Burns count when the engine
credits them to the tower. Separate chain, knight and terrain damage
stay out. The score above the floor counts damage the knight has taken
over the *whole* trial, before healing.

<details>
<summary>Three orders that get the other knight home</summary>

| Fight | First choice | Order for B | Opening damage taken, A / B | Health after Vesper, B |
| --- | --- | --- | ---: | ---: |
| [The split bell](https://mikkel.github.io/grimpack/compare/?case=split) | N8 · The Iron Vein · ring | Guard the fire | 77 / 11 | 91 |
| [The narrow road](https://mikkel.github.io/grimpack/compare/?case=narrow) | N9 · Last Sepulchre · ring | Hold position | 117 / 57 | 63 |
| [Four graves](https://mikkel.github.io/grimpack/compare/?case=graves) | N9 · Last Sepulchre · blessing | Hunt the crowd | 46 / 60 | 10 |

In Four graves, A protects all four fires, suffers less damage on Night 9
and dies in the belfry. B loses a fire and survives. At five seconds the
Gallows Tree alone has already dealt 312 damage for A and 208 for B.
Judging that first post by its own damage would have led you astray.

</details>

Run `node tools/road/duels.js --check` to reproduce the public dawns,
twelve baseline fights and three rescues. [The replay test](../test/match.test.js)
checks the outcomes through Vesper. [The browser test](../tools/check-pair.js)
hands both knights to Practice and checks the live state against each
point of departure.

## Race the Double

[The comeback](https://mikkel.github.io/grimpack/?race=1&mode=vigil&seed=6910011)
starts on the same seed where the simulated Reader trailed 1–3 after
five nights. [Try the longer climb](https://mikkel.github.io/grimpack/?race=1&mode=torment&seed=6910036)
on Torment. Here the Double falls on Night 7. Your knight still has to
silence Vesper. Turn on **Race the Double** in Settings to race on any
seed, including a journey already in progress.

On the map, a silver thread traces the road it took. Tap the score
to choose a past night. The two panels compare places, blessings or
early bells, fires stolen, damage taken and fight time. **Watch the
Double** takes you to that night on its own route. Even with the race
off, you can ask for the comparison at the end.

- The [second engine](../road/run-race.js) receives only the seed,
  difficulty and number of completed nights. It fights up to that point
  locally, in a worker when available. Reloading reconstructs its run.
- [Score](../road/race.js) each night in order. A survivor beats a fallen
  knight. If both survive, first compare thefts, then damage before
  healing, then duration to the nearest tenth of a second. Preparation,
  pauses and time on the map never count. A tie earns neither a point.
- Stop scoring on the first death. You win if you beat Vesper after the
  Double fell or if you both survive and you have more points. Level
  scores with two survivors give a draw.
- The race reads the same fight summaries the journey already saves.
  The silver trail has no effect on cards, attack decisions or endings.
  [The browser test](../tools/check-race.js) compares ten nights across
  a reload and checks a defeat with the race off. Use `FINALS=1` for
  both examples above or `NO_WORKER=1` to check the local fallback.

## Decisions you can undo

| Moment | Still open | Already committed |
| --- | --- | --- |
| Looking ahead | Mark a place to trace the paths that lead there. | The seed fixes the road graph. A wounded knight can be offered a rest. |
| Comparing a fork | Inspect each floor, arrange your towers, try the early bell. | The two layouts, attackers and thief paths are visible. |
| Taking a road | Open packs, place towers, buy levels or stakes. | Your blessing or early fight, the company left for the boss and the gates. |
| Seeing a red cord | Cross the line, reach the tower or save the fire instead. | The caster has picked a tower. |
| Hearing the pack | Reverse, kite them away or break through. | The hunters have called a flank, a rush or a feint. Sight can still break. |
| After the run | Retry a moment, or visit alternate roads from the same dawn. | The campaign result and its record. |

The seven forks give 128 itineraries. Choosing when to ring the early bell
makes 16,384 sequences of journey decisions before considering any purchases.
Those counts describe choices in a complete run. They say nothing about
how many are wise. A tower draft, a dark fire and a different choice of
ground all change the value of leaving the same elite for the boss.

**Practice** keeps the inputs for each night played this visit in memory.
At a fork, in a build or after the run, open the Grimoire and choose a
night under **Defenses**. Reloading restores the campaign and the defense
summaries. Only newly recorded nights will be playable. Move one tower on
the original dawn and repeat exactly those commands, including every
attempt to raise a stake. The new tower may block one. Practice counts
those misses. The same aim or movement can produce a different result as
the enemies react. Comparison stops at the first new ending or at the
end of the old recording. If the knight is still standing, take control
to find out how the rest of the night will go. Only practice changes.

**Find a rescue** [looks for a single legal move](../road/rescue.js).
The Double considers formation value from ParticleGAN, the night’s
crowd forecast, reach along the thief’s route and proximity to the last
six seconds of your actual path. It tests at most three distinct posts
against the input recording. After a defeat, it stops at the first post
that keeps you alive through that moment or clears the night sooner.
After a stolen fire on a clear, it requires another clear by that time
with fewer thefts. The search can miss better positions. A surviving
knight may still have a long fight ahead.

[Try the rescue at Last Sepulchre](https://mikkel.github.io/grimpack/?seed=7825021&mode=torment&posts=000000003&take=9&tick=1048).
Pause, end Practice and choose **Find a rescue**. The original Double
is dead at tick 1,408. One move leaves the knight alive with 7 health.
Take over there. In [the Bell Kiln](https://mikkel.github.io/grimpack/?seed=7825017&mode=torment&posts=01&take=2&tick=900),
the Double clears with a fire stolen. **Save another fire** tests three
placements without finding a better clear.

### Can the Double escape?

In **Practice**, keep the original posts and ask **Can the Double
escape?** On a night you won with a theft, choose **Can the Double
save the fire?** The [search](../road/escape.js) looks back 0.8, 2,
4 and 8 seconds from the fatal tick or the theft. It rounds down to the
last decision tick at or before each instant, once per distinct start.

The game repeats your moves and stake orders up to the handoff. The
Double takes over the actual fight there. It has to read the situation
fresh, without your later controls or stake placements. It must clear
the night. If you already survived, it must finish with fewer thefts.
Nothing in your original journey changes.

The first success gives a first move and up to two seconds of blue
footsteps. **Watch escape** to see the rest or play from there to try
it yourself. A failed search leaves all the controls available. There
could be a solution outside those four attempts.

Try [Seven heartbeats](https://mikkel.github.io/grimpack/?escape=bridge)
on the Abbot’s Bridge. The original knight falls in 0.85 seconds.
In [The drowning fire](https://mikkel.github.io/grimpack/?escape=parish),
the Double had to act eight seconds before the theft. Starting with
four seconds left was too late. Each link loads a [starting position](../road/last.js)
for one night, plays it locally to recreate the original recording and
hands you the knight. [Check the controls](../tools/check-last.js) or
[see how often an escape worked](ROAD_BALANCE.md#last-steps).

### The company roll

Tap the next boss for the company roll and a tally of your
[seven decisions](../road/bells.js). A round blue seal marks an early
bell. A gold diamond marks a blessing. The outlined seal is the current
offer. A victory with seven bells unlocks **The Silent Road**, seven
blessings **The Full Choir**, and any mixture **The Last Hand**.
A victory with all fires intact can earn Unbroken on any path.

If you want a particular ending, ask for advice in the comparison.
You can restrict the Double to the chosen timing. It makes the usual
four forecasts, then compares the two that meet your condition.
The Double’s through-boss estimates assume the usual range of future
decisions. A restriction today makes no promise about your next move.

**The Book of the Living** remembers your highest clear at each of the
[21 places](../road/book.js), shared across both difficulties. Each
numbered page holds a line from the Abbot that appears once you’ve
cleared all the places on that night. The [final page](../road/folio.js)
is a coda you can read with any ending. No upgrade or stat crosses
from the book to the game.

Open the book on the map and choose a night. The two numbers next
to a missing place, if different, tell you how many new places you
could clear by Night 10 via each side of the next fork. The book tries
all walks that pass through the place. Each count starts **after**
your current stop, includes the chosen place, and takes the best
single walk for that side. It assumes you survive. It ignores
blessings and bells. Mark a place to trace all paths to it, including
the ones with fewer discoveries.

There are four places on Night 8 and you can visit one per journey.
[Four complete walks](../test/folio.test.js) cover the whole map.
A visit only counts after clearing the fight on a real journey.
The book still works for the current visit if the browser blocks
storage. Run `npm run test:folio` to check the book and the effect
of a mark across a reload.

**Your shade** marks your last defeat on the next journey. It stores
one [opening formation](../road/shade.js) per difficulty, including
the cards, levels, walls, attack and condition of the knight before
the fight. The pale trail is a short list of positions over the final
six seconds. The keys and pointer commands used by Practice are kept
in memory only and disappear when you leave that run.

Use **Mark the route** to plan a return. If the fork says you will leave
the shade behind, choose the other road to stay on course. The shade
follows the name of the place across seeds. Defeating the night on this
journey releases it. Practice restores the *old* plan under separate
controls. You or the Double can fight it without changing a choice,
a record or the current save. A later defeat replaces the shade.

**Pack sight** remembers the exact forecasts used in combat. If the pack
sees you at tick 100, it gets the reading at 110 on Torment or 120 on
Vigil. Both point at 160. The white diamond marks the actual position at
160 and the miss distance is measured in 40-pixel floor tiles. The red
eye stays inside the border even if the forecast points off the floor.
An interrupted sightline can leave a gap. No accuracy is reported after
the recording ends. Press the arrows to step between orders. On a quiet
night the arrows visit a reading from each available second instead.

**Roads untaken** in the game remembers the
player’s actual dawns. **The Other Road** at [`/road/`](../road/) is an
independent knight who starts from the seed. It can follow your turns,
buy other cards, place its own towers and die earlier. Share a moment with
the link button. The URL can encode a road with `way` and tower priorities
with `posts`. It never includes your local save.

Send a comparison with **Copy comparison** or add `compare=roads` or
`compare=towers` to the link. The viewer reruns the same fork on the
other device. It holds on to the Double’s two forecasts before drawing
a card or applying a forced move. **Fewer wounds** is its pick for
taking the least damage this night. **Safer climb** is its pick for
reaching and beating the next boss in good shape, with the fires lit.
A different move can win. The right column counts damage through that
boss, including tonight. **Hold position** keeps each tower at its
arrival post, after fitting it to the new floor. Only **Read the field**
can adjust the defense again after laying the stakes.

### Play a moment from the spectator

Pause [the Double](../road/) and press **T**. The link contains public
directions and timing. The game plays forward from the seed to reach the
chosen dawn, then records the Double’s controls for one night. You take
over from the displayed moment with exactly those towers, wounds and
enemies. At the end of a fight you get the last four seconds to try
again. Practice waits for input even on the first tick. A link that
asks for a night beyond the knight’s defeat stops at that defeat.

Stepping straight from the spectator or film can skip the earlier
nights. The tab passes a [single public dawn](../road/passage.js)
to the game. It expires after two minutes and the game checks the
version, link, mode, night and seed. It still has to play the fight.

A shared link or a refresh [rebuilds that dawn](../road/witness.js)
in a worker. Without one, the browser works in short intervals and
keeps the cancel button active.
The [last part](../road/encounter.js) uses the same recording and
position checks as Practice. This mode never opens or writes a campaign
slot to start a fight. A public link always uses the installed game.
A later release can change the outcome.

## How the floor gets made

1. [Place a site](../road/pilgrimage.js) on a hand-authored graph. Each
   site has a terrain, a family of layouts, a military company or boss
   and two or fewer exits. A crossing can offer a better blessing at the
   cost of closing the way to a later one.
2. Draw eight sets of map controls with the [ParticleGAN generator](../tools/road/masonry.py).
   Each draw uses a row of the trained V17 prior. The generator turns 16
   coordinates into 40 continuous controls. The [builder](../road/masonry.js)
   interprets these as bends, shifts, walls and openings under constraints.
   Perches, gates, walkability, cover and approaches must work in the
   actual collision map. A high neural score cannot make a wall passable.
3. [Survey](../road/survey.js) the resulting playspace. Ask how much
   coverage a knight gains by moving towers, whether a stationary defense
   can dominate every approach and how long the trip to a distant fire is.
   The [director](../road/chapter.js) estimates pressure on this knight and
   favors some change in attack, entrance and ring position from last night.
   The [tower forecast](../road/council.js) gives credit for distinct uses of
   the available ground.
4. For each shortlisted battlefield the [raiders](../road/stratagem.js)
   consider possible replies to the thief. Recompute the surveyed attack
   features if the order changes. On each of three floors, [rehearse](../road/prospect.js)
   the towers you own in their old positions, against the crowd and
   guarding the thief’s path. Before the first deal, try a common Bone
   Spire on all three. The crowd and guard plans share the same post
   evaluations up to the first tower they would place differently.
   After that, every later tower needs a fresh look at its neighbors.
   The [grounds model](../road/grounds.js) compares
   those rehearsals and the announced attacks. It learned from real
   fights with four deployments per floor. For each fork, try pairs of
   closely matched floors. Reward a difference in how they play, and a
   reason to choose a different route for the immediate fight and for
   the next boss.
5. Lock both offers. Ringing early adds the other company while it is
   mortal. No reroll of walls or thief. Moving a tower, reading a forecast
   or asking the Double cannot change the offered routes.

### Inspect the floors the mason passed over

Open [Unbuilt floors](https://mikkel.github.io/grimpack/road/?seed=100&mode=vigil&night=2&tick=405&plans=built)
or press **F** while watching. The plan numbers give the order of the
eight draws. The thumbnails are sorted by the first survey. A row number
identifies the V17 particle, starting at one. The same particle can occur
twice. The site, draw and construction seed also affect what gets built.

Select a stage to inspect its leader. The first cut leaves three floors.
On a company night each of the three gets its own attack. The five rough
drawings show provisional lanes. Selecting a finalist lets you [try four
defenses](../road/plans.js). The game reconstructs the dawn in isolation,
forces the indicated finalist, travels and offers the pack in that order.
A bell you rang early stays rung. Changing floors can change the Double’s
picks. Within a floor the only intervention is which priority guides
placement. A defense can change the rest of the fight.

Each trial ends with this night. The damage is total damage received,
including any the knight later healed. Compare the opening posts and
red approach lines by selecting a finished row. The simulation draws
its routes with the starting barricades in place. None of these trials
are available to the selector. Close the drawings to resume the original
fight. A shared link can point to a specific draw with `plans=1` through
`plans=8`. No player can reroll a floor in the game.

### Why a difficult map might still be a bad one

At each [sampled dawn](../tools/road/plots.js), try all three floors.
On each, play the whole night four times. Adapt to the situation, carry
yesterday’s posts, aim for the horde or concentrate on the thief. Compare
harm using the same cards, knight and attack schedule within a floor.
A knight who died before the thief arrived never counts as a successful
defense.

A good choice of ground should reward reading the lanes. We measure the
gap between the best and worst deployments, the cost of settling for an
average reply and how often placement can change survival or a theft.
We charge for harm that even the best of the four takes, especially on
Night 1. A map that costs everyone a fire earns a further penalty.

[Train on differences](../tools/road/fit_grounds.py) within each set of
three, including an explicit output for this tradeoff. At runtime a
proposal more than 0.48 behind the best structural score is ineligible.
The rest pay 0.085 per point of structural score given up. A floor
cannot win just by being hard, or by making every post equally good.

### Is it worth moving yesterday’s towers?

The [second study](../tools/road/redeployment.js) asks a narrower
question on a fresh block of 1,600 seeds. Is the difference between
leaving yesterday’s line in place and making a good move larger on the
floors we select? The first night is excluded. An empty hand has no
formation to move.

Both rules use exactly the same nineteen ParticleGAN outputs. The first
uses predicted utility alone. The challenger adds 0.24 times the cost
of staying and 0.12 times the chance that moving changes whether the
knight *and* fire survive. It subtracts 0.20 times the harm suffered by
the best of the four replies. All are predictions relative to the other
two floors on the same shortlist. The structural penalty and cutoff stay
fixed.

A pilot plays the original campaign to choose a site, bell and inventory.
We replay the shortlist before matching it against the other road. The
primary comparison is the measured harm from standing still minus the
lowest harm among the three alternatives. Also check survival, theft,
whether any answer saves both and harm in the safest defense. Those
checks distinguish an opportunity to improve from a map that simply
hurts more.

If both rules keep the structural leader, every paired difference is
exactly zero. Keep those decisions in the denominator. Otherwise test
all three proposals with all four defenses. The [analysis](../tools/road/redeployment-report.js)
resamples whole campaigns.

The [fresh trial](run-reports/v24-redeployment.json) reached 2,690 such
decisions. The two learned rules disagreed 255 times. Using the extra
weight on redeployment increased the cost of standing still by 0.00455
on a zero to one harm scale (95% interval 0.00207 to 0.00701). The effect
was positive in both modes. Average fire losses were unchanged. The
chance of a trade where it cost at least ten health to save a fire
between two surviving replies went down by 0.52 percentage points.

**The Bell Road uses the new weighting.** Against taking the structural
leader, changing the formation could change whether the knight and
fire both survived on an extra 2.16 percent of boards. The rate of
theft across the four replies also rose by 0.59 points. We saw no
clear increase in the harm that the safest reply took. Players have
a reason to move. A defensive line that worked yesterday can cost
a fire today.

These comparisons isolate floor selection *before* matching two roads.
The [original study](run-reports/v24-grounds.json) retains the utility-only
rule. To reproduce the new test, run the following at its recorded source
revision `0a5ea86`.

```sh
work=$(mktemp -d)
node tools/road/redeployment.js --start=7626300 --count=1600 --jobs=5 \
  --output="$work/positions.jsonl" --resume
node tools/road/redeployment-report.js "$work/positions.jsonl" \
  --source="$(git rev-parse HEAD)" --out="$work/positions.json"
```

### If only one tower moved

The [deployment study](../tools/road/posts.js) follows the Ashen Double
on the roads it actually chose. It includes the last dawn of every
defeated knight. At each dawn try the four settings in the spectator.
Only the rule for tower positions changes. This can affect which
barricades the knight buys or where they stand. Check the cards, tower
types, levels and stakes across the four builds before comparing results.
A clean clear here means surviving without a fire stolen. **Flawless**
in the game also requires avoiding every hit.

For the narrower question, freeze the final build, including the stakes.
Find the highest-level tower showing both a skull and a flame. Break ties
by arrival order. Try those two exact posts. Nothing else moves before
combat. The knight and its attackers can react freely. The comparison
includes the cases where one or both lose. Compare damage taken, seconds,
health at dawn and ash earned only where both survive. A price of ten
health measures damage taken, before credit for healing. A price of
twelve ash is the cost of a barricade.

A third question concerns a knight who *doesn't* adapt. After a death or
a theft on a clear, test the same [rescue search](../road/rescue.js)
as Practice. Here the movement, dash, aim, bell and stake commands
are held fixed. Report a living knight at the last tick separately from
a completed night. The four orders can lead to identical fights. Counts
of successful searches across all orders give every setting equal
weight, including ties. The separate original count uses just the
defense the Double took on the road. The [report](../tools/road/posts-report.js)
resamples whole campaigns in all three comparisons.

## The players move in order

The thief has to announce an attack. A hidden simultaneous move would
make the worst defense look too attractive. In a matrix of harms, take
the minimum of each row. That is how badly that attack hurts the best
of the four replies. Take the maximum of those minima to get the pack’s
guarantee against those replies. Reverse the order of play to measure
what a defender gives up by sticking to one policy. The difference is
a reason to read the map. The calculation covers these particular replies.
A human player can invent others.

The game also estimates a simultaneous mixed strategy as a reference.
It looks at earlier, visible formations to judge what this particular
knight is likely to do. Vigil values a readable reply near a target level
of danger. Torment gives the pack more reason to exploit a familiar
habit. Both penalize a fight in which even the strongest modeled reply
takes excessive harm. The forecast is then public. Placing differently
from last night is a real counter.

Inside the fight the pack has a shorter clock. Starting on Night 2 a
group must first see the knight. Orders use the delayed sighting. The
hunters cannot read a keypress or move the aim after a warning locks.
A call lasts at most 150 ticks. After that comes a rest of 210 ticks at
60 Hz. A new call needs another eligible sighting. The Double can answer
with ordinary movement, a break through the screen or a wider retreat.
The warning is visible with sound off.

The pack [learns from nine fights](../tools/road/fit_calls.py) at the
same sighting. The **Double** plays one set of these fights, with its
ParticleGAN footwork. Other defenders supply the rest. Each formation
has to work against all three replies. Pressing close, forcing a dash
and landing a blow can pay off. So can keeping the pack alive, especially
when it is covering a thief or a binding caster. The price of that
screen rises from 0.08 in open play to 0.56 just before the thief
arrives, 1 while the thief or the beacon is active and 1.2 during a
binding. The network estimates both consequences from sight.

One pass predicts effects for each formation and each reply. To damp
the noise in a single matchup, the pack gives equal weight to how a
reply fares against this formation and how it fares across formations.
It plans for the strongest predicted reply 70% of the time and a knight
holding course 30% of the time. The Double reads the announced order and
uses its predicted best reply. Both must execute it on the actual floor.

### Ask the Double for one step

In combat, press **H** or pause and turn on the movement guide. It is
off by default. At most five times a second, [the guide](../road/steps.js)
asks the same [player](../tools/road/player.js) as the spectator to read
your actual fight. The knight scores moves against the floor, threats and
pack order. Where the scores are close, [footwork](../road/footwork.js)
can tip the decision by scoring up to five candidates with ParticleGAN.
The blue marks show its direction and whether it would dash or toll.
You keep control of every input, including aim.

The guide skips the middle of a dash and hides a spent skill immediately.
In a paused practice link the suggested move also appears in words.
[A replay test](../test/steps.test.js) compares the guide to the Double
at decision ticks and checks that observing leaves the same dawn.

## What actually runs

The live game serves **the networks trained with [ParticleGAN at
0ee34a0](https://github.com/HyperGAN/ParticleGAN/tree/0ee34a042146c8cfda9e0200783870b6b33eee83)**.
There is no teacher imitation or fitted replacement for these forwards.
The engine supplies measurements, enforces legal choices and applies
the predictions. The weights are fixed for a release. Recent behavior
changes inputs during a run. Training is offline and uses simulated
play. The game does not upload your run.

The Double still starts with the [sixteen weights of the old
knight](../hunt/knight.js) to score ordinary moves. Those coefficients
are separate from the eighteen networks below. The new [footwork
policy](../road/footwork.js) can choose between the closest candidates
after checking the risks of each.

| Model | When it runs | Decision or prediction |
| --- | --- | --- |
| [masonry](../tools/road/masonry.py) | Generating a candidate | A sampled learned prior and its generator propose map controls. |
| [director](../road/chapter.js) | Evaluating an approach | Estimate crowd, danger and theft for a candidate. |
| [grounds](../road/grounds.js) | Comparing three layouts | Favor ground on which moving a defense changes real outcomes. |
| [fates](../road/fates.js) | Weighing the four turns at a fork | Compare tonight’s consequences and prospects through the boss. |
| [habit](../road/stratagem.js) | Examining past positions | Infer a mix of four styles of defense from the visible formation. |
| [raid](../road/raid.js) | Committing a thief order | Compare four orders against the four styles. |
| [pitch](../road/council.js) | Previewing tower posts | Estimate earned damage in this position, alongside geometric reach. |
| [chains](../road/chains.js) | Trying a barricade | Estimate catches, wear and the chance of catching the thief on that chain. |
| [garrison](../road/garrison.js) | Comparing a shortlist with the team in place | Read the whole defense, including overlapping fire and chains. |
| [embers](../road/embers.js) | Asking about an opened pack | Estimate changes in the next fight from each visible card. |
| [vow](../tools/road/fit_vow.py) | Reading a pack on Nights 1–9 | Compare the prospects of each choice all the way to Vesper. |
| [cord](../road/cords.js) | Choosing a tower to bind | Estimate the contribution a company can interrupt. |
| [pursuit](../road/stalker.js) | Seeing the knight | Project displacement at half a second, one second and a second and a half. |
| [calls](../road/calls.js) | Issuing a group order | Compare three formations against three immediate replies. |
| [opportunity](../road/volley.js) | Target selection | Estimate survival, danger, nearby targets and opportunities to pierce a line. |
| [stride](../road/volley.js) | Aiming or correcting a projectile | Lead a moving target. The total turn is capped at about five degrees. |
| [footwork](../road/footwork.js) | Steering the Double | Compare the risk of contact, damage and crowding on candidate moves. |
| [pulse](../road/premonition.js) | Listening to the last completed tick | Forecast approaching pressure for the score. No changes to combat. |

The Double’s policies also run in the spectator and simulation. They
cannot drive a human player. **Scout** and **Ask the Double** are
optional. A useful post depends on your objective. The marked thief
path shows geometric reach. The tower still needs time to fire.

### Freeze a decision

In the spectator, press **I** and select one of these six networks.
The button under the evaluation count checks the entire current night.
It skips to the next change, wrapping around if necessary. Arrows
under the arena step through changes. The chain icon shares the
selected decision, including any earlier choices of road or tower
priority. **Step in** hands you control of the actual knight there.

| Try a live example | What changes |
| --- | --- |
| [Gallows Tree](https://mikkel.github.io/grimpack/road/?seed=7385029&mode=torment&net=opportunity&decision=1) | The tree targets the Husk by the knight in place of a Cultist by the gate. |
| [Soul Pyre](https://mikkel.github.io/grimpack/road/?seed=7385005&mode=torment&net=stride&decision=1) | The shell shifts toward a group. The blue diamond uses ordinary velocity lead. |
| [Footwork](https://mikkel.github.io/grimpack/road/?seed=7385001&mode=torment&net=footwork&decision=1) | A step southwest replaces a dash southeast. |
| [Pursuit](https://mikkel.github.io/grimpack/road/?seed=7385030&mode=torment&net=pursuit&decision=1) | Two forecasts a second after the same sighting land about 30 pixels apart. |
| [Pack order](https://mikkel.github.io/grimpack/road/?seed=7385011&mode=torment&night=2&net=calls&decision=1) | The pack chooses Feint over Flank. The ring marks the old sighting it used. |
| [Binding](https://mikkel.github.io/grimpack/road/?seed=7385176&mode=torment&night=2&net=cord&decision=1) | The red cord reaches for a Grave Bell instead of the Soul Pyre. |

Gold marks the choice the game made. Blue shows what would change
with equal particle weights. **Bolts** is the exception. Since
equal weights usually shift aim by less than a pixel, blue shows
the ordinary lead the game uses if an aim prediction is unavailable.
A point must move at least eight world pixels for either aim or
pursuit to appear. A movement point is a proposed destination.
A binding still takes time. Any of these choices can fail.

The chart stays pinned to the evaluation for the chosen action.
It compares live and equal weights on that single input. For example,
the Gallows Tree chart estimates whether the **Husk** will still be
a target at impact in both cases. It doesn't plot a probability that
the tree will choose a Husk over a Cultist. That decision combines
several outputs for **each** enemy in range with the tower’s rules.

The [worker](../road/run-decisions.js) starts at the actual dawn and
sends no commands back to the game. The [viewer](../road/decisions.js)
rewinds its own knight to the matching tick. The chart and count return
to the latest live reading as soon as you resume. The comparison uses a
Web Worker, so open the hosted game or a local HTTP server to use it.
[Browser checks](../tools/check-decisions.js) compare all six with
the independent measurements below.

### Read the sealed pack

[Pack odds](../road/odds.js) enumerate the dealer’s legal draws using
the same [rules](../cards.js) as the game. Each step weights the remaining
kinds first and then chooses a name from that kind. No repeats. First
and second cards have special constraints, including gifts. Names of
non-tower cards can be grouped because their kind and count determine
every later tower draw. Rarity has a separate roll with luck, foil
and a floor on the first card after two packs with no Rare or better.

The percentages are rounded marginal chances under the draw rules.
They can sum to more than 100%. The calculation sees no seed, consumes
no random draws, opens no cards and makes no assumption about which
card you would keep. Revealing the chances also leaves the draft that
the Double will see unchanged.

**What the Double buys.** When the knight has used all free packs,
placed the towers and could afford either a pack or a level but cannot
afford the pack alongside *any* available level, the Double buys the
pack. This is a simple decision rule that can see only prices and the
inventory. Once the seal is broken, the learned policies can read the
actual cards. You always decide how to spend your own ash.

#### Why the sealed decision stays simple

We also [trained a nineteenth network](../tools/road/fit_purse.py) to
compare a sealed pack with each affordable tower level. The input
includes prices, the visible formation and the coming attack. For
each [decision](../tools/road/purse.js) we returned to the same dawn,
made one purchase, then let the original controller resume. Every
branch played through the next boss or defeat. The cost averages the
harm tonight and the harm through the boss, both on a zero to one
scale. It includes wounds, stolen fires, unfinished nights and losses.

Of 432 unseen campaigns, 429 reached a qualifying purchase. Together
they gave [1,033 decisions](run-reports/v24-purse.json) and 3,433
alternatives to the pack.

| Rule for this purchase | Packs bought | Mean cost | Defeats by the boss |
| --- | ---: | ---: | ---: |
| Buy the pack | 1,033 | 0.1324 | 96 |
| Original price rule | 584 | 0.1355 | 96 |
| E22 purchase forecast | 653 | 0.1400 | 108 |
| Best in hindsight | 384 | 0.0920 | 44 |

With the trained forecast, average cost rose by 0.0076 relative to the
pack (95% interval 0.0030 to 0.0122, clustered by campaign). The change
in the chance of defeat by the boss was +1.16 percentage points
(+0.28 to +2.05). There was no clear cost difference between the original
rule and buying the pack. Some upgrades paid off handsomely, but a good
rule has to choose before the seal breaks. The shopping network stays
out of the game.

These branches use the [collector’s original game and
policies](https://github.com/mikkel/grimpack/tree/34f26aa1ac62dd603a759d659783bf3439f5dfc8), including its card choices. They
measure one decision at a time. The release also compares the current
Double and **Old shop** over complete campaigns. After setting up the
training environment below, reproduce this separate experiment with

```sh
python tools/road/reproduce.py collect "$work/data" --only purse --jobs 4
python tools/road/reproduce.py train "$work/data" --only purse
node tools/road/check-purse.js "$work/data/purse"
```

The last command runs the JavaScript forward on the held-out offers.
It checks the digests of the training data, exported parameters and
every purchase against the trainer.

### A stake in the ground

In **Barricade** mode try **Scout**. The red lanes move on the preview
as soon as you move the stake. The faded path shows what you changed.
**Crowd** favors the most expected catches. **Thief** first requires a
crossing of the gold line. It weighs the chances of catching the thief
and cracking its lantern, along with how much wall is likely to remain.
**Detour** counts the extra steps on the projected opening routes of
the walking dead. It only appears when a chain can force a longer route.
The dead can still abandon their opening march to hunt you.

The game computes the routes and geometric crossings exactly. The
[chain network](../tools/road/fit_chains.py) estimates the wear and the
catches. A thief that dies before reaching a chain never trips it.
The wall health reading is an expected fraction of the wood remaining
at the thief’s scheduled entrance, or at 12 seconds on a boss night.
The forecast of catches covers the entire night.

To [test the difference](../tools/road/chains.js), restore the same
build before paying for a wall. Put one stake down, hold the rest of
the layout still and play to dawn or defeat. Repeat with up to four
other legal posts. Record the wall’s wear, everything it catches, the
first crack of a lantern and whether the fire survives. An early death
can end the observation before the reading time. The study records that
time and excludes those cases from the error on scheduled wall health.

Across [832 unseen builds](run-reports/v24-models.json) from 288
campaigns, the original post caught 4.47 enemies on average. The best
predicted **Crowd** choice caught 7.13, but theft went up by 2.28
percentage points. The Double now guards an uncovered route when it
can and chooses for the crowd otherwise. Its posts caught 5.61
enemies, up 1.14 over the original (95% interval 0.85 to 1.42).
They caught the thief on 32.9% of the boards, up 6.1 points (4.1 to
8.2). The change in actual theft was less certain, down 0.96 points
(−2.01 to +0.09). Intervals account for repeated decisions per seed.

The estimates are useful for choosing between posts. Individual walls
can still do much better or worse. The average absolute miss across
all 4,160 placements was 2.23 catches. The miss on wall health was
16 percentage points where we could observe it. These trials cover
the shortlists used by the Double. The player's Scout can search the
whole floor, including positions beyond those studied.

### How far ahead to plan

**Tonight** and **Last bell** use the same information in an open pack.
For each card the model sees 55 measurements of the present situation
and 60 of the card and its effects, expressed as differences from the
other options in this hand. Nothing about the deck ahead is visible.

[Start with a saved dawn](../tools/road/embers.js). For each of three
or four cards, restore that exact state and play forward. Hold the
knight’s decision rules and the random streams fixed at the fork. Let
later choices, enemies and outcomes change. Keep every hand from one
seed on the same side of each training and evaluation split.

* The first study starts from 2,592 seeds. It measures harm, theft, time
  and crowd pressure to the next dawn. The game marks one card in blue.
* A second study starts from 3,000 different seeds and includes knights
  steered by the learned movement model. It follows each choice until
  victory or defeat. The model also learns the eight short targets,
  but the gold mark uses only the long outcomes. Defeat carries 62% of
  the cost. Unfinished nights, fires lost, final wounds and average
  damage share the rest. On the tenth night only **Tonight** remains.

These readings predict a difference between choices under the kinds of
play in the study. They cannot promise a win or price an exact future
combo. A small gap is labeled a close call. Advice never spends ash,
redraws, changes rarity or commits the player to a choice.

On [1,068 hands from 400 unseen journeys](run-reports/v24-drafts.json),
a different card changed the final outcome in 325 hands. For each hand
we tried all the cards, then played to the end with the same controller.
The two forecasts chose different cards in 507 hands. **Tonight** took
21.05 damage that night on average, **Last bell** 22.07. The long pick
turned 55 of the short pick’s losses into wins and gave back 44 wins.
The estimated gain of 1.03 percentage points has a 95% interval from
−0.65 to +2.74 when resampling whole journeys. It is unclear whether
either reading wins more often than the historical player. Both beat
a uniform pick on final survival here. Each comparison changes one
hand. Chains of decisions get a separate whole-road test below.

```sh
node tools/road/draft-report.js --work="$work/vow" \
  --source=69352301595682f6dc25b5c4f76498f0530a4d0b --out="$work/drafts.json"
```

### From a trainer to a browser

The [V17 trainer](../tools/road/masonry.py) calls `GANTrainer` with
`unified_v17`. Its training set contains 8,192 designs selected from a
pool of 65,536 using the geometric survey. We export the served prior and
generator. The browser actually evaluates the generator on the chosen row.

The other policies use [routed E22](https://github.com/HyperGAN/ParticleGAN/blob/0ee34a042146c8cfda9e0200783870b6b33eee83/docs/e22_routed.md)
through [our binding](../tools/road/routed.py). Each has its own learned
table of twelve six-dimensional particles. A context encoder, router,
generator and table train together under `E22Policy`. The critic compares
a noisy zero error and a noisy error against an observed outcome. We add
a point-forecast term with weight 1.5 to the generator’s adversarial loss.
It uses a smooth bounded slope for the two displacement tasks and squared
error for the other tasks. These targets are measured outcomes of play or
known interventions. For example, [pursuit](../tools/road/fit_pursuit.py)
recovers the observed movement from a recorded residual and removes the
old tracker’s guess and derived values from the inputs.

Training, guard, validation and test use separate seed blocks. We remove
identical training contexts from the E22 guard. Only validation selects
the served checkpoint. The [model manifest](run-reports/v24-models.json)
records split sizes, validation history, row-update counters, SHA-256
hashes and separate test measurements. The table receives gradients even
if the guards accept no discrete row moves or splits.

[The bundle](../road/trained.js) carries the original float32 words in
base64. [The runtime](../road/nets.js) decodes them once. With the
selected checkpoint from `served_model()`, a clean E22 forward evaluates

```text
context = encoder(observation)
query   = router(context)
weights = softmax(table × query / sqrt(6) + log_mass)
code    = transpose(table) × weights
result  = mean + std × generator(context, code)
```

Every row participates. There is no projection to a single winner or
rounding to an integer model. JavaScript uses double precision arithmetic
on the exported values. Only training uses the critic and noise.

Press **I** in [the spectator](../road/) to see the most recent evaluation
of a model. This can be a candidate the game rejected. Compare the result
to the same context and decoder with equal particle shares. V17 instead
shows the rows actually drawn. The observer copies the forward and works
in private buffers. A replay never consumes a random draw to make a chart.

## Reproduce the release

The game itself is static. A local file works. The steps below are for
checking the release or doing another experiment. Use the full Git history
of this revision. A shallow checkout may lack an earlier simulator.

### Inspect and replay

The [replay tool](../tools/road/reproduce.py) lists the exact collector,
Git tree, first seed and count for every cohort. A collector often used a
smaller set of networks than today’s build. This detail matters. Adding a
new movement policy to an older simulation changes the future labels.

```sh
node --version
python3 tools/road/reproduce.py list
work=$(mktemp -d)
python3 tools/road/reproduce.py sample "$work/check" --only stride
```

A sample plays the first seed, then checks the raw little-endian files
against the [recorded digests](run-reports/v24-samples.json). Omit
`--only stride` for all the cohorts, including the full map search.
A sample alone cannot train the release.

### Train

The reference machine used Linux x86-64, Node 24.22.1, Python 3.12.16,
NumPy 2.5.5 and PyTorch 2.15.0+cpu. All trainers use one CPU thread.
Install the exact [ParticleGAN source](https://github.com/HyperGAN/ParticleGAN/tree/0ee34a042146c8cfda9e0200783870b6b33eee83)
in an isolated environment. These commands assume a POSIX shell in the
Grimpack root with Git, tar and Python 3.12 available.

```sh
python3.12 -m venv "$work/lab"
. "$work/lab/bin/activate"
python -m pip install numpy==2.5.5
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.15.0+cpu
git clone https://github.com/HyperGAN/ParticleGAN.git "$work/pg"
git -C "$work/pg" checkout --detach 0ee34a042146c8cfda9e0200783870b6b33eee83
export PYTHONPATH="$work/pg"
python tools/road/pg_source.py
python tools/road/reproduce.py collect "$work/data" --jobs 4
python tools/road/reproduce.py train "$work/data"
python tools/road/reproduce.py check "$work/data"
```

The [source check](../tools/road/pg_source.py) fingerprints every Python
file under `particlegan/` in the imported package. The reference digest
comes from all 230 files in the pinned Git archive. In path order, hash
the UTF-8 path from the repository root, a zero byte and the raw
32-byte SHA-256 digest of the file, normalizing CRLF to LF. Training
through the reproduction script and verifying a release both check the
tree.

Allow hours for the complete sweep. Pass the same `--only` names to the
last three commands to limit it to e.g. `--only stride opportunity`.
A single study can supply several models. Garrison also requires the
plots study and checks the battlefield and all four deployments before
joining its inputs to outcomes. The grounds study replays those same
seeds to measure the available posts in advance. The join checks all
109 battlefield measurements as well as the identity of the proposal
and the order in which it was offered. The fates study also needs both
story logs. The replay tool handles these dependencies.

The check compares raw data digests and exported parameter hashes.
Instruction sets and numerical libraries can affect the last bit and,
later, the optimization trajectory. A mismatch is a reason to investigate.
To install an exact reproduction, run
`python tools/road/reproduce.py bundle "$work/data"`. This last command
writes the game bundle and the manifest after checking model hashes and
independent validation probes. Use [bundle.js](../tools/road/bundle.js)
directly with `name=folder` arguments when intentionally changing a model.

### Check the live path

From the repository root, in the same environment, run

```sh
npm ci
npx playwright install chromium firefox webkit
node tools/road/observations.js > "$work/node.json"
for browser in chromium firefox webkit
do
  BROWSER=$browser BROWSER_CAPTURE="$work/$browser.json" node tools/check-inference.js
done
python tools/road/verify.py --out "$work/live.json" --exact --clients \
  "$work/node.json" "$work/chromium.json" "$work/firefox.json" "$work/webkit.json"
```

This plays complete campaigns, counts actual decisions and takes a
reproducible sample of live inputs. [The verifier](../tools/road/verify.py)
loads the on-page parameters back into ParticleGAN. It compares the
router, mixed code and final predictions against the clean served
PyTorch forward. The check is independent of the validation probes
used when building the bundle. It also compares play across engines.
Use `python tools/road/verify.py` for a Node-only check.

For the [published check](run-reports/v24-live.json) the browsers loaded
[the game on GitHub Pages](https://mikkel.github.io/grimpack/) at
[release bfc0f3f](https://github.com/mikkel/grimpack/commit/bfc0f3f115ad62360509a742dfa2f8cd3e869b42).
To check the current site instead of local files, set
`export GAME_URL=https://mikkel.github.io/grimpack/` before the loop.
Use the matching revision for the Node run. A later update can change
the models or the simulated play.

Each client made 58,301 calls across 28 nights. The three browsers
and Node reached the same dawns. An independent check of 96 observations
per model on each client found maximum absolute differences from
PyTorch of 4.45 × 10⁻⁷ in routing weights, 2.51 × 10⁻⁶ in mixed codes
and 5.40 × 10⁻⁷ in outputs.
Those are rounded upper bounds on this sample. The sampled inputs,
routing weights, mixed codes and outputs agreed exactly across all four
JavaScript runtimes. `--exact` checks that separately from the error
tolerance for the PyTorch comparison.

For a replay, a tiny numerical difference can matter. On seed 7825021,
the native exponential in two browsers changed a particle weight.
One brute’s position differed by about 6 × 10⁻¹⁴ pixels on tick 830.
By tick 1,213 the knight chose a different direction, and the recorded
fight ended 23 ticks early. The [road’s arithmetic](../road/math.js)
uses the same evaluation order as Node 24.22.1 for those exponentials,
map controls, tower scoring, angles and distances. It runs in both the
page and the comparison worker. The [arithmetic test](../test/road-math.test.js)
checks a reference digest. The [browser test](../tools/check-rescue.js)
checks the 7-health outcome on the original night.

Run `PACE=pace.json npm run test:pace` to measure the simulation on your
machine. [Two paired runs](../tools/check-pace.js) count live forwards and
compare nights with the movement guide on and off. A crowded tick starts
with at least eighteen enemies on the floor. The timings cover the game
step, pressure cue and guide, including the small cost of counting the
forwards. Exit ticks include the next map and are reported separately.
The test leaves out player input, rendering and sound synthesis.

A [separate test](../tools/road/ablate.py) holds the encoder and generator
fixed and replaces the code with either the mean test mix or equal shares.
That checks how much predictions depend on changing the mix. The reported
error averages standardized prediction heads, including auxiliary targets.
It cannot tell you by itself whether a player will win more often.

Across [743,688 observations](run-reports/v24-codes.json), ten of
the seventeen E22 policies had lower test errors with live routing
than with a fixed mean code, with approximate 95% intervals excluding
zero. The clearest difference was in reading the player’s earlier
defenses. For calls, director, embers, fates, grounds, raid and vow the
intervals covered zero. Their encoders and generators still respond
to the situation in both tests. These are exploratory comparisons by
model, with no adjustment for testing multiple models.

### Two nights at game speed

[Try Vigil on seed 255](https://mikkel.github.io/grimpack/?mode=vigil&seed=255).
The first check above drives the engine with simulated players. For
this check, [Playwright](../tools/check-live-play.js) clicks the ordinary
buttons on GitHub Pages. Combat runs at game speed. No controller takes
over the knight. The script deliberately stands still while the knight
fires automatically. It reaches the first fork and falls in the Kiln
on Night 2.

1. Start at Cinder Gate. Open the pack, ask the Double for advice and
   switch to **Last bell**. Take the Soul Pyre.
2. Scout the tower, choose **Thief** and place it. Set a free chain
   using the scout's first post. Reopen the tower scout. Now the
   team forecast has both a tower and a barricade to read. Close it
   without moving the tower.
3. Begin the night. Press **H** for the Double’s next step. At dawn,
   compare the roads and ask the Double for its advice.
4. Take the Bell Kiln. Ring early. Ask for the long forecast again,
   choose Gravechill Rounds and begin the second night.

| Public game | Calls | Samples replayed in PyTorch |
| --- | ---: | ---: |
| [Chromium](run-reports/v24-play-chromium.json) | 3,126 | 781 |
| [Firefox](run-reports/v24-play-firefox.json) | 3,119 | 781 |
| [WebKit](run-reports/v24-play-webkit.json) | 3,116 | 781 |

The game’s own listener and a second counter on the returned outputs
agreed on the calls to all eighteen networks. The largest absolute
difference between any sampled browser output and ParticleGAN in
PyTorch was below 3.30 × 10⁻⁷.

The first floor needed eight map draws. The next fork needed sixteen.
Across the two fights, the tower target model ran 497 times and the
shot model 298 times. The pack order model ran three times and the
binding model once. A decision can take several evaluations. Scouting
accounts for many of the calls before combat. The music and optional
step cue depend on the timing of the browser frames. Their counts can
vary. With advice off a visitor will skip several of these networks.

The verifier reads up to 96 sampled calls per network. To repeat with
the [same ParticleGAN environment](#train), use a separate capture for
each browser.

```sh
work=$(mktemp -d)
export GAME_URL=https://mikkel.github.io/grimpack/
for browser in chromium firefox webkit
do
  BROWSER=$browser BROWSER_CAPTURE="$work/$browser.json" npm run test:live-play
  python tools/road/verify.py --capture "$work/$browser.json" --out "$work/$browser-check.json"
done
```

[The first visit test](../tools/check-visit.js) plays without any
observers on the game. It checks that both offers and the knight’s
condition survive a reload on touch and desktop.

### Run the campaign comparisons

Use a clean checkout of this release, including its analysis scripts.
The `source` field in the final campaign reports identifies the simulation
commit (`d491ef5`). The release adds analyses and play controls while
retaining that simulation and its [served weights](../road/trained.js).
The [release test](../test/road-release.test.js) compares these digests
and checks the pairings. Set `ref` to that full commit if reproducing its
exact labels. These commands use Node only. Keep each set of raw results
in its own file. The runners support `--resume`. The workers [fingerprint](../tools/road/revision.js)
the simulation, its imports and the actual in-memory model bundle. The
runner rejects a changed setup, repeated seeds or mixed revisions. A
truncated final line from a stopped run is discarded before continuing.

```sh
work=$(mktemp -d)
ref=$(git rev-parse HEAD)
r=tools/road

# Cross the same seeds with every player and both modes.
node "$r/study.js" --matrix="$r/players.json" --trace --start=6910010 \
  --count=160 --jobs=4 --output="$work/players.jsonl" --resume
node "$r/report.js" "$work/players.jsonl" --matrix="$r/players.json" \
  --source="$ref" --out="$work/players.json"

# Pair each completed route with the Double on that seed.
node "$r/race-report.js" "$work/players.jsonl" --source="$ref" --out="$work/race.json"

# Replay two of those players from just before a theft or death.
node "$r/escapes.js" --jobs=4 --output="$work/escapes.jsonl" --resume
node "$r/escapes-report.js" "$work/escapes.jsonl" "$work/players.jsonl" \
  --source="$ref" --out="$work/escapes.json"
node "$r/last.js" --check

# Give a single skilled player different policies and rule changes.
node "$r/study.js" --matrix="$r/comparisons.json" --diff=torment \
  --trace --start=7110300 --count=128 --jobs=4 --output="$work/changes.jsonl" --resume
node "$r/report.js" "$work/changes.jsonl" --matrix="$r/comparisons.json" \
  --source="$ref" --out="$work/changes.json"

# Give the Double one less decision aid at a time, keeping the same purchase policy.
node "$r/study.js" --matrix="$r/policies.json" --diff=torment \
  --trace --start=7940800 --count=180 --jobs=4 --output="$work/policies.jsonl" --resume
node "$r/report.js" "$work/policies.jsonl" --matrix="$r/policies.json" \
  --base=double --source="$ref" --out="$work/policies.json"

# Replay every choice at every qualifying fork through the next boss.
node "$r/forks.js" --start=7261000 --count=144 --jobs=4 --diff=torment \
  --profiles=double,reader,touch --route=counsel --output="$work/forks.jsonl" --resume
node "$r/fork-report.js" "$work/forks.jsonl" --source="$ref" --out="$work/forks.json"

# Replay the four possible orders on the chosen ground against the Double.
node "$r/challenge.js" --start=7490020 --count=180 --jobs=4 \
  --output="$work/challenge.jsonl" --resume
node "$r/challenge-report.js" "$work/challenge.jsonl" --source="$ref" --out="$work/challenge.json"

# Reconsider tower priorities and a single post on the reached floors.
node "$r/posts.js" --start=7825000 --count=180 --jobs=5 --diff=torment \
  --output="$work/posts.jsonl" --resume
node "$r/posts-report.js" "$work/posts.jsonl" --source="$ref" --out="$work/posts.json"

# Keep the same posts on Vigil and change only who moves to the fire.
node "$r/posts.js" --start=7825300 --count=120 --jobs=4 --diff=vigil \
  --output="$work/vigil-posts.jsonl" --resume
node "$r/posts-report.js" "$work/vigil-posts.jsonl" --source="$ref" --out="$work/vigil-posts.json"
node "$r/watch-fire.js" --start=7825300 --count=120 --jobs=4 \
  --output="$work/watch.jsonl" --resume
node "$r/watch-report.js" "$work/watch.jsonl" "$work/vigil-posts.jsonl" \
  --source="$ref" --out="$work/watch.json"
```

The [Double comparisons](../tools/road/policies.json) keep the Double’s
purchase policy. Remove one aid at a time, or all six with **unaided**.
**Tonight only** keeps the short draft forecast. **No draft** removes
both. **No reply** removes the response to the pack order while keeping
the ability to notice cords and vents. The same seed can lead to quite
different later fights once that first decision changes.

The [roster](../tools/road/players.json) includes the following simulated
players. They all play through the engine’s normal input and placement rules. The results describe
those policies. Even a slow controller may read precise distances that
a person playing on a phone would have to estimate.

| Policy | How it plays |
| --- | --- |
| Reader | Takes account of local terrain and cords. Reconsiders movement every 12 ticks. Weighs the next blessing and the onward route. |
| Ashen Double | Also reads group orders, changes its footing, checks the whole defense, buys packs at a tight budget, consults the draft forecasts and plans ahead to the next boss. |
| Old shop | Same Double with the original price rule. The paired comparison changes only the purchase policy. |
| Silent Road, Full Choir | Same Double. At every fork compare just the two early calls or just the two blessings respectively. |
| Touch | Reads terrain every 18 ticks and uses automatic aim. |
| Walker | Uses simpler movement and keeps the trained builder. |
| Easy | Uses the same simple movement, builds around the circle and skips barricades. |
| Pilgrim | Uses a simpler builder as well as simpler movement. |
| Keep | Carries the towers in their old formation when possible. |
| Skull, Flame and Mixed | Aim tower suggestions at the crowd, the thief, or split the work across the line. |
| Blind | Can still dodge. Builds near the circle without barricades and ignores the fire warning. |

For the two endings, the report verifies the timing at every reached
fork and counts the companies that arrive with the bosses. It pairs
each restriction against the unconstrained Double and against the
opposite restriction. Knights who die before a boss are still included.

The [second roster](../tools/road/comparisons.json) keeps the Reader.
The first set of changes always takes the left or right path, flips a seeded coin, prioritizes
the immediate reward, always rings, rings selectively or follows the
Double's advice. The other changes replace one part of the game at a time.
A difference in ground or forecast can change later drafts and actions.
The [fork](../tools/road/forks.js) and [thief](../tools/road/challenge.js)
studies hold the starting position fixed to separate those questions.

Replay the examples as a second check on the four outcomes and the
two forecasts. This starts with the link alone, no saved position.

```sh
node tools/road/replay-examples.js "$work/forks.json"
```

### Does a route have a single right answer?

Each four-digit entry in `survivalPatterns` records whether a simulated
player beat the next boss after taking the left blessing, ringing on the
left, taking the right blessing and ringing on the right, in that order.
A 1 means they beat the boss. In `1001`, the left side works only if you
take its blessing. On the right, the same player needs to ring. The
opposite pattern is `0110`. The study counts both as strict reversals.

The [fork report](../tools/road/fork-report.js) also checks two trade-offs.

- **Health tonight and a future victory.** Compare the most health you
  could leave tonight with against the most you could leave with on a
  route that beats the next boss.
- **Health after the boss and keeping fires lit.** Among winning routes,
  compare the most health left after the boss with the most left if you
  require the fewest thefts between this fork and the end of that fight.

Both counts require at least ten points of health at stake. Ties cost
nothing. These are comparisons in hindsight, conditional on reaching
the fork and having at least one winning choice. A loss in all four
replays tells us what this pilot failed to solve. A different draft,
placement or set of moves could still get through.

### Fight the same night with fixed particle weights

[The combat trial](../tools/road/routing-trials.js) plays a live Torment
campaign with the Ashen Double. At each dawn it reached, open the same
pack, build the same defense and check the knight's gear, position, ash,
fires, towers and barricades. Replay that night four ways.

| Knight, towers and shots | Pack, callers and binders |
| --- | --- |
| Live | Live |
| Fixed | Live |
| Live | Fixed |
| Fixed | Fixed |

For the fixed side, every combat prediction gives equal weight to
each particle. Each network keeps its own learned table, context and
decoder. The knight and monsters can still respond to each other. Leave
the map, draft, music and all pre-battle decisions alone. A disagreement
between the live replay and the original night stops the test.

```sh
node tools/road/routing-trials.js --jobs=4 --output="$work/battles.jsonl" --resume
node tools/road/routing-report.js "$work/battles.jsonl" --source="$(git rev-parse HEAD)" --out="$work/battles.json"
```

[Measure](../tools/road/routing-report.js) how often survival changes
on the same night and count the wounds and thefts on each side. The
knight's effect averages its two comparisons, once against the live
pack and once against the fixed pack. The interaction measures how
that effect changes when the pack also routes. Resample campaigns
together with every replay. These are short-term effects at the
openings the live pilot reached. A change here could also alter later
fights, which this test deliberately holds apart.

### Check the same decision twice

Two fights can diverge after a one-pixel change. To measure the
individual decisions with **all earlier events held fixed**, run the
[paired observer](../tools/road/paired-moves.js). It tries a second
answer at the same instant. Only the live answer reaches the game.
The [report](../tools/road/moves-report.js) rejects any night whose
health, theft, time, survival, shot totals or six network counts differ
from the live arm of the four-way combat trial.

```sh
node tools/road/paired-moves.js --jobs=4 --output="$work/moves.jsonl" --resume
node tools/road/moves-report.js "$work/moves.jsonl" "$work/battles.jsonl" \
  --source="$(git rev-parse HEAD)" --out="$work/moves.json"
```

The [shipped measurements](run-reports/v24-moves.json) include the
first changed decision of each kind in seed order. For a shot, score
the predicted point against the target at its original distance divided
by projectile speed. Keep moving packs and individual shots separate.
This only works for targets still alive then. It leaves out many good
hits. For pursuit, use the knight’s actual location at 30, 60 or 90 ticks
after the **original sighting**, before subtracting reaction time.
Each comparison uses the same subset of observations for both predictions.
