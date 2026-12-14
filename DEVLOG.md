# GRIMPACK — devlog

Built in one sitting by Nova (Muse) for Mikkel: design → Nanoodle asset
generation → v1 → simulator-driven balance rounds → polish.

## Round 0 — Design (DESIGN.md)

Fusion picked: **booster packs × tower defense × arena survivors**. The pack
is the reward engine, not a menu: every build decision arrives as a pull.
Rarity uses the genre-standard loot colours and scales card numbers
(×1 / 1.5 / 2.3 / 3.4 / 5). A pity rule (third dry pack guarantees Rare+)
was designed in from the start — dry-pack frustration is the genre's #1
quit point. Name: GRIMPACK. Tagline: *Crack the seal. Raise your towers.
Survive the night.*

## Round 1 — Assets (Nanoodle → NanoGPT, $0.286 of $5)

Three multi-branch graphs (one text→image branch per asset, style-locked
prompts), model `meta/muse-image/text-to-image` at $0.011/image:
batch A actors (6), batch B scenes/objects (8), batch C card icons (12).
**26/26 generations usable, zero re-rolls** — the style lock (deep blacks,
bone white, dried-blood red, hellfire orange, no text) held across every
batch. Originals were 1600²; shipped as resized JPEGs (1.7 MB total).
Manifest: `assets/ASSETS.md`.

## Round 2 — v1 build + simulator

First playable: full loop (title → build → pack ceremony → wave → … →
Abbot at 5, Vesper at 10, win/lose screens), tower placement/move, ash
economy, WebAudio synth SFX.

`tools/sim.js` Monte-Carlos the pack economy (rarity + kind rolls, card
effects, tower DPS with placement uptime, 0.62 targeting/kite inefficiency)
against each wave's total HP. **First sim run exposed a broken curve:**
waves 1–4 at 6–8× margin (sleepy), wave 9 a wall (0.83 median margin),
wave 10 impossible (0.24) — boss HP used the compounding wave scale
(×25 by night 10). Fixes:

- Bosses got their own gentle scale (×(1 + 0.10·(w−1))) and hand-set HP
  (Abbot 2,400, Vesper 8,500): a DPS check, not a sponge wall.
- Wave HP growth was compounding count ×1.30 **and** HP ×1.33 = ×1.73/wave —
  no pack economy outruns that. Retuned to count ×1.22, HP ×1.22 (≈×1.49/wave
  total), matched against measured pack-driven DPS growth (≈×1.25–1.35/wave
  once the ash economy's extra packs are counted — the sim originally didn't
  model extra-pack purchases, which are the intended late-game catch-up).

Final sim (600 runs): no walls anywhere; Night 5 Abbot is the first real
check (p25 margin 2.10 in the model's generous units — aura/pierce uptime
assumptions flatter the player); Night 10 is the tightest (p25 1.24, median
1.61) — winnable on median luck, with consumables and candles as slack.
Early nights sit at high margins by design: they're the power fantasy that
teaches movement while the build assembles.

## Round 3 — Feel & polish

- Spawning reworked from a metronome queue to **burst knots** (2–5 enemies
  at one edge point): swarms read as pressure, stragglers don't.
- Enemy separation steering so knots don't collapse into one sprite.
- Pack ceremony: cards auto-flip on a stagger if you just watch (no dead
  air), flip chime rises in pitch with rarity.
- Grave Bell aura ring + toll ripple, Widow's Ward ring on the player,
  burn-ground glow, hit flash, screen shake on boss death and player hurt,
  damage numbers (crits in gold), boss health bar, wave banners.
- Verified with two real-browser smoke-test passes on the live GitHub Pages
  build: title → vigil → pack (cards flipped, rarities correct, pity/stats
  text right) → collect → Grimmoire/Chronicle updated → tower chip →
  placement with range preview → Night 1 with movement, ash vacuum
  (0 → 5 ashes), 22/22 slain, "Night 1 Survived", next pack awarded.
  Zero console errors. The one soft spot — the Grave Bell's aura was hard
  to *see* working in still frames — got a visibility buff (brighter aura
  disc + toll ripple) in the final commit.

## Known limits (honest list)

- The simulator models the power curve, not contact pressure; fine difficulty
  still rests on enemy speed/density choices playtested by hand.
- No touch controls; keyboard + mouse required.
- Towers can't be sold or demolished — placement is a commitment, on purpose.
- Twin Seal's per-bolt penalty in-game (×0.92/pull) is slightly kinder than
  the sim's (0.88^(proj−1)); kept, it feels better and the finale stays tight.

## v2 — IMPACT pass (2026-11-10, expanded budget)
Mikkel: "nothing should feel lame, everything should have impact... backgrounds
and graphics should impact gameplay... high depth, unexpected interactions."
- The arena art is gameplay now: 8 pillars block bolts (placement preview warns
  "PILLARS BLIND THIS SPOT"), the ritual circle consecrates towers (+30% dmg)
  and quickens the knight (+15% fire rate inside), 4 corner braziers burn the
  dead, blood decals persist where things died.
- Night Omens (6): Blood Moon, Silent Night, Ember Storm, Thin Veil, Pack
  Rats, Still Air — rolled a night ahead so builds can plan around them.
- 6 synergies: Thermal Shock, Kindled Bolts, Resonance, Storm Twins, The
  Widow's Thorns, Sanguine Font — shown in the Grimmoire when live.
- Pack depth: per-card trade (25 ash reroll), 3rd pack in a vigil is FOIL
  (+1 rarity on everything), Gilded Seal fattens the next pack.
- Enemies scheme back: plague bearers explode (both directions — chain them),
  brutes wind up and CHARGE, wraiths flicker untargetable and LUNGE, cultists
  drum nearby dead faster, elites ("Anointed") spawn at 4% and die rich.
- Pressure systems: THE NIGHT DEEPENS every 20s (+4% speed/+3% bite per stack)
  kills the kite-forever exploit; from Night 4 the dead sometimes rise in a
  RING around you. Spawn windows compressed (×0.55, ×0.45 late), count growth
  1.22→1.27, sustain trimmed (font 1.6→1.3, chalice regen 0.35→0.25).
- New content: Gallows Tree + Blood Font towers, Plague Bearer, Abbot gets his
  own portrait, 5 new cards (Gravechill, Storm Sigil, Thornmail, Martyr's
  Brand, Gilded Seal) — 23 cards total. Dash (Space/Shift), Torment difficulty,
  best-vigil records, touch movement, hit-stop, kill-streak Rampage bonuses,
  and a generated dirge loop (Stable Audio 3, $0.024).
- Fixed a v2-rewrite bug found by the playsim: spawn pacing read a
  non-existent spec.interval (waves would have stalled after one knot) —
  now derived from waveSpec.duration. Level scaling unified on the canonical
  compounding ×1.45/level from sim.js; tower cap reads PACK.maxFieldTowers.
- Balance method v2: tools/playsim.js — a bot plays full spatial runs
  (kiting, dashing, real LoS placement, omens, synergies) vs the aggregate
  sim.js (kept as the pessimistic bound). Final: bot/mastered Vigil 100% wins
  but ~93 HP taken per run (max 683 — some runs are wars); bot Torment 86%,
  deaths clustered exactly at the Abbot (N5) and Vesper (N10) gates, winners
  ending at 86% HP. Human-first-run Vigil is the real difficulty; Torment is
  the sweat mode. Nanoodle total for the game: $0.420 of the $5 budget.

## v3 — the "it feels dead" pass (2026-11-10, Mikkel's playtest notes)
His five charges: no animation; black boxes on sprites; no choices; no
consequences; sit-in-center-and-win. Answers:
- Sprites alpha-keyed properly (edge flood-fill from the border, baked warm
  rim outline, slight lift) → assets/spr/*.webp; no more black tiles, and
  canvas contact shadows ground everything.
- Procedural animation everywhere: enemies bob/squash/tilt by gait, wraiths
  hover, brutes crouch before charging, attackers pop on hit, THE DEAD FALL
  (corpse topple → sink → blood decal), towers recoil and the bell swings,
  the knight bobs, leans, and stretches mid-dash; ambient embers drift.
- THE TITHE: every morning after Night 1 the cathedral demands a choice of
  three offerings (of 8) — every one a boon with a price (Bar the Doors trades
  tomorrow's free pack for a slower night; Blood the Circle pays 15 HP for a
  doubled consecration; Open the Crypts pays in elites…). Begin is gated:
  first click arms, so the choice is never skipped by accident. Skipping is
  allowed and is itself the neutral choice.
- Anti-camping: stand still 3.5s in a wave and grief ROOTS you (-45% fire
  rate, +25% damage taken) until you've moved 130px. Ash shards gutter out
  after 25s and the dawn vacuum now only recovers half — collection is a
  mid-wave verb again.
- Balance re-verified with playsim (bot takes no tithes, never roots): 96%
  bot wins, deaths at N10 — the new pressure is aimed at passive human play,
  which the bot never does.

## v3 verification notes (2026-11-10 late)
- The v3.1 verification round was polluted by the test browser's HTTP cache
  (it ran v3.0 code and reported v3.1 features missing). Fix shipped: core
  assets are cache-busted in index.html (?v=NN, bump per release).
- Corpse mystery, resolved by instrumentation: pushes == kills exactly and
  the corpse array aged correctly, yet screenshot review saw no bodies. A
  magenta-marker build proved positions/timing right; a 2.6x test build
  proved the rotated bodies render beautifully — at 1x (54px, dark on dark)
  they were simply below screenshot legibility. Shipped at 1.5x / 2.6s.
- Lesson: screenshot agents have limited acuity for small dark motion;
  verify mechanics with counters, verify look with scale, let the human
  judge motion in motion.

## v4 — Mikkel's second playtest (2026-11-10 late)
Five more notes, five answers:
- "Rooted is weird" — REMOVED entirely. Anti-camping is now diegetic: ring
  spawns rise around the player from Night 2 (was Night 4), and the deepening
  clock never stops. The map and the dead punish stillness, not a debuff.
- "The main character is transparent" — the v1 hero art was literally a
  watercolor ghost. New hero generated (+$0.011): a solid plate-armored
  knight, crimson cloak, glowing crossbow. Keying lesson: luminance flood-
  fill eats dark COLORED cloth (crimson shadow reads as black); the fix was
  keying on max-channel (true background is neutral AND near-zero).
- "Up/down scroll the page" — arrow keys + space now preventDefault.
- "Enemies aren't hard at first" — Night 1: 30 enemies (was 22) arriving in
  ~14s (was ~21s), cultists shooting from the first night, husks faster.
  Playsim: Vigil bot 98% → 90%, median damage taken 54 → 91 HP.
- "The map does nothing" — braziers: dps 11 → 16, radius 74 → 84, and they
  now visibly flare when the dead enter their light. The circle feeds the
  knight too (+20% damage inside it) and consecration rose 1.30 → 1.45 —
  placement and positioning are real decisions with visible numbers.
Total Nanoodle spend: $0.431 of $5.

## v5 — THE FLOOR IS THE GAME (2026-11-10 late)
Mikkel: "the map should really matter… impassible things, places enemies can
hide, pathfinding, placeable barriers… everything interconnects… and the
audio — use nano-gpt and make it good."
- The cathedral is now a 25x21 tile floor (balance.js MAP): 38 wall tiles
  (impassable, block bolts and sight), 6 rubble piles (impassable until
  smashed — bolts fly over), 32 grave-fog tiles.
- Enemies navigate by a BFS flow-field toward the knight, refreshed ~3x/s;
  when their way is blocked they chew through rubble and barricades (brutes
  are siege engines, 2.5x blocker damage). Wraiths ignore the floor entirely.
- GRAVE-FOG hides: towers and the knight's auto-fire cannot target anything
  inside it; cultists cannot see a knight standing in it; brazier light burns
  fog off nearby; anything bursting OUT of fog gets an ambush (speed +35%,
  first bite +50%). All you see of the hidden is two red eyes in the mist.
- BARRICADES: 15 ash, bought in build phase, placed on the floor (max 8).
  They block movement, bolts and sight; enemies path around or chew through
  (130 HP); the knight vaults his own at 55% speed. Plague-bearer explosions
  crack them (and clear rubble) — every system touches every other.
- Cultists finally shoot (they never actually did before v5 — the v4 release
  note claiming otherwise was wrong): they hold at range and fire bolts,
  unless the fog hides their target.
- AUDIO: all 14 sound effects are now real NanoGPT/Stable Audio generations
  (trimmed from 22s renders to their event windows), plus a new richer dirge.
  The WebAudio synth remains as a fallback understudy. v5 gen spend: $0.391.
Total Nanoodle spend: $0.822 of $5.

## v6 — PHYSICS (2026-11-10 late)
Mikkel: "physics should matter and be real… interactions, graphics, all tied
to behaviour." GRIMPACK now runs on momentum:
- Every body has mass (husk 1, brute 3.4, bosses 7-9). Steering proposes a
  desired velocity; velocity relaxes toward it at a mass-dependent grip —
  light things dart, heavy things lumber and cannot be turned.
- Bolts carry momentum: knockback scales with damage/mass; pierce shots lose
  velocity inside heavy bodies (a bolt stops in a brute). Gallows rounds
  launch husks. Fling anything into a wall at speed: SLAM damage + stagger.
  Bodies shove bodies — hard collisions stagger both (bowling).
- Brutes that charge into stone CRASH: stagger, self-damage, the blocker
  (rubble/barricade) takes 45. The knight is shoved by hits — a charging
  brute knocks him 470px/s — but consecrated ground anchors him (half
  knockback in the circle). Dashing shoulder-checks the dead aside.
- Corpses are bodies: they inherit the killing blow's momentum, slide with
  friction, spin, and smear blood along their slide. Plague explosions fling
  the living AND the dead — chain a bearer into a pack and the blast bowls it.
- Fixes from the v5 verification: fog is now properly visible (denser heart,
  drifting wisps, an upper veil); spawns can no longer land inside walls;
  embedded bodies eject cleanly; a stuck-failsafe unwedges stragglers;
  cultist bolts are unmistakably violet and their first shot comes sooner.

## v6.2 — the phantom-wall bug (found by verification, fixed same night)
Three verification runs reported "invisible stragglers": waves stalling for
minutes with enemies alive but nowhere on screen. Root cause: tile collision
treated out-of-grid tiles as walls (charAt returns '#' off-grid), so enemies
spawning 30px outside the arena were embedded in phantom wall tiles and the
new embedded-ejection kept pushing them OUT — hovering off-screen, immortal
and unreachable. Fix: collision skips off-grid tiles entirely, plus a hard
position clamp. Verified after the fix: Night 1 completes standing still in
19 seconds, spawns streaming from all four edges; Night 2 in 25 seconds.
Lesson: every "it stalls" report was real. The testers were right all along.

## v7 — THE CATHEDRAL PRESENTS ITSELF (presentation overhaul)
Mikkel: menu needs help; HUD key hints that appear then dissolve, wrong and
strange; point at open packs obviously; show what items DO and where they
land; music is a short loop. Also found while in there: the v5 tile grid
(36px, 900x756) never matched the actual 960x640 stage — the bottom three
rows lived below the canvas. The floor is rebuilt at 40px tiles, 24x16:
32 walls, 8 rubble, 28 fog, symmetric, fully connected, centered on the
real ritual circle (480,312).
- MENU: full-screen title — candle-flickering GRIMPACK wordmark over slow-
  zooming key art, floating pack, three plain how-to rows, rite cards.
- KEY HINTS: at Night 1 the arrow caps SLAM into the bottom-right with a
  dust burst, breathe, twitch wrong, grow a black drip — then fracture into
  sliding slices and ash. SPACE-DASH cap beneath. Gone by ~4.7s.
- PACK HAND: a skeletal hand (new art) creeps in from the panel edge and
  jabs at the pack button whenever a pack is openable; the button breathes;
  a label whispers "a pack waits. the dead insist."
- BOONS MADE VISIBLE: "The Knight, As Modified" — a live stats bar (DMG /
  RATE / BOLTS / CRIT / SPEED / MEND); on Collect, each card physically
  flies to where it applies (buffs -> stats bar, towers -> hand) and lands
  with the stat chip pulsing blood-red; in-arena, a beam of light hits the
  knight with floating text naming the exact effect ("Hellfire Rounds:
  +12 bolt damage").
- MUSIC: three generated tracks rotate by moment with crossfades — sparse
  bell-and-cello dread for title/build, the dirge for battle, drums-and-
  choir for boss nights. No more single 22s loop.
v7 spend $0.0587 (hand $0.011 + two music tracks $0.0477); cumulative
$0.881 of $5.

## v8 — THE RITUAL (Mikkel's playtest notes, screenshot in hand)
1. CIRCLE: the two rim-shrine walls inside the ritual circle are GONE —
   nothing impassable stands in the circle. And the circle now explains
   itself: step in and the rim flares gold, a halo rings the knight, a
   callout names it ("CONSECRATED — +45% DAMAGE · THE GROUND HOLDS YOU"),
   and the stats bar's ⛪ chip lights. (The omen preview also said +30%
   for a +45% effect — a stale lie, fixed.)
2. PANEL: THE TITHE IS DEAD. In its place, a DAWN REWARD: survive a
   night and the cathedral pays its debts — pick 1 of 3, all upside, no
   prices (heal, ash, a free pack, cheaper packs, blood liturgy...). The
   begin-blocking "offering" gate is gone; the panel reads top-down as a
   checklist now.
3. PACKS ARE A RITUAL, AND A THEFT: the sealed pack is huge and it
   BREATHES ("it breathes. tear the seal."). Tearing it shakes the foil
   apart; three cards rise in a fan and flip one by one; then the demand
   appears — CHOOSE ONE. THE REST BURN. Whispers start under the modal.
   Click your card: it flares gold and flies to where it applies; the
   other two ignite, char black, and crumble to embers. You walk away
   stronger and slightly worse. Packs grant ONE card now (the choice is
   the power: best of three, aimed at your build). The old 25-ash trade
   buttons are gone — choosing replaced them.

## v9 — ONE PANEL, NOTHING MOVES (Mikkel: "whats with the css. and it
keeps moving where things are up and down.")
He was right on both counts. The sidebar was eight versions of CSS in a
trenchcoat: the base theme (warm brown/gold) fighting a purple theme left
over from v3 (tithe options, stat chips), boxes inside boxes, and the
barricade button wearing NO styles at all — a raw white browser button.
And the jumping had a specific cause: the pack hand's whisper label sat
in normal flow with a 30px margin, so every time your ashes crossed the
pack price the whole panel breathed up and down by ~48px; stat chips
re-wrapped as their text changed; the reward box landed mid-panel at
dawn and shoved the Begin button away.
- ONE system: the aside is a single panel; sections are hairline-divided
  rows, no nested boxes; one button family (dark stone, gold hover);
  the purple is purged; the barricade button is dressed like the rest.
- NOTHING MOVES: the dawn reward is now a dock over the arena's lower
  edge (a presentation moment, not a landslide in the panel); the pack
  whisper is absolutely positioned in reserved space under the button;
  the stats are a fixed 3x2 grid with the consecration chip on its own
  permanent row; the tower shelf and phase text hold reserved heights.
  Values change. Layout doesn't.

## v9.1 — the pack itself was still wearing its black box (Mikkel's
screenshot). The booster-pack art is a product shot on pure black; it
showed as a black square in the button, the title, and the ritual modal.
Keyed like everything else — spr-pack.webp, transparent, flame intact.
And the skeletal hand: my v9 aside had overflow:hidden, which guillotined
the hand at the panel edge, and it hung too high (over the phase text).
Overflow released; the hand now sits at the button's mid-height with its
fingertip landing on the button's left edge, jabbing into it.
v9.2: the title-screen pack still showed a black slab — box-shadow paints
the element's rectangle, not the art's silhouette. On keyed art the
shadow must be filter: drop-shadow, which follows the alpha shape.
Applied to the title pack and the ritual modal's sealed pack.
v9.3: still a slab — the real culprit was in the IMAGE: the photo's glow
halo (dark pixels just above the keying threshold) survived as an opaque
dark ring hugging the pack; invisible on the dark button, obvious on the
title's mottled backdrop. Re-keyed with a soft alpha ramp: anything
edge-connected and dark fades out by darkness (0 at near-black, full at
the trim line), so the glow now melts into whatever is behind it.

## v10 — THE RIP (Mikkel: "turn it into an animated svg using a nanoodle
workflow... you should be able to actually rip open the pack and it
should feel hefty. like a weird foil that is unnerving in how it opens.")
Built through a Nanoodle graph (graphs/batch-g-packrip.noodle-graph.json,
$0.0587): a long close-mic foil tear, a short crinkle, and a photograph of
a torn silver foil sheet — keyed and used as the pack's inner lining.
The sealed pack is now an inline SVG: the keyed pack art is clipped into
a flap and a body along a jagged tear line that starts at the art's own
torn corner. You grab the corner (pulsing marker) and PULL. The tear has
stick-slip physics: five catches where the foil refuses, strains (the
flap bends, creak-ticks sound), then snaps through with a crinkle, a
shake, and flying foil flecks. The opening widens over a dark cavity and
the torn-foil lining, ember glow leaking out, the flap's torn edge
whitening — until the final give: the flap rips clean off and spins
away, the full tear sound lands, and the cards rise. A plain click still
works (an auto-rip through the same catches) for the clickers.
Spend: $0.940 of $5 cumulative.

## v11 — THE RIP, REBUILT (Mikkel: "animation is weird. not quite
unnerving. needs much more attention.")
He was right: v10's flap swung on one pivot like a cardboard lid, and
the whole seam opened at once. Real foil fails at a point and the
failure TRAVELS. v11 rebuilds the tear as a traveling front:
- 8 seam segments torn in order from the grabbed corner to the hinge.
  Each segment's drag budget differs: the first resists longest (dread),
  the middle over the seal is heaviest, the last third goes eagerly —
  the pack gives up.
- Every segment stalls before it pops: drag builds strain, the un-torn
  seam ahead of the front whitens under stress, creak-ticks sound, then
  the segment snaps with a crinkle, flecks, a shake, and a glow flash.
- Geometry is rebuilt per frame: the flap PEELS (lift graded along the
  seam, hinge corner last), creases streak across it as it crumples, it
  darkens as it bends away from the light; the body side curls down;
  the gap between them is foil lining over a black cavity, lit by a
  flickering ember glow that burns hottest at the active tear point.
- Dragging itself has texture now: micro-crinkles every ~16px of pull.
- The final give flutters — the flap tumbles with a decaying wobble
  instead of spinning cleanly away.

## v12 — THE TEAR, RENDERED (Mikkel on v11: "ehh its not great also
still a bit strange.")
Diagnosis, honestly: the SVG rig hit its ceiling. The flap was the same
flat illustration under a moving clip window — the texture never truly
deformed, and eyes catch that. So the mechanism changed: a Nanoodle
graph (batch-h, Seedance image-to-video from the pack art, two prompt
variants, $0.24) rendered the tear as film — real foil physics, silver
underside, curl, a fragment that breaks free. The "resistance" cut won.
Interaction kept and mapped onto the film: dragging SCRUBS the video
through the same stall/pop resistance model — stalls hold the frame
while the pack visibly strains (scale/tilt, creak-ticks), pops lurch it
forward with crinkle and flecks; the final give lets the clip play out
in realtime into the card ritual. The SVG rig remains as a fallback if
the video can't load. Spend: $1.18 of $5 cumulative.

## v13 — CARDS, BORN FROM THE PACK (Mikkel: "the items need to be the
right size (cutoff atm) and look like cards. the cards should come out
of the pack. animation cool")
- Sizing: cards were fixed 210x320 in a row that overflowed smaller
  windows and clipped. Now width min(196px, 27.5vw) with a true card
  aspect (63:88), the modal scrolls, and the whole stage scales under
  560px. Name is a single-line nameplate (ellipsis, never wrapped off
  the card); the blurb clamps at 3 lines.
- Faces rebuilt as CARDS: rarity gem, framed art window with a rarity
  border, a raised nameplate banner across the art, type line, an inset
  stat box, and a permanent sheen gradient.
- Emergence: the torn pack no longer vanishes — it shrinks into a husk
  above, and each card flies out of its mouth (measured live from the
  pack's rect) arcing into its fan slot, flipping as it lands. On the
  choice, the husk smoulders out with the burning cards.

## v15 — DEATH IS A SCENE (Mikkel: "the death animation needs to be
fluid. it needs to really grip and unnerve and really feel the horror")
Before: hp hit 0 and the end screen simply appeared over four synth
tones. Now a ~4.1s directed sequence (state "dying", click skips after
1.2s):
- Time dilates: bolts hang in the air (0.1x) while the DEAD keep
  shambling at 38% speed — time does not hold them. They gather at the
  body and stop at arm's length.
- The fall is staged on the sprite: 0.55s trembling stagger, a kneel
  (squash + slump toward the killing side), then an ease-in topple with
  a dust burst and a low toll on landing.
- A blood pool spreads in overlapping ellipses under the body.
- The soul rises as a pale spiral wisp (1.5-3.0s) — then is SNATCHED
  straight back down (velocities rewritten mid-flight, dark burst,
  noise burst, shake).
- 26 watcher eye-pairs open staggered in the dark beyond a tightening
  vignette iris; after 2.2s they GROW — closing in. Letterbox bars ease
  in. The music sags (playbackRate 0.5) as it fades.
- Three heartbeats, slowing (0.2 / 1.15 / 2.3s), then none. The end
  screen now fades in over 1.1s instead of popping.

## v16 — A REAL PHYSICS ENGINE, A NEW CATHEDRAL EVERY VIGIL
(Mikkel: "the enemies path finding and the map need iteration. like
its pretty boring atm. put it into a physics engine make it legit
interesting")
- Matter.js 0.19 vendored into the repo (assets/matter.min.js, MIT).
  Steering still proposes a velocity from the flow field; the engine
  disposes: enemies are rigid bodies with true mass (wraith 0.55 ->
  Vesper 9), the knight is a heavy body the crowd presses against,
  walls/rubble/barricades/towers are statics. The hand-rolled jostle
  loop and tile collision are gone — replaced by collision solving.
- What the engine buys: crowds COMPRESS and queue at doorways instead
  of sliding through each other; brutes plough lanes through husks;
  bolt knockback chains through a pack by momentum; wall SLAMS and
  brute crashes and boss-rubble smashing now come from real
  collisionStart impact speeds; corpses are debris bodies for their
  first 1.5s (kicked, spun, smeared), then freeze into the floor.
- Pathfinding iteration: wraiths are sensor-ghosts (they cross walls,
  as before) and now FLANK — their heading bends toward the knight's
  sides until dive range. The stuck failsafe teleports bodies too.
- The map is GENERATED per Vigil (3 archetypes: colonnades, cloister
  ring, broken-cross chapels): north/south door walls with two-tile
  doors, rubble choking some doors, fog banks in the outer dark. The
  consecrated circle is cleared through every layout (breaching the
  cloister ring where the light touches), braziers get alcoves, and a
  layout only ships if BFS proves every floor tile can reach the
  circle — otherwise it regenerates, with the old hand map as fallback.
- The death scene rides the engine now (slowed stepping, body shove).
  Also fixed a silent v15 bug found by grep, not by tests: the dying
  gather read e.spd (undefined — the field is e.speed), so enemies
  farther than 42px from the corpse were NaN-vanishing instead of
  gathering. The close ones froze in place, which is all the testers
  ever saw. Fields verified against balance.js this time.

## v16.1 (2026-11-11) — trap fix + firmer crowds
- Removed the space-to-begin trap: the keydown handler started the next
  night when a space press landed just after a night ended. Nights now
  begin ONLY from the Begin button (verified by test: 3 space presses on
  a build screen, no start). Space/Shift in-wave remains dash.
- Bodies firmer: radius 0.85r -> 0.92r, solver iterations up,
  frictionAir 0.012 -> 0.02; dash impulse 330 -> 520, bolt knockback
  0.030 -> 0.042.

## v16.2 (2026-11-11) — the invisible corpses
- Second dedicated corpse hunt came back negative again: ~180 kills,
  25-frame capture covering 33 kills, ZERO fallen sprites seen — only
  blood decals. With v16's sweep that's ~380 kills, no corpse ever
  seen, while the code reads correct top to bottom (creation in
  damageEnemy, physics sync, render loop). Code-reading has had its
  chances; this build INTRUMENTS instead.
- Corpses now render ABOVE the living (moved after the player in the
  draw order) in a dark blood pool, live 5s (physics body 2.5s), so
  crowd/fog occlusion is off the table.
- ?debug=1 turns on a canvas HUD (state, kills, corpses live/spawned/
  maxLive, dash timers) and a bright green ring around every corpse.
  Next verification reads the HUD: live=0 while kills climb means
  creation/retention is broken; live>0 with rings but no visible body
  means the sprite draw itself is broken.
- Dash input hardened: Space accepted via e.key " ", e.key "Space",
  or e.code "Space" (the test harness sends the named key; a human
  keyboard sends " " — both work now).
- Still open: one test run stalled on Night 3 after game.js was opened
  in a second tab (time frozen, banner repeating) — unconfirmed as a
  game bug; watch for it in clean single-tab runs.

## v16.3 (2026-11-11) — the failsafe was dead: a shared field
- The v16.2 debug run SOLVED the corpse mystery by instrumenting it:
  spawned == kills at every reading (30/30), up to 8 live at once, and
  the tester saw the fallen sprites inside their debug rings, in blood
  pools. Corpses render now (drawn above the crowd, 5s life). Whatever
  the old occlusion/lifetime combination was doing, it is gone.
- The same run caught a worse bug: Night 1 stalled 85s on ONE elite
  wedged at the east edge — steering pushing, physics holding, night
  unable to end. Root cause found in the code, and it is embarrassing:
  the stuck failsafe shared e.markT with the Gallows Tree's mark. The
  mark counts markT DOWN at the top of the enemy loop; the failsafe
  counted it UP in the same iteration. Net change ~zero, forever: the
  failsafe could never reach its 2.2s trigger, and gallows marks never
  expired either. This is the same wave-tail stall reported in v5 and
  v6 and "fixed" twice — the fixes edited a timer that could not run.
  Lesson, again: verify a mechanism fires, not just that it exists.
- Fix: the failsafe now owns stuckT/stuckX/stuckY. Window is 4s of
  <12px displacement (long enough that a door queue shuffling forward
  does not trip it), accelerating to 1.5s when <=3 enemies remain and
  the spawn queue is empty — the wave tail, where stalls actually hurt.
  Cultists are covered too when beyond their firing range (in range,
  standing still is their job). Gallows marks expire again (4s).
- Also: the wraith flanker read `dp` outside the block that declares
  it — hoisted to one dpE per enemy per frame. And dashT no longer
  drifts negative in the debug HUD.
- Verification (2026-11-11): the first v16.3 test run silently played
  a CACHED v16.2 (same browser profile, ~6 min gap, page URL not
  cache-busted — the HUD had no maxStuck field, which exposed it).
  Lesson: verification dispatches cache-bust the PAGE url and gate on
  a build-specific HUD string before playing. The gated retest passed
  the gate and confirmed the mechanism: maxStuck climbs steadily for
  bunched enemies (0.5 -> 3.8 peak across five nights, never past the
  4.0s window — the timer runs, evaluates, resets). Zero night-tail
  stalls across both runs (worst tail: 9 enemies in ~11s), versus the
  85s single-enemy stall on v16.2. No rescue teleport was witnessed —
  no wedge-away case recurred; the gallows mark's ~4s expiry is
  consistent with observations (marked sets turn over) but was not
  frame-timed. Corpses and dash re-verified clean in both runs.

## v17 (2026-11-11) — the dead move wrong; projectiles are comets
Mikkel: "the enemies and projectiles need some help. iterate on them.
again. unnerving."
- Enemies no longer glide at constant speed. A per-type gait pulse
  (brutes haul at 1.5Hz, husks drag at 3Hz, cultists drift) drives
  deep stalls and hard surges — average pace re-based so the night is
  not quietly easier. Wraiths keep their smooth glide on purpose:
  the contrast is the horror. The half-dead slow down and LEAK —
  dotted blood trails behind wounded enemies (also free information:
  you can see what your towers have been chewing on).
- Twitches: every enemy spasms briefly every few seconds (render
  jitter + rotation snap), and its eyes flare when it does.
- Eyes that watch: two ember pupils per enemy, coloured by type,
  positioned toward the knight — they track you as you move. In fog
  they were already all you could see; now they are always there.
- Cultists telegraph: the ✦ above the head swells and glows violet
  in the last half-second before a hex bolt leaves. A tell, and a
  little ritual you learn to dread.
- Projectiles rebuilt as comets: every bolt drags a tapering,
  fading trail behind a lit head. Pyre embers now ARC under gravity
  and trail smoke; gallows spikes fly as glowing darts; frost leaves
  a cold wake; impacts burst in their kind's colour.
- Enemy hex bolts wobble sideways as they come and pulse as they
  breathe, with violet afterimages — straight lines were too honest
  for something a cultist threw at you.

## v17.1 (2026-11-11) — v17 was too faint, and one bug was not
- Verification of v17: only the cultist swell confirmed. Eyes sat on
  the ribcage at 1.9px (invisible), trails drew as the same thin lines
  they replaced (7 frames of trail at bolt speed IS a 70px line),
  leak drops were 4px at 0.20 alpha on a dark floor, and the lurch
  hid inside crowd jams. Everything got bigger, brighter, deeper.
- THE ✦ BUG: a cultist whose shot is blocked (no line of sight, out
  of range, knight in fog) never reset fireT — it ran negative
  forever, and the charge glyph scaled with (0.5 - fireT): unbounded.
  One tester frame caught a ~200px star. Fixed three ways: fireT
  retries at 0.45s when the shot is not there, the charge is clamped
  0..1, and the swell is capped — the telegraph is now a violet ring
  that closes around the cultist as the shot comes.
- Eyes moved to each sprite's skull-line (per-type offsets), 2.7px
  (3.4 for brutes/bosses), glowing, wraiths get dark sockets so the
  pale pupils read on a pale wisp. Lurch deepened: near-stop troughs
  (x0.14) and lunging surges (x2.7), slower cycle, and the body
  slumps/stretches with the pulse so the gait shows in the silhouette,
  not just the speed. Leak drops doubled in size and opacity. Comet
  trails shortened and fattened (alpha .52, width to 5.6), heads
  enlarged with real glow, spike darts lengthened. Hex bolts slowed
  (245 -> 215) and thickened (r6 -> r7) so a human eye — or a camera —
  can actually catch one.

## v17.2 (2026-11-11) — calibrated from the art, gait as theatre
- v17.1 verification: the cultist fix held (modest ✦, ring present,
  hex orb seen), and paired pupils were caught on ONE elite — but the
  lurch still read as "mild unevenness," leaks pooled invisibly, and
  the comet still photographed as a line. Diagnosis this time came
  from READING THE SPRITES: the husk/brute/abbot/vesper art already
  bakes in small glowing eyes; the wraith and cultist wear empty
  black hoods; the plague mask has ONE dark eye-hole. My floating
  pupils fought the art instead of amplifying it, and the wraith's
  sat on its glowing chest (oy -0.55 vs the hood void at -1.22).
- Eyes now anchor per sprite to the measured face (offsets in the
  EYE table, in radii, from the baked features): they sit ON the
  art's eyes and feed them light; hoods get floating eyes in the
  void; the plague mask gets a single sick glow in its eye-hole.
- Gait rebuilt as a three-beat cycle — crouch (x0.22, body slumped
  to 0.86) -> lunge (x2.55, stretched to 1.10) -> shamble — so a
  still frame can show the posture, not just the velocity. Twitches
  now hitch the gait (x0.25 while one fires) and come twice as often.
- Leak drops are displacement-gated: one drop per ~15px travelled,
  so the trail is a spaced dotted line by construction.
- Comet, third attempt: two-pass trail (9.5px halo at 0.15 alpha +
  bright tapering core), 4-point trail, head radius 6.4 with a 3px
  white core. Cultist ring got a faint full circle under the sweep
  so the sweep has something to be compared against.

## v17.3 (2026-11-11) — measure, don't guess
- v17.2 verification: husk eyes CONFIRMED on the skull, comet head
  (10-12px, white core) and halo CONFIRMED, cultist faint ring
  CONFIRMED, no bugs. Still unproven by stills: the crouch-lunge
  (tracked enemies averaged ~15px/s against a 64px/s spec — either
  the gait is being damped somewhere or the test tab's clock is),
  twitches, leak. Three screenshot rounds cannot settle a velocity
  question, so the DEBUG HUD now prints the nearest enemy's real
  speed and gait phase (line 4: near/spd/gait/hp) — numbers, then
  conclusions.
- Leak: the 50% HP threshold was a sliver (a husk's second bolt
  kills it — it is never alive-and-wounded for long). Raised to
  72%, and the drops are now fresh-blood bright (172,28,34 at 0.42)
  against the dark dried splats.
- Cultist eyes brightened to near-white violet (#e6ccff, r 3.0);
  brute pupils separated (they merged into one dot). Comet trail
  shortened to 3 points so a stream of bolts segments into comets
  instead of fusing into one beam.

## v17.4 (2026-11-11) — one light in the hood
- v17.3's instrumented run SETTLED the gait question with 32 HUD
  readings: crouch 10-18 px/s, shamble 44-58, lunge 70-171 (clean
  husk 141, cultist 171), wraiths exempt and smooth at 124-128.
  The lurch fires and swings real velocity ~10x; the earlier
  "15 px/s" tracking was trough-sampling in crowds and slows.
  Leak CONFIRMED in crops (bright dotted trails behind the wounded).
- Cultist eyes were the last holdout: two crops showed one faint
  smudge. The geometry is unforgiving — the hood void is ~5px wide
  at sprite scale, so two 3px pupils 3.6px apart are one blob by
  construction. Cultist and wraith now get a SINGLE hood-glow:
  bigger, brighter, more blur. Something looking out of the dark
  with one light is the honest read at this scale — and creepier.

## v18 (2026-11-11) — THE FALL: enemies die now
Mikkel's playtest: "the enemies get bigger when they die, dont have
death animation and its a bit comical instead of unsettling."
He was literally right, in code: the corpse draw used c.s * 1.5 —
the dead rendered 50% BIGGER than the living — and the swap to a
corpse was instant, same frame as the killing blow, with a tip-over.
- New dying phase (dyingFx, ~0.85s; brutes 1.05s, bosses 1.5s):
  the blow jerks the body backward, then a SPASM — rotation snaps
  and jitter while the eyes FLARE — then the COLLAPSE: squash down
  to 0.58 height, tip to its side, sink 7px, darken 38%. The blood
  pool SPREADS during the fall instead of appearing full-size.
- The eyes die last: lit through the spasm and most of the fold,
  dark only when the collapse is nearly done.
- Settles into the corpse system SMALLER than life (x0.94, folded
  at sy 0.60, final tip held), with ONE post-mortem jerk about a
  half-second after settling. Kill burst trimmed 10 -> 7 particles
  (less confetti). Wraiths unravel (extra fade) as they fold.
- Every kill in the game routes through this now — bolts, towers,
  DoT, thorns, plague chain-deaths included.
Deploy note: GitHub Pages builds errored/stalled all afternoon
(v68 never deployed; live site still serves v67). v69 supersedes.

## v19 (2026-11-11) — the small hours: circle + barricades rethought
Mikkel: "the barricades need rethought. also the circle is so
visually loud and its not really adding to gameplay."
CIRCLE. It was a 450px-wide pulsing red-and-gold target painted
over half the arena, paying a flat buff for standing in most of
the map. Now: a sanctum of r118 — a place you CHOOSE to hold.
Etched, not glowing: a dark groove in the stone, a bone hairline,
twelve rune ticks that wake only while the knight stands inside.
And it finally has a verb: every time the night deepens (20s),
the circle WANES — 7px of holy ground eaten, floor 74, rim
flaring red once as it goes. The buffs stay (+45% towers, the
knight fed, knockback halved) but the ground they stand on is
literally running out. Buff text unchanged; spawn still inside.
BARRICADES. Were build-phase-only HP sponges that — worst of
all — blocked your OWN bolts (rubble never did). Now:
- Bolts fly over them, like rubble. Bodies stop; fire doesn't.
- Placeable MID-NIGHT (button lives during the wave, ghost
  preview too, enemy-occupied tiles refused): a combat verb,
  not a dawn chore. Cost 15 -> 12.
- THORNBACK: spiked with consecrated iron — chewing one returns
  25% of every bite to the biter.
- Damage you can read: they lean and slump as HP falls.
- Death with a tail: a smashed barricade leaves WRECKAGE for
  3.5s that slows the dead 45% as they pick through it.

## v19.1 (2026-11-11) — the target was in the floorboards
The v19 verification found it: assets/arena.jpg itself had a giant
WHITE painted target (three concentric rings + crosshairs, ~440px)
baked into the floor art at centre. The coded ring could whisper;
the JPEG still shouted. Fixed at the source: a luminance-gated
crush (only the bright paint, cracks/stone untouched) ground the
rings down to a worn ghost scar — measured: ring-band p75
luminance 100 -> 44 vs floor p75 24. Old file kept as arena.jpg;
the game loads arena-v19.jpg (cache-bust by name). The dead
circle stays in the stone as a scar. The live one is small,
etched, and earned.

## v20 (2026-12-12) — The second chorus

The most revealing playtest was the knight who stood still. With good
shopping, that knight could win a third of the old test runs. The knight
who dodged could spend two minutes on the last night alone.

- Every night has its own composition and rhythm. Gates mark incoming
  enemies, charges commit to their lanes and a brute that hits stone
  stuns itself. The Abbot teaches you to read the floor. At half health
  Vesper calls four bells that fire in sequence from the aisles.
- A dash cuts through a crowd and clears hostile shots. Once per night
  a golden brazier calls from the edge. Reach it for a blast, 12 ash
  and another dash to get home. The circle brightens while you're
  placing a tower and wanes every 12 seconds in combat.
- The founding pack offers three different ways to fight. Take one.
  Later drafts preview timing, range, upgrades and synergies. A fourth
  level changes what a tower can do. Barricades catch hostile shots
  and leave wreckage. Sealing an aisle gives the dead something to break.
- No more healing by waiting at dawn. Pick a blessing with the next
  omen in view, inspect the Grimoire mid-draft, and review a failed
  build before retrying the same seed. Added quick packs, reduced
  motion, touch steering and aiming, keyboard placement, separate
  volume controls and automatic pause on focus loss.
- The test players now use the same 60 Hz combat engine and Matter.js
  bodies as the browser. The [balance notes](docs/BALANCE.md) cover
  11 play styles across both modes, including the failed runs.

## v21 (2026-12-12) — Choir of Teeth

The first Grasp reaches for the knight twelve seconds into the first
night. You have two seconds to decide. Step aside and it will tear
through its own side. Dash through the turquoise rim on the last beat
and you cut it off. When two hands lock on in the later nights, the
second lands one beat after the first.

- The Knell repels the closest enemies on the button press. Three bells
  answer on the beat. You can steer each one separately. Picking up ash
  and cutting through monsters refill the bell. A counter returns half
  a second of dash recovery. A dash through incoming fire sends the
  shots back toward the dead.
- The [score](docs/SOUND.md) follows a 120 BPM pulse. The ten nights
  have different progressions. The music listens to the crowd around
  the knight, wounds, incoming spells and the two bosses. Cold steel,
  monster voices and a distant bell answer the player. The synthesis
  tools and the pinned source list for 43 recordings are in
  [tools/sound](tools/sound).
- [New paintings](docs/ART.md) cover the nave, the cast, the moving
  knight, the grasping hands, the title and both endings. The knight
  recoils and crumples, the dead lunge out of their gates and something
  watches from the floor when health runs low. Soften horror effects
  and Reduce motion are separate settings.
- The HUD marks the beat, the turquoise counter window and the next
  aisle to ring during Vesper's second chorus. The Grimoire and the
  results screen count Knells, counters, reflections and severed hands.
  Returning from pause accepts a dodge immediately.
- On [64 new seeds](docs/BALANCE.md), the evasive player won 23 Torment
  runs. Adding deliberate counters brought that to 38. Combining those
  counters with the Knell reached 46. The stationary players won none.
  All 2,304 scripted runs ended in a victory or a defeat.

### v21.0.1 — The first few seconds

On slower connections, the cover, the playable floor and the cast now
get first use of the connection. Begin still works while the cover is
loading. The pack starts fetching its card faces while the seal is intact.
Engraved symbols stand in for missing pictures. The choices, prices and
combat rules stay the same.

### v21.1.0 — Iron and bone

Grimpack has its old cover, scarred paving and armored grave-knight
back. The old cutouts lost some of the darkest paint from the figures.
Tracing the original paintings kept the Abbot’s black vestments, the
gaps between the Husk’s ribs and Vesper’s hanging chains. The six towers
now use the pictures on their cards.

The [moving parts](paint.js) include the knight’s boots and cloak, the
Abbot’s staff and bell, and Vesper’s arms. A second exposure on load
gives metal the same gleam in browsers without canvas filters. Small
marks on the floor catch the beat. The Grasp rakes red grooves in the
stone and opens an eye where the hand will close.

The warnings use the same collision boundaries and timing. Combat,
shop prices, seeded runs and the live score are unchanged.

## v22 (2026-12-12) — The tower trials

The crooked walls in the Choir put the first thief out of reach of most
chains from the center. The Colonnade leaves those angles open. All four
floor plans have different approaches and perches. Read the numbers at
the gates, follow the red arrows, and look for the gold path to a fire.
The floor shows which routes a proposed tower can reach. In barricade
mode, gold studs show where a new chain can cross the thief’s path.

The knight can race the thief while the towers hold a column or keep
fighting and let the defense protect the fire. The Grimoire now saves
the opening formation and results for each night. Look back at a defense
before deciding which tower to move. Losing the fourth fire ends the
vigil. Keeping every one through Vesper earns an Unbroken win.

The [new trailer](https://mikkel.github.io/grimpack/trailer/) plays four
Torment runs in the game’s own renderer with the live score and the
combat interface intact. The old paintings share the stonework with
the new gates, buttresses, perches and thief. Both bosses throw an
expanding wave of fire. Cover casts a visible shadow where you can wait
for the wave to pass.

The [balance study](docs/BALANCE.md) includes a search with ParticleGAN
and a matched test of 21 strategies over 2,688 campaigns. The strongest
player in validation came from the fresh random candidates. On Torment
it won 61 of 64 games, including 30 Unbroken. With the same player
building only near the center, those figures fell to 47 and four.
[Compare their towers](https://mikkel.github.io/grimpack/strategy/)
or start on one of the same 64 seeds.

## v23 (2026-12-12) — The hunt

The dead practiced against [particle6](docs/HUNT.md), the knight that
came out of the ParticleGAN branch of the v22 player search. A small
network learned to predict its movement from what the monsters could
see. We then ran full campaigns to decide when to surround the knight,
lead an attack, guard the thief or hold off for a second strike.

A promising kill in the third night turned out to be a knight stuck
against a corner. We fixed two ways the test player could get stuck
and kept the original as a separate opponent. From there, the pack
had to fight both. Kills against the knight that could turn through
a tight gap counted twice in final selection.

The winner was another ParticleGAN proposal, `particle15`. A particularly
close fight in the Cloister hinged on a cultist changing its aim by
8.4°. [Watch the cast at quarter speed](https://mikkel.github.io/grimpack/hunt/#hex).
In the lower fight we gave that one cast its original aim, then let
the knight and the pack react to the change.

On 320 independent Torment seeds, the hunters dealt 17% more damage
per minute against the mobile knight than Classic did. The knight
still won 318 times. Against the original controller the hunters
dealt 8% more damage per minute. They scored one more kill than Classic
in each comparison. The [3,840-game study](docs/HUNT.md#results-on-new-seeds)
found no clear increase in kill rate.

[Watch the hunt](https://mikkel.github.io/grimpack/hunt/). The two
games share a seed. Each knight is free to move and draft differently.
Switch between them, step through a night or pin the pack's prediction
and see where the knight actually went. The [Torment trials](https://mikkel.github.io/grimpack/hunt/#trials)
include all four cathedrals. Every seed has a link to play it yourself.
The spectator uses the same angle and distance calculations as the
training games. On one test seed, browser rounding alone had changed
which way a fight ended.

Copper fangs mark a flanker. Gold fangs mark a guard. The dead can
learn which way you sidestep across an attack. The Grimoire counts
their attempts to use it against you. Open **Settings** on the title
screen for **Classic monsters**. The tower comparisons and trailer
still launch the original encounters.

## v24 (2026-12-13) — The Bell Road

The knight leaves the cathedral. Four braziers come along. There are
still ten nights and one free pack every dawn. Now you can stand at
the fork, look through two very different doorways and decide which
company you want to face again under the Abbot’s hammer.

Two painted regions hold 21 places. The tower line travels with you.
Build in the water at Drowned Parish, then see how well that same
line works among the furnaces. Read the red lanes and the gold trail.
Cut the cord when a company binds your best tower. Ring early and give
up the blessing to fight both companies before the boss can raise them
as elites. Seven bells, seven blessings and a mixture have different
endings. Each place you clear gives up a line in the Book of the Living.

The game's [eighteen ParticleGAN networks](docs/ROAD.md#what-actually-runs)
use the original served weights in the browser. A V17 prior and
generator draw candidate floors. Seventeen routed E22 models help
select the ground, plan a raid, read a defense, choose a card, aim a
shot and more. [Freeze a decision](https://mikkel.github.io/grimpack/road/?seed=7385029&mode=torment&net=opportunity&decision=1)
and see why the Gallows Tree picked a Husk. The [live check](docs/run-reports/v24-live.json)
compares the game in three browsers and Node with the ParticleGAN
forwards in PyTorch.

A simple question guided the [balance experiments](docs/ROAD_BALANCE.md).
Could a different choice have saved this particular night? We played
both sites with both timings from 986 forks. Sometimes the bell was
the only way through on one road and fatal on the other. On 911 Vigil
floors we tried changing one post, running to the fire ourselves or
both. On 257 of them either one was enough.

Try those choices yourself. Play a fork through the boss, race
[the Ashen Double](https://mikkel.github.io/grimpack/?race=1&mode=vigil&seed=6910011),
or watch two defenses [side by side](https://mikkel.github.io/grimpack/compare/).
After a loss, move one tower and watch your past self fight again.
Ask the Double to find an escape. If it can get to dawn, take control
at the moment it turned. Try it with [seven health and a hammer coming
down](https://mikkel.github.io/grimpack/?escape=bridge).

The new [trailer](https://mikkel.github.io/grimpack/trailer/) follows
one Torment run. Pause at any of the five chapters to step into that
fight or choose the road yourself. The [single cathedral](https://mikkel.github.io/grimpack/?journey=0)
and the [original hunt](https://mikkel.github.io/grimpack/hunt/) are
still playable.

## v24.0.1 (2026-12-13) — Nightfall and dawn

The arena moves into place as the planning marks fade. The first
enemies wait until the view settles. A dash pressed during the move
still fires when the fight begins.

At dawn, loose coals fly to the knight as the ash counter climbs.
You keep half the loose ash, rounded up, plus 5 for a flawless night.
The map shows the payout beside your balance even if you skip the
tally, use reduced motion or reload during the count.

## v24.0.2 (2026-12-13) — The last hit

The knight finishes the last step or dash, shots fade in flight and
the last enemy falls before the dawn bell rings. A tap or dash during
that last hit can no longer skip the tally. Once the continue prompt
appears, a fresh press fades the arena into the map. The game prepares
the next roads after the fade so the last strike plays without a hitch.

Reduced motion now holds the result on the board with the full ash
total. The game still saves the reward on the winning hit.

## v24.0.3 (2026-12-13) — Refresh the game files

Some visits to the public site received empty scripts even though the
download reported success. This release gives browsers fresh URLs for
the game and its workers. The last-hit timing and saved runs are unchanged.

## v24.0.4 (2026-12-13) — Break the seal

Tap, click, drag or press Space or Enter to tear the foil. The cards
rise out of the wrapper, fan out and turn over to a rising chord. The
seal lights up behind the highest Rare, Epic or Legendary as it turns
last. It keeps its original place in the hand and its number key.

The opening works while the paintings load. Esc or Skip reveals the
same hand immediately. Quick packs and Reduce motion still skip the
animation. The price, odds and rewards are unchanged.

## v24.0.5 (2026-12-14) — The road to the pack

The knight walks into Cinder Gate as the map opens. Choose a stage
to see its road light up. When you commit, the knight follows that
road and the gate fades into the sealed pack.

Quick packs now skips only the pack. If either animation is off, a
button on the title screen turns it back on without changing combat
motion. New visits follow the device’s motion preference until you
choose a setting. The game keeps existing choices and saved runs.

## v24.1.0 (2026-12-14) — Choose your flame

Map travel and pack openings start on, including for returning players.
Each has a switch in Settings. Old Quick packs and reduced motion choices
no longer skip these scenes. Combat keeps its own motion preference.

Try four flame colors and three speeds in the animated preview. Auto-open
can start the tear for you. Choose harp, bells or choir for the reveal,
or mute the packs while keeping battle sounds. None of these choices
change the draw, the price or the pace of combat.

## v24.1.1 (2026-12-14) — Color the flame inside the seal

Use an SVG color filter for the flame on the wrapper and in the settings
preview. Check the rendered pixels in each browser so a matching glow
cannot hide an untinted flame.

## v25.0.0 (2026-12-14) — Ashglass

Choose Play Ashglass on the title screen or open [The Turn](https://mikkel.github.io/grimpack/play/).
The knight turns while the first enemies wait. Move to take control or
ring the bell to pull ten sections of armor away from the figure inside.
The armor keeps turning through shots, steps and changes of direction.

The [gallery](https://mikkel.github.io/grimpack/ashglass/) and the game
draw the same Nanoodle cuts. Ashglass keeps separate saves on both
difficulties. Existing Bell Road journeys still open from the main menu.

## v25.1.0 (2026-12-14) — The southwest fire

**Begin the Vigil** takes the same grave-knight from the title to the road,
through the first pack and into the fight. The camera keeps all four fires
and your towers in view. His steps follow your movement. The helmet tracks
his target even while he retreats. Only the gallery lets you spin the armor
or take it apart by hand.

[Watch the first rescue](https://mikkel.github.io/grimpack/ashglass/turn.html).
The knight dashes across the Grasp. The fingers part where he crosses the
lane. He rings the Knell and aims at the thief. A gold seam goes dark with
each echo. The third saves the southwest fire.

The Bell Road keeps its existing saves. Classic art remains available at
[`?art=classic`](https://mikkel.github.io/grimpack/?art=classic).
Old `/play` bookmarks lead to the regular menu.

## v25.1.1 (2026-12-14) — The crossbow

The grave-knight carries a chipped iron and ivory crossbow from the
threshold to the battlefield. Watch the first gate open. He lifts both
hands, turns his visor toward the movement and fires from the raised bow.
The next turn leaves the first bolt in flight. The wrist, sleeve and
shoulder share the same depth as the rest of the armor.

The timing, target selection, damage and existing saves are unchanged.
