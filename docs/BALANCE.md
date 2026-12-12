# Grimpack v20 playtest notes

The goal for Vigil is a forgiving start, a reason to move, and a final fight
that rewards choices made at dawn. Torment asks more of the player. It adds
a last volley to fallen elites and cuts dawn healing from 9 to 6 HP.

## What was going wrong

The two old simulators applied every card in a pack. In the browser you kept
one. The models also missed collisions, blocked shots and the time spent
chasing the last enemy. A strong theoretical build could still strand a
player in a long, nearly empty fight.

To check the starting point, a temporary test driver stepped the
[previous browser game](https://github.com/mikkel/grimpack/tree/4df14f94085bc81f446591957e194983a3f4bcad)
at 60 Hz with its bundled physics, one choice per pack, seeded randomness
and no waiting at dawn. A stationary player with deliberate shopping won
11 of 32 Vigils. The evasive player won 20, died in 3 and hit the 160-second
single-night cutoff in 9. Among that player's wins, the last night took
a median 114.5 seconds.

On the same development seed numbers (100–131), v20's stationary player
won 0 of 32 and the evasive player won 30. The latter's median winning Night
10 took 47 seconds. No night hit the cutoff. Treat this as a diagnostic
comparison. The map generator, encounter schedules, shopping decisions
and available maneuvers differ between versions.

## Release check

The comparison below uses seeds 72000–72063, separate from the development
seeds. Each row uses the same 64 seeds per mode. **The counts are results
for scripted players. They cannot predict human win rates.** A player can
read the warning lines, focus fire or save a dash for a dangerous shot.
These scripts do none of those three things.

| Player | Vigil reached 5 | Reached 10 | Won | Torment reached 5 | Reached 10 | Won |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stand | 33 | 1 | 0 | 1 | 0 | 0 |
| casual | 57 | 6 | 2 | 16 | 0 | 0 |
| orbit | 63 | 30 | 14 | 36 | 0 | 0 |
| apprentice | 62 | 37 | 22 | 39 | 4 | 0 |
| kite | 64 | 64 | 63 | 63 | 38 | 25 |
| packs | 64 | 64 | 60 | 64 | 31 | 20 |
| knight | 64 | 60 | 52 | 54 | 13 | 5 |
| ranger | 64 | 63 | 61 | 63 | 22 | 11 |
| towers | 64 | 64 | 61 | 64 | 27 | 18 |
| fortify | 64 | 64 | 61 | 64 | 33 | 25 |
| roam | 64 | 64 | 60 | 57 | 30 | 13 |

No night in the 1,408 runs hit the 160-second cutoff. Once all scheduled
spawns had arrived, any boss had died and four or fewer ordinary enemies remained,
the longest remaining fight was 9 seconds, rounded to the nearest second.

The mixed build (`kite`) took a median 5m23s of combat to win Vigil and
5m30s to win Torment. The two highest medians for incoming damage in Vigil
were on the boss nights. Median damage taken on Nights 5 and 10 was 20 and
53.5 respectively. The equivalent Torment figures were 53 and 87.5.
These per-night medians include all runs that reached that night. Later
nights therefore draw from a more successful group of players.

### How to read the players

- `stand` shops and places towers, then never moves.
- `casual` circles, takes the rarest card and first blessing, buys packs
  and never dashes. `apprentice` uses the same shopping rules, steers
  away from nearby foes and blasts, and dashes when pressed. Both
  reconsider movement every 17 ticks.
- `orbit` circles without dashing but weighs potential synergies, healing
  and upgrades. `kite` adds evasive movement and dashes. These and the
  remaining players reconsider movement every 10 ticks.
- `packs` buys drafts instead of paid tower upgrades. `knight` strongly
  favors weapons while doing the same. `ranger` still favors the crossbow
  but reserves more value for a first Ward, Chalice or Candle.
- `towers` prioritizes tower cards and overcharges. `fortify` buys
  barricades. `roam` pursues the golden brazier even in a crowd.

Motion alone won't save a weak draft. Among players using the same
evasive movement, the mixed build and fortifications did best in Torment.
The crossbow was viable there but risky without defensive cards. The
brazier was a useful option in Vigil. Going after every flame, regardless
of the crowd, cost wins on Torment. Differences of only a few wins on
64 seeds are too small to rank builds confidently.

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
node tools/sim.js 64 72000 --jobs=4

# Compare the two crossbow approaches and print per-night medians.
node tools/sim.js 64 72000 --profiles=knight,ranger --modes=torment --json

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
