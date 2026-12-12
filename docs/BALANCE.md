# Grimpack v21 playtest notes

Vigil gives a new player time to learn the floor. Torment asks how well
they can turn an attack back on the horde. A counter should buy breathing
room. A charged Knell should be worth saving for trouble. A clever draft
should still matter when the bells fall silent.

## What changed

In [v20](https://github.com/mikkel/grimpack/blob/eece91478540f0b07ca00bf4aaa7592803239872/docs/BALANCE.md)
a dash erased hostile shots. It now returns them, can interrupt a charge
and cuts through a closing Grasp. A successful counter returns half a
second of dash recovery and four points of Knell charge, once per dash.
An ordinary dash through a foe gives two points. Each collected shard
gives one, even when it's worth several ash. Sweeping the floor at dawn
gives ash only. You start with 24 points, enough for one Knell. Each
dawn brings you back to at least eight.

The Knell repels nearby threats, clears shots, grants 0.24 seconds of
protection and calls three strikes. Its first echo arrives on the first
beat at least eight ticks after the press. The Grasp locks onto the
knight's position on a fixed schedule. Its first warning lasts two seconds.
The turquoise seam marks the last half second. Get out, cut it, or lure
the horde into it. The last four nights each feature a pair that lands
one beat apart. [ritual.js](../ritual.js) contains the geometry and timing.

### Tuning passes

- On development seeds 210–257, ordinary evasive play won 11 of 48
  Torment runs. Combining counters and a defensive Knell won 43.
  Cutting the counter refund to a quarter second still yielded 45 wins.
  Kept the larger refund so a successful dash feels useful.
- On the same 48 seeds faster shots and a smaller reflection radius gave
  39 wins with counters and the Knell, and 11 for ordinary evasive play.
  On 52 more development seeds, 460–511, the tighter settings on Vigil
  left the slower apprentice with nine wins.
- The release keeps the more generous 48-pixel reflection radius and
  slower shots on Vigil. Torment uses a 36-pixel radius, faster shots,
  six HP at dawn instead of nine, and a marked six-shot burst when an
  elite dies. The attack schedule and Knell controls are the same on
  both difficulties. See [balance.js](../balance.js) for exact speeds.

## Release check

**These are scripted playthroughs. They do not predict human win rates.**
Every row uses the same 64 fresh seeds, 87301–87364, on each difficulty.
The 2,304 runs entered 18,002 nights. None reached the 160-second timeout.
After the last scheduled spawn, with any boss dead and at most four other
foes alive, the longest cleanup was ten seconds, rounded to the nearest
second. See the [per-night results](run-reports/v21-balance.json).

| Player | Vigil reached 5 | Reached 10 | Won | Torment reached 5 | Reached 10 | Won |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stand | 23 | 0 | 0 | 0 | 0 | 0 |
| beadle | 22 | 0 | 0 | 0 | 0 | 0 |
| casual | 54 | 5 | 0 | 13 | 0 | 0 |
| orbit | 64 | 19 | 8 | 43 | 0 | 0 |
| apprentice | 63 | 26 | 15 | 42 | 0 | 0 |
| pilgrim | 64 | 42 | 26 | 51 | 5 | 5 |
| kite | 64 | 63 | 57 | 62 | 31 | 23 |
| packs | 64 | 62 | 59 | 63 | 27 | 16 |
| knight | 64 | 56 | 44 | 53 | 6 | 4 |
| ranger | 63 | 61 | 60 | 60 | 22 | 13 |
| towers | 64 | 59 | 53 | 62 | 18 | 11 |
| fortify | 64 | 63 | 54 | 64 | 21 | 14 |
| roam | 64 | 60 | 55 | 51 | 19 | 14 |
| ringer | 64 | 64 | 61 | 62 | 36 | 24 |
| sentinel | 64 | 63 | 62 | 63 | 43 | 30 |
| duelist | 64 | 64 | 62 | 64 | 54 | 38 |
| patient | 64 | 64 | 64 | 64 | 53 | 38 |
| counter | 64 | 64 | 64 | 64 | 60 | 46 |

### What the tests say

- Deliberate movement matters. Neither standing player won. The slower
  player taking the rarest card won 15 Vigils without the Knell and 26
  with a simple rule for using it. Both reached the Abbot on nearly
  every Vigil.
- On Torment an occasional bell helped less than an informed dodge.
  The ordinary evasive profile won 23. Ringing at every chance won 24.
  Holding a charge for danger won 30. Reacting to shots and the Grasp
  without ever ringing won 38. Combining the two tools won 46.
- In that last group on Torment the median run used 21 Knells, scored
  23 counters, deflected 15 shots and severed 13 hands. The median
  Knell share of credited damage was 4%. Much of its value is defensive.
- The mixed evasive player took a median 5m24s of fighting to win Vigil
  and 5m30s to win Torment. With counters and the Knell those times were
  5m20s and 5m24s. Median incoming damage in the two Torment boss nights
  fell from 47 and 76 to 24 and 69. Each night includes only runs that
  reached it. The groups therefore differ, especially on Night 10.
- The fast counter player cleared every Vigil and had a median of zero
  damage on eight of its nights. That player reads exact positions six
  times per second. Torment provides the harder test for someone who
  has mastered the telegraphs. A crossbow-heavy build was particularly
  risky there without defensive cards. Small differences in wins on 64
  seeds are insufficient to rank similar strategies.

### How to read the players

All profiles pick one card, shop, place towers and use automatic targeting.
The default build weighs upgrades, healing and potential synergies.
Movement decisions normally occur every ten simulation ticks. Four profiles
marked *slower* reconsider every 17 ticks.

| Profile | Behavior |
| --- | --- |
| stand | Never moves or rings the Knell. |
| beadle | Stands still and rings when at least three enemies are alive. |
| casual | *Slower.* Circles, takes the rarest card and first blessing, buys packs, never dashes. |
| orbit | Circles without dashing. Uses the default build. |
| apprentice | *Slower.* Uses casual shopping, steers around nearby foes and blasts, dashes under pressure. |
| pilgrim | *Slower.* As apprentice, rings against four enemies or a boss. |
| kite | Default build with evasive movement and dashes. The basis for the rest of the table. |
| packs | Spends on drafts instead of paid tower upgrades. |
| knight | Favors weapons and spends on drafts. |
| ranger | Favors weapons with extra weight for a first Ward, Chalice or Candle. |
| towers | Prioritizes towers and overcharges. |
| fortify | Buys barricades. |
| roam | Pursues the golden brazier even in a crowd. |
| ringer | Rings whenever charged and a foe is present. |
| sentinel | Saves the Knell for nearby danger, bosses and late cleanup. |
| duelist | Also dashes in response to incoming shots and the last beat of the Grasp. Never rings. |
| patient | *Slower.* Combines the duelist's dash and the sentinel's Knell. |
| counter | Same decisions as patient at the normal interval. |

The profiles use legal eight-direction inputs. Even players that ignore a
warning can accidentally counter an attack. No script holds a pointer on
a particular target. Real players can direct each echo and make different
choices about which attacks to risk.

## Tuning rules

- Each night has an explicit composition, spawn window, health and hit
  damage. Boss health is set independently. Read [balance.js](../balance.js)
  for the numbers and [engine.js](../engine.js) for schedules and attacks.
- A run starts with one choice among three different Common damage towers.
  Later packs offer at least one weapon or damage tower. Capped equipment
  and unusable consumables drop out of the pool. Two packs without a Rare
  guarantee a Rare or better. From the third pack at one dawn onward,
  foil adds a rarity step.
- Paid packs start at 38 ash and rise by 16 per purchase. Upgrades cost
  18, 30, 46 and 66 ash. Copies and upgrades both cap at level 5. Damage
  towers add 32% of base power per level and 85% of the rarity bonus.
  A higher level doesn't also multiply attack speed. Each level 4 trait
  changes the tower's role.
- Simulation time freezes during shopping, reading and drafting. The
  golden flame pays once per night, untouched shards fade after 24 seconds,
  and dawn recovers half the value still on the ground, rounded up.
- Direct hits round once before subtracting HP. Continuous fire retains
  fractional damage. This keeps a displayed pair of 15s lethal against
  a 30 HP enemy while allowing a weak burn to tick 60 times a second.

## Reproduce

Use Node.js 20 or newer from the repository root. The release check used
Node.js 24.22.1. No npm packages are required for the simulation.

```sh
# Run one trace, then compare all profiles on the release seeds.
node tools/playsim.js 1 vigil kite 100 --json
node tools/sim.js 64 87301 --jobs=4

# Reproduce the JSON in the table's row order.
node tools/sim.js 64 87301 --jobs=6 \
  --profiles=stand,beadle,casual,orbit,apprentice,pilgrim,kite,packs,knight,ranger,towers,fortify,roam,ringer,sentinel,duelist,patient,counter \
  --json > /tmp/grimpack-v21.json

# Compare the two crossbow approaches and print per-night medians.
node tools/sim.js 64 87301 --profiles=knight,ranger --modes=torment --json

# Run a quick regression suite.
npm test
```

[The test player](../tools/bot.js) uses the same run commands, collision
engine and fixed 60 Hz updates as the game. Each profile starts from scratch.
The comparison command exits with a failing status and prints offending
seeds if a fight reaches the timeout. The browser has no such time limit.

The map, draft, omen, spawn and combat rolls are seeded separately from
visual effects. Retry links share starting conditions. Differences in
movement, buying extra packs and even small differences in floating-point
physics can change the outcome.
