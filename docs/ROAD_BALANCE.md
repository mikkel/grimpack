# Where the Bell Road turns

[Try one post](https://mikkel.github.io/grimpack/?guide=posts) ·
[Choose a toll](https://mikkel.github.io/grimpack/?guide=bell) ·
[Inspect a shot](https://mikkel.github.io/grimpack/road/?seed=7385029&mode=torment&net=opportunity&decision=1) ·
[Reproduce these comparisons](ROAD.md#run-the-campaign-comparisons)

**The first rule is to keep a fire lit.** The harder question is who
will guard it. A tower watching the gold line can free the knight to
fight elsewhere. A knight willing to run to the fire can put that
tower on the crowd. Both gambles work on the same floor surprisingly
often. The bell gives you a similar choice over time. Take a blessing
and let an enemy company go by, or fight it now to keep it from the boss.

Here is what happened when we let simulated knights change their minds.
All the numbers below describe these controllers and seeds. Human
difficulty, fun and the time it takes to learn the game remain open
questions.

## Who gets through?

The [player study](run-reports/v24-players.json) sent fourteen players
down the same 160 seeds on each difficulty, for 4,480 campaigns.
Each cell gives wins out of 160. A second count shows how many of
those wins came without a single theft. Early deaths count as losses.

| Player | Vigil wins | Without theft | Torment wins | Without theft |
| --- | ---: | ---: | ---: | ---: |
| Pilgrim | 39 | 16 | 0 | 0 |
| Easy | 123 | 31 | 0 | 0 |
| Blind | 122 | 1 | 0 | 0 |
| Walker | 108 | 92 | 0 | 0 |
| Keep | 160 | 160 | 88 | 18 |
| Skull | 160 | 159 | 41 | 1 |
| Flame | 160 | 160 | 111 | 84 |
| Mixed | 160 | 159 | 110 | 34 |
| Touch | 160 | 159 | 98 | 46 |
| Reader | 160 | 160 | 115 | 61 |
| Ashen Double | 160 | 160 | 146 | 92 |
| Double with the old shop | 160 | 160 | 144 | 89 |
| Double taking every blessing | 160 | 160 | 144 | 95 |
| Double ringing every bell | 160 | 160 | 107 | 57 |

The [player rules](../tools/road/player.js) matter. Blind can dodge but
ignores the fire warning. Walker uses simpler movement and a capable
builder. On Vigil, simply counting victories makes Blind look better.
Protecting all four fires tells the opposite story. On Torment,
69 of Skull’s 119 losses came from losing the last light. Keep carries
old posts forward and also lacks Reader’s response to vents and cords.
The single-tower experiment below separates positioning from movement.

### When does the danger arrive?

Follow Reader on Torment. It reads the terrain, knows the ordinary
price and placement rules and responds to the thief. Touch adds
automatic aim and waits 18 ticks between decisions. The Double has a
larger set of replies. They are three distinct simulated players.

| Night | Reached | Cleared | Fires stolen | Fell to 30 HP or less | Mean seconds | Under pressure |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 160 | 160 | 0 | 0 | 17.6 | 50% |
| 2 | 160 | 160 | 8 | 0 | 19.7 | 63% |
| 3 | 160 | 160 | 4 | 2 | 22.8 | 65% |
| 4 | 160 | 160 | 11 | 3 | 25.3 | 64% |
| 5 | 160 | 159 | 0 | 28 | 33.4 | 78% |
| 6 | 159 | 156 | 6 | 18 | 30.5 | 76% |
| 7 | 156 | 148 | 25 | 31 | 30.8 | 78% |
| 8 | 148 | 147 | 15 | 21 | 33.8 | 80% |
| 9 | 147 | 141 | 38 | 34 | 38.8 | 83% |
| 10 | 141 | 115 | 0 | 59 | 53.8 | 86% |

[Sample the fight](../tools/road/study.js) ten times a second. Count a
sample under pressure if a monster or attack is close, a visible enemy
is preparing an attack, a hand is out or a peal is approaching. Average
each fight’s fraction over the nights reached. This measures exposure.
It can count a wind-up on the far side of a wall. The mean longest
quiet stretch on each of these nights ranged from 2.0 to 3.3 seconds.

The first four nights give this player time to build. The Abbot puts
28 knights at or below 30 HP, but only one falls. The next two costly
theft nights are 7 and 9. Of the 141 who reach Vesper, 26 fall that night.
A different pilot has a different bottleneck. On Vigil, Walker loses
28 to the Abbot and 17 to Vesper out of 52 losses in all.

**Vigil has a ceiling.** Reader and the Double both won every journey
there without theft. For a closer contest,
[race them](https://mikkel.github.io/grimpack/?race=1&mode=vigil&seed=6910011).
Reader beat the Double in 45 Vigil runs and tied 23. Speed decided
1,052 of the 1,600 nights. On Torment, damage decided 1,024 of 1,540
nights and theft decided another 133. Reader won 29 races and tied 17.
The [scorecards](run-reports/v24-race.json) follow the same campaigns
above. Scoring stops at the first death. To win the race you still have to defeat Vesper.

## Should the bell ring?

[The fork study](run-reports/v24-forks.json) held the state before
a fork fixed and tried all four combinations of ground and timing.
On 144 Torment seeds, split among Double, Reader and Touch, they
reached 986 forks. In each of the 3,944 continuations the player
could adapt everything after that first commitment through the next
boss. A clear here means beating that boss.

| Successful options at a fork | Forks |
| --- | ---: |
| None | 33 |
| Exactly one | 39 |
| Two or three | 166 |
| All four | 748 |

Changing just the ground could reverse survival at 193 forks, changing
just the bell at 178. These overlap. In total, survival depended on
the choice at **205 forks**. At 22, the *only* timing that worked
on one side was the one that failed on the other. Try
[The split bell](https://mikkel.github.io/grimpack/?challenge=split).
In 438 cases the number of thefts differed. Even among the winning
paths, minimizing theft sometimes meant sacrificing health. At 126
forks it cost at least ten HP after the boss.

Condition matters. The choice changed survival at 57 of 116 forks
reached below 60 HP and 148 of 870 reached with at least 60. Those
groups differ in more than health. Dismissing a bad opening because
all four options failed would also hide 20 of those 116 cases.

Keep the ground fixed for 1,972 pairs. Only the early bell worked
87 times. Only the blessing worked 125 times. Ringing cost an extra
8.0 damage tonight on average. In the 1,790 pairs where both options
reached the boss, the knight took 6.4 less damage in that boss fight.
That second comparison leaves out the knights who died on the way.

**Ringing every time is a challenge run.** On the full Torment player
study, the Double chose a site under each timing rule. Requiring
seven early bells cost it 23.1 percentage points of wins against
taking all seven gifts (95% interval −31.9 to −14.4). It still won on
ten seeds where the gift rule lost. On a [different set of 128
seeds](run-reports/v24-changes.json), Reader won 91 times using its
ordinary site rule and 53 times ringing early at every choice.
It won 94 with the Double’s advice, 90 picking a random side for a
gift, 81 always left and 78 always right. This sample gives little
reason to promise that asking for advice beats choosing a side at
random. The consequences of an individual choice are much clearer.

## Where should the tower go?

[The map generator](ROAD.md#how-the-floor-gets-made) proposes eight
plans, shortlists three, forecasts several defenses and looks for
a useful reason to move. An [earlier floor experiment](run-reports/v24-redeployment.json)
found a 2.16 percentage point rise in the share of boards where changing
the defense changed survival with the fire intact, compared with choosing
the structural leader. That result is for the floor selector before
pairing the roads. It comes from a separate revision.

On the release game, the [Torment placement study](run-reports/v24-posts.json)
followed the Double on 180 campaigns. Across 1,787 reached dawns,
the four deployment orders changed survival at 59 and survival without
theft at 647. The orders can change the barricades too.

Now freeze everything in the final build except one tower. Take the
highest-level one with two marks. Test the skull, covering the crowd,
and the flame, watching the thief. Let both sides move freely.

- At 1,359 such dawns, 160 ended with the knight and fire safe only
  at the flame, 35 only at the skull. Across all pairs the rate rose
  from 84.6% to 93.8% (+9.2 points, interval +7.3 to +11.0). There
  was no clear gain in survival alone.
- When both placements survived, the flame earned 4.4 more ash on
  average but took 0.34 seconds longer. The crowd post saved at
  least ten damage in 27.7% of these pairs, the fire post in 30.7%.
  Check the lanes on this floor before choosing.
- The [same four orders on Vigil](run-reports/v24-vigil-posts.json)
  left the Double alive through all 4,800 fights. A strong knight can
  cover for a poor arrangement. That masks the value of a post.

### Can the knight do the tower’s job?

Give those same Vigil builds with two marks to Walker. Leave the
cards, barricades, health and other towers alone. Cross the two posts
with a second choice. Does the knight react to the gold warning?
The [3,644 fights](run-reports/v24-watch.json) give 911 matched sets.

| Knight | Skull, clear without theft | Flame, clear without theft |
| --- | ---: | ---: |
| Ignores warning | 53.0% | 82.8% |
| Runs to defend | 93.9% | 98.4% |

Covering the fire with the tower bought 29.7 points if the knight
ignored the warning but only 4.5 if the knight responded. The difference
between those benefits was 25.2 points (interval 21.7 to 28.8).
At 257 dawns, **either precaution alone was enough**, both worked,
and doing neither failed. At twelve, the knight needed both. This is
why the game shows the thief’s route before the player commits a post.

## Can the dead read a defense?

The thief has to show its route before you redeploy. An attack that
works only against a stationary knight would be a poor choice.
[The raid trial](run-reports/v24-challenge.json) let the Double buy,
place and move after seeing the order. At 1,260 Torment decisions,
we replayed **all four orders** on the chosen floor. At 1,257 of those
decisions the set of tower types, levels or positions depended on
the order.

The announced order took the fire 6.67% of the time. A uniform choice
among the same orders would average 3.79%. The gain was 2.88 points
(interval 1.85 to 3.95). The change in immediate defeats was small
(+0.12 points, interval −0.06 to +0.34). That is a threat a knight can
survive. The comparison with a general prior instead of the individual
habit estimate found no net gain in thefts. The strongest evidence here
is for choosing a good order on this ground.

The red cords put a different choice in the middle of a fight. Break
one to get a tower back or leave that tower silent and run to the
brazier. [Removing the bindings](run-reports/v24-changes.json) raised
Reader’s Torment wins from 91 to 102 out of 128. This was one of many
exploratory comparisons.

### What helps the Double win?

In the [policy study](run-reports/v24-policies.json), hold the shop rule
constant. Play 180 different Torment seeds with each configuration,
starting at the gate every time. Changing a choice can change all later
cards, fights and routes. Changes and 95% intervals below are percentage
points of campaign wins compared with the first row.

| Decision rule | Wins | Without theft | Change in wins | Interval |
| --- | ---: | ---: | ---: | ---: |
| Double | 167 | 107 | — | — |
| Keep the ordinary movement score without footwork | 153 | 104 | −7.8 | −13.3 to −2.2 |
| Skip the second look at the whole defense | 156 | 86 | −6.1 | −11.1 to −1.1 |
| Draft for tonight alone | 156 | 101 | −6.1 | −11.1 to −1.1 |
| Skip both draft forecasts | 158 | 99 | −5.0 | −10.6 to +0.6 |
| Use Reader’s site rule | 162 | 111 | −2.8 | −8.3 to +2.8 |
| Place barricades without the chain forecast | 166 | 100 | −0.6 | −5.6 to +4.4 |
| Ignore the group order when moving | 169 | 115 | +1.1 | −2.8 to +5.6 |
| Drop all six aids together | 131 | 68 | −20.0 | −27.2 to −13.3 |

Reading the order may even send this knight the wrong way. The
comparison is inconclusive. Adding the individual estimates would
also double count decisions. The last row changes all six together.
Every row still uses the same game, including the trained maps, combat
predictions and enemy policies.

## What the particles change

[All eighteen networks](ROAD.md#what-actually-runs) run from the
original ParticleGAN parameters. The map generator samples its learned
prior. Each of the other seventeen networks can give a different share
to each of twelve learned particles. To isolate that last choice, give
each particle an equal share while retaining the trained encoder, table
and generator. Both versions still see the situation.

[At the instant of a decision](run-reports/v24-moves.json), repeat the
forward on the same inputs with equal shares. Only the usual, routed
choice moves play forward. In 1,793 Torment nights we saw the following
differences.

| Choice | Decisions | Different choice |
| --- | ---: | ---: |
| Tower target | 99,292 | 8,706 |
| Double’s next move | 212,332 | 2,768 |
| Pack call | 6,985 | 155 |
| Tower to bind | 2,219 | 53 |

See [the same tree choose two targets](https://mikkel.github.io/grimpack/road/?seed=7385029&mode=torment&net=opportunity&decision=1).
For a moving target the distinction is smaller. Of 375,721 comparable
leads including side shots, just 44 moved eight pixels or more with
equal shares. Against the simple velocity fallback, 64,584 of 206,647
central shots moved that far. One tile is 40 pixels.

| Mean distance from the observed future in pixels | Live | Equal shares | Continue at current velocity |
| --- | ---: | ---: | ---: |
| Knight one second after a sighting, 245,276 readings | 76.55 | 76.74 | 150.23 |
| Target at estimated shot arrival, 141,765 readings | 8.60 | 8.61 | 11.26 |

For pursuit, the fight must still be running. For shots, the target
must still exist at the original distance divided by speed. That leaves
many successful hits out of the second row. These are prediction errors
on that subset. Most of the measured gain over velocity remains when
the particles have equal shares.

[Now let the fight change](run-reports/v24-routing.json). Starting from
those same builds, give equal combat shares to the knight’s side, the
enemy’s side, both or neither. Compared with equal shares on both sides,
live routing changed damage in 1,178 fights and theft in 51. Nine nights
were won only with routing, eight only with equal shares. The change in
survival was +0.06 points (interval −0.39 to +0.50). The evidence for
different decisions is much stronger than the evidence for more wins.
This trial leaves map generation, the draft and the rest of the build
alone.

## Last steps

If a knight died, could a better step have saved the fight? Restore
the original towers, purchases and moves. Hand the Double the controls
just before the fall. Require a complete clear. On a night originally
won with a theft, require fewer stolen fires as well. Replay each success
through the game's ordinary Practice controls.

The [escape study](run-reports/v24-escapes.json) reproduced 320 campaigns
from the first table. Search up to four starts, roughly 0.8, 2, 4 and
8 seconds before the event. The four-second attempt is one of them.

| Original pilot and outcome | Eligible nights | Four seconds alone | Any start |
| --- | ---: | ---: | ---: |
| Walker on Vigil, died | 52 | 45 | 52 |
| Touch on Torment, died | 62 | 35 | 47 |
| Walker on Vigil, survived a theft | 24 | 24 | 24 |
| Touch on Torment, survived a theft | 112 | 31 | 57 |

The Double found **99 escapes in 114 falls** and **81 better clears
in 136 thefts**. Searching several moments helped with 19 falls and
26 thefts that a single rewind missed. In [Seven heartbeats](https://mikkel.github.io/grimpack/?escape=bridge)
you have only 0.85 seconds before the fatal blow. In
[The drowning fire](https://mikkel.github.io/grimpack/?escape=parish)
the last good moment the Double found was eight seconds earlier.

Changing a post with the same movement is a different problem. In the
Torment placement study, the original Double had 16 deaths and 72
thefts on completed nights. Testing up to three posts with its old
inputs helped in none of those deaths and five of the thefts. A
different player and a different sample prevent a direct comparison.
Either search can miss a solution. Both work in hindsight. A success
shows a playable continuation from that moment and leaves the campaign
result alone.

## How to read the numbers

The [campaign runs](ROAD.md#run-the-campaign-comparisons) identify
the simulation and model bundle by digest. The [release checks](../test/road-release.test.js)
also match the player and race records, the saved builds and the replay
studies. Raw simulation traces can be regenerated from the listed seeds.
The [inference check](run-reports/v24-live.json) separately compares
live browser observations against ParticleGAN in PyTorch.

Reported intervals use 2,000 bootstrap draws of whole seeds. Keep
all the trials on a drawn seed together, including early losses. These
are pointwise, exploratory intervals without a correction for trying
many comparisons. The game is deterministic for a given seed and
command stream. Uncertainty here describes variation across seeds.
A comparison on reached floors answers a different question from a
full campaign beginning at Cinder Gate.
