# GRIMPACK · Choir of Teeth

**[Play Grimpack](https://mikkel.github.io/grimpack/)** · [Watch the trailer](https://mikkel.github.io/grimpack/trailer/) · [Try seed 100](https://mikkel.github.io/grimpack/?seed=100&mode=vigil) · [Balance results](docs/BALANCE.md)

![The hooded grave-knight stands between the dead and a row of bone spires. A horned figure holds the bell overhead.](assets/title-art.jpg)

*Crack the seal. Raise your towers. Silence the bells.*

You are the last grave-knight in a ruined cathedral. Every dawn, tear open a
pack and **keep one card**. Build a ring of towers, turn your crossbow into
a storm of lightning, or go looking for the golden flame. The Abbot comes
on Night 5. Vesper, Mother of Bells, comes on Night 10. Kill every last
creature to see the sun rise.

**Listen for the breath in the walls.** A hand is about to reach across the
floor. Sidestep the red lane and let it rake through the horde. Or wait for
the turquoise edge, dash across and cut it off. If you're cornered, ring
the Knell. The first blow clears space immediately. Three bells answer on
the beat, and you can steer each strike.

## Your first vigil

1. **Take a tower.** The first pack always offers three different damage
   towers. Place one on clear stone inside the small gold ring for 30% more
   power. You can reposition towers for free between fights.
2. **Stay mobile.** Your crossbow fires automatically. Dodge the violet lines
   and step out of closing circles. Dash through enemies to hit them, evade
   damage and send shots back. A counter gives you half a second back on
   your dash. The ring strengthens your crossbow but shrinks every 12 seconds.
3. **Ring the Knell.** Start with one full charge. Press E, right-click the
   arena or tap Knell when an enemy appears. Nearby shots vanish. Hold your
   aim on a target for the next three strikes, or let them find the nearest
   visible foe. Gather ash, dash through monsters and counter attacks to
   recharge. Three gold marks under the knight mean it's full.
4. **Watch for gold.** Once a night a trail leads to a distant brazier.
   Reach it in time to blast the horde, clear enemy shots, refresh your
   dash and earn 12 ash. It's fine to skip it if the way back looks bad.
5. **Spend your ash.** Gather drops before they fade. At dawn, half the ash
   still on the floor is swept up for you. Spend it on another pack, a
   tower upgrade or a barricade. You can hop over your own barricades and
   fire across them.
6. **Read tomorrow's omen.** Choose one dawn blessing, take your free pack
   and build at your own pace. Duplicate towers gain a level and keep the
   higher rarity. Each of the six towers gains a new ability at level 4.
   The Grimoire shows your build, incoming damage and all nine synergies.

Ten nights take roughly five to six minutes of fighting in the scripted
playtests. Take as long as you like between them. **Torment** adds tougher
foes, faster shots, a tighter parry and a parting volley from each fallen
elite. The pink star shows the six paths the shots will follow.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrows | Stick or drag on the arena |
| Focus fire and steer echoes | Hold the left button over a foe | Touch a foe while using the stick |
| Dash | Space or Shift | Dash button |
| Ring the Knell | E or right-click the arena | Knell button |
| Open pack | F, then drag the corner, click or press Space | Tap the pack and tear or tap the seal |
| Take a card or blessing | Number key or click | Tap a choice |
| Select and place a tower | 1–6, then arrows and Enter, or click | Tap its slot, then the ground |
| Overcharge a tower | Select it and press U, or double-click it | Select it and tap Overcharge |
| Place a barricade | B, then click a tile | Tap Barricade and a tile |
| Inspect your build | G | Book icon or Review build |
| Pause or cancel placement | P to pause, Esc to cancel or pause | Pause or Cancel |
| Mute | M | Speaker icon or settings |

The game includes blood, sudden apparitions, screen shake and monster cries.
Use **Soften horror effects** for a quieter, less bloody cathedral and
**Reduce motion** to cut shake and fast animation. Both start on when your
device requests reduced motion. **Quick packs** skips the opening animation.
Music and effects have separate sliders. The warnings and beat markers
still work when muted. Leaving the tab pauses a fight. Settings and records
stay in the browser. A reload ends an active run.

Use **Records** to enter a seed, or **Copy seed link** after a run. The link
sets the cathedral, mode and random streams. Movement and decisions still
change what happens. Retry the seed to try a different build.

## Local play and development

Open `index.html` directly or serve this folder. No build step, account,
CDN or package install is needed to play.

```sh
git clone https://github.com/mikkel/grimpack.git
cd grimpack
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:8000/). With Node.js 20 or newer, the
following run without installing any packages.

```sh
npm test
node tools/playsim.js 4 vigil kite 100
node tools/sim.js 4 100 --profiles=stand,apprentice,kite --jobs=2
```

For the optional browser tests, install Playwright and its browser.

```sh
npm ci
npx playwright install chromium
npm run test:browser
npm run test:audio
```

The browser test opens the local file by default. Set `GAME_URL` to test
an HTTP build, `SHOTS` to save screenshots and `BROWSER` to use an installed
Playwright Firefox or WebKit. The browser test plays through both endings
with accelerated combat and uses the ordinary controls for shopping and
placement. The audio test checks the decoded output, bell timing, pause and
mute. The [balance notes](docs/BALANCE.md) describe the 18 test players
and how to reproduce the comparison.

For a release, use the version in `package.json` as the `?v=` value for
the top-level scripts and stylesheet in `index.html`. This keeps a
returning player's cached controls in step with the combat engine.

| File | Responsibility |
| --- | --- |
| [balance.js](balance.js) | Night budgets, enemies, omens, economy, cards and synergies |
| [cards.js](cards.js) | Drafting, eligibility, previews, stacking and effective stats |
| [engine.js](engine.js), [ritual.js](ritual.js) | The 60 Hz run, counters, Knell, Grasp and encounter timing |
| [cathedral.js](cathedral.js), [physics.js](physics.js) | Floor generation, visibility, routes and Matter.js bodies |
| [paint.js](paint.js), [arena.js](arena.js), [grasp.js](grasp.js), [impact.js](impact.js) | Painted creatures, attack warnings, motion and hit effects |
| [score.js](score.js), [audio.js](audio.js) | Score, sound design, scheduling and mixing |
| [game.js](game.js), [pack.js](pack.js), [index.html](index.html), [style.css](style.css) | Controls, pack tearing, menus, HUD and local records |
| [tools](tools), [test](test) | Test players, simulations, browser checks, regression tests and art tools |
| [DESIGN.md](DESIGN.md), [DEVLOG.md](DEVLOG.md) | The original design and the history of the game |

## Credits and license

A game by Mikkel Garcia. [MIT license](LICENSE). The original art and
audio used [Nanoodle](https://nanoodle.com) and NanoGPT. See the
[workflow graphs](graphs/), [asset manifest](assets/ASSETS.md) and
[development log](DEVLOG.md).

The [art notes](docs/ART.md) describe how the original paintings move in
combat. The Grasp, the apparitions of the choir and the ending scenes
use artwork made for Grimpack with OpenAI image generation.
The [score and sound effects](docs/SOUND.md) combine a new arrangement,
synthesized voices, the original effects and CC0 recordings from
Versilian Studios' VSCO 2 Community Edition and VCSL. The sound notes
include source credits and instructions for rebuilding both sound banks.

The game bundles [Matter.js](https://github.com/liabru/matter-js) under
the [MIT license](assets/matter-LICENSE.txt). Cinzel, Cinzel Decorative and Source Sans 3 are served
locally under the [SIL Open Font License](assets/fonts/).
