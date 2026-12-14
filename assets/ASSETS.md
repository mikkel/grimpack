# Asset manifest

The [art notes](../docs/ART.md) map the original paintings to the current
game and explain how each figure moves. They also list the additional
Choir of Teeth illustrations. For instruments, effects and recording
credits, see the [sound notes](../docs/SOUND.md).

## Ashglass · The Drowned Nave

The [art guide and run ledger](../docs/ASHGLASS.md) cover the [painted casts,
enamel ramps and settings](ashglass/). The [graphs](../graphs/ashglass/)
use Nanoodle with NanoGPT, Seedream, Muse and Idol. The original toll and
underwater room sound use Stable Audio 3. The [local tools](../tools/ashglass/)
project the edited views onto the models, cut the geometry, trim the audio
and register the four hand poses. Four painted GLBs and the divided
bell are available for production. The [gallery](../ashglass/) and
[live fight](../index.html?art=ashglass&fight=knell&impact=1&layers=1)
project the same compressed `.agz` geometry. The first pass uses 120
cuts. The fine volumes and four hand poses have 240. The live knight
uses the fine volumes when motion and data settings allow. `company-play.agz`
and `company.agz` contain the shallow reliefs. `anchors.json` stores the
mask and lantern pins. `company.webp` also supplies the masonry pieces.
The [art sheet](ashglass/art-sheet.png) uses the same renderer and the
bundled Cinzel and Source Sans 3 fonts. The [25-second film](ashglass/the-drowned-nave.mp4)
renders from the stacks and two recordings.

The [crossbow](../ashglass/crossbow.mjs) is an original procedural
accessory. The game registers the sleeves in each Nanoodle stride and
reposes them around the bow. The iron, ivory and wax use the cast's
36-color palette and share the armor's depth buffer. The gallery keeps
the original casts available for inspection.

The [fight comparison](../ashglass/fights.html) keeps the earlier
`vigil.webp` sheet for reference. `pressure.webp` holds fallback poses.
`ripple.webp` uses a height field with the nave as its light source.
The A and B movies in `ashglass/fights/` are paired renders of the same
game inputs. [Layers in motion](ashglass/fights/layers.mp4) alternates
between the actual Turn and Split controls at 30 poses per second and
the same fights at the original 60 ticks per second. The compressed `takes.agz` stores
the generated starting positions and controls for the four handoffs.
Run `npm run art:fights` with Chromium for Playwright, FFmpeg and the original
Ashglass assets to rebuild the poses, recording, movies and stills locally.

The [first night comparison](../ashglass/#campaign) pairs the earlier
`night-before` take with `night` in MP4 and WebM. Each includes thirteen
seconds of the campaign HUD and in-game audio. Run `npm run art:night`
to capture the current game from the same key presses and refresh its poster.
[The rescue](../ashglass/turn.html) records seed 255 from the title screen
through a counter and three aimed echoes. Run `npm run art:turn` to capture
the 20-second film with its original game audio.

Successful calls cost $3.17274 across both editions. Two failed Tripo
jobs reported $0.30 each, for $3.77274 including attempts before any refunds. No key is used in play.

## The Bell Road

The [campaign artwork](road/) was made for Grimpack with OpenAI image
generation. These are WebP exports. The [art notes](../docs/ART.md)
show which paintings appear on each road.

- `cover`, `valley` and `ascent` are the title view and the two map plates.
- `gate`, `fen`, `kiln`, `tomb`, `wood`, `abbey`, `ice`, `rust`, `spire` and
  `heart` are grounds. The game builds the actual walls and paths.
- `frieze-a`, `frieze-b`, `frieze-s`, `frieze-u` and `frieze-v` hold
  architectural details. `reliquaries` holds nine ruins and `sigils`
  holds four painted circles for the terrain.
- `lastbells` holds two endings. `folio` holds the illuminated book and its last page.
- `wayfarers` holds the knight, the flame thief, the Abbot and Vesper.
  See the [atlas](../road/atlas.js) and [timetable](../road/timetable.css).

## Crossing the aisles

The [new sheet](choir/crossing.webp) contains the flame thief, a gate,
a buttress and a tower perch. It was made for Grimpack with OpenAI image
generation and compressed as a 768×768 transparent WebP. The cuts and
lighting are in [crossing.js](../crossing.js). The gameplay trailer
and [its poster](../trailer/grasp.png) are game captures.

## Original Nanoodle and NanoGPT artwork

The following images were generated live through Nanoodle workflow graphs
(`graphs/` in this repo) calling NanoGPT's `meta/muse-image/text-to-image`
model, then resized/recompressed locally (no other editing). Prompts are in
`tools/build_graphs.py`.

| File | Subject | Model | Cost |
|---|---|---|---|
| hero.jpg | The grave-knight (player) | meta/muse-image/text-to-image | $0.011 |
| husk.jpg | Husk (skeleton) | meta/muse-image/text-to-image | $0.011 |
| cultist.jpg | Cultist | meta/muse-image/text-to-image | $0.011 |
| wraith.jpg | Wraith | meta/muse-image/text-to-image | $0.011 |
| brute.jpg | Brute (gargoyle) | meta/muse-image/text-to-image | $0.011 |
| boss.jpg | Vesper, Mother of Bells (boss) | meta/muse-image/text-to-image | $0.011 |
| arena.jpg | Cathedral arena floor (top-down) | meta/muse-image/text-to-image | $0.011 |
| pack.jpg | Sealed booster pack | meta/muse-image/text-to-image | $0.011 |
| card-back.jpg | Card back | meta/muse-image/text-to-image | $0.011 |
| tower-bone.jpg | Bone Spire tower | meta/muse-image/text-to-image | $0.011 |
| tower-bell.jpg | Grave Bell tower | meta/muse-image/text-to-image | $0.011 |
| tower-pyre.jpg | Soul Pyre tower | meta/muse-image/text-to-image | $0.011 |
| tower-frost.jpg | Frost Obelisk tower | meta/muse-image/text-to-image | $0.011 |
| title-art.jpg | Title key art | meta/muse-image/text-to-image | $0.011 |

Plus 12 card icons (batch C, `icon-*.jpg`: flaming bolt, twin bolts, war drum,
piercing spike, executioner's axe, boots, chalice, lodestone, ward shield,
blood vial, wrath flask, saint's candle) at $0.011 each = $0.132.

**Runs:** batch A (actors, 6 images) $0.066; batch B (scenes/objects,
8 images) $0.088; batch C (icons, 12 images) $0.132.
**Total Nanoodle spend: $0.286 of the $5.00 budget.** All 26 generations were
usable — no re-rolls needed. Per-node costs are the API-reported figures from
each run's `report.json` (cost_exact: true).

Sound is synthesized in-browser with WebAudio (no audio files, no spend).

## Batch D (v2 expansion, 2026-11-10)
| file | subject | source |
|---|---|---|
| abbot.jpg | The Abbot (proper portrait, replaces cultist reuse) | graph batch-d, node i1 |
| plague.jpg | Plague Bearer | batch-d i2 |
| tower-gallows.jpg | Gallows Tree tower (card art) | batch-d i3 |
| tower-font.jpg | Blood Font tower (card art) | batch-d i4 |
| icon-chill.jpg | Gravechill Rounds | batch-d i5 |
| icon-storm.jpg | Storm Sigil | batch-d i6 |
| icon-thorns.jpg | Thornmail Mantle | batch-d i7 |
| icon-brand.jpg | Martyr's Brand | batch-d i8 |
| icon-seal.jpg | Gilded Seal | batch-d i9 |
| dawn-art.jpg | victory / dawn art | batch-d i10 |
| dirge.mp3 | looping dirge (stable-audio-3/small/music, ~23s, 192kbps) | batch-d-music graph, node m1 — $0.0239 |
Batch D images: 10 × $0.011 = $0.110. Music: $0.024 (MiniMax Music 3 attempt
failed free — it demands lyrics despite the instrumental flag; Stable Audio
took the job). Running Nanoodle total for GRIMPACK: **$0.420** ($0.286 + $0.110
+ $0.024) of the $5 budget.

## v4 hero replacement (batch hero2, $0.011)
- spr/spr-hero.webp — solid plate-armored knight (the v1 hero was a wispy ink ghost; it read as transparent in-game). Keyed on max-channel flood fill.

## v5 (batch e, $0.391)
- terrain: wall.jpg (stone block tile), spr-rubble.webp, spr-barricade.webp (center-cross crop, keyed)
- audio: 14 SFX in assets/sfx/*.mp3 (Stable Audio, onset-trimmed) + assets/dirge2.mp3 (richer loop)
