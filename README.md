# GRIMPACK

**[Play Grimpack](https://mikkel.github.io/grimpack/)** · [Try seed 100](https://mikkel.github.io/grimpack/?seed=100&mode=vigil) · [Balance results](docs/BALANCE.md)

![Grimpack key art](assets/title-art.jpg)

*Crack the seal. Raise your towers. Survive the night.*

You are the last grave-knight in a ruined cathedral. Every dawn, tear open a
pack and **keep one card**. Build a ring of towers, turn your crossbow into
a storm of lightning, or go looking for the golden flame. The Abbot comes
on Night 5. Vesper, Mother of Bells, comes on Night 10. Kill every last
creature to see the sun rise.

## Your first vigil

1. **Take a tower.** The first pack always offers three different damage
   towers. Place one on clear stone inside the small gold ring for 30% more
   power. You can reposition towers for free between fights.
2. **Stay mobile.** Your crossbow fires automatically. Dodge the violet lines
   and step out of closing circles. Dash through enemies to hit them, evade
   damage and swat shots out of the air. The ring strengthens your crossbow
   but shrinks every 12 seconds.
3. **Watch for gold.** Once a night a trail leads to a distant brazier.
   Reach it in time to blast the horde, clear enemy shots, refresh your
   dash and earn 12 ash. It's fine to skip it if the way back looks bad.
4. **Spend your ash.** Gather drops before they fade. At dawn, half the ash
   still on the floor is swept up for you. Spend it on another pack, a
   tower upgrade or a barricade. You can hop over your own barricades and
   fire across them.
5. **Read tomorrow's omen.** Choose one dawn blessing, take your free pack
   and build at your own pace. Duplicate towers gain a level and keep the
   higher rarity. Each of the six towers gains a new ability at level 4.
   The Grimoire shows your build, incoming damage and all nine synergies.

Ten nights take roughly five to six minutes of fighting in the scripted
playtests. Take as long as you like between them. **Torment** adds tougher
foes and a parting volley from each fallen elite. The pink star shows the
six paths the shots will follow.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrows | Stick or drag on the arena |
| Focus fire | Hold the mouse over a foe | Touch a foe while using the stick |
| Dash | Space or Shift | Dash button |
| Open pack | F, then drag the corner, click or press Space | Tap the pack and tear or tap the seal |
| Take a card or blessing | Number key or click | Tap a choice |
| Select and place a tower | 1–6, then arrows and Enter, or click | Tap its slot, then the ground |
| Overcharge a tower | Select it and press U, or double-click it | Select it and tap Overcharge |
| Place a barricade | B, then click a tile | Tap Barricade and a tile |
| Inspect your build | G | Book icon or Review build |
| Pause or cancel placement | P to pause, Esc to cancel or pause | Pause or Cancel |
| Mute | M | Speaker icon or settings |

Turn on **Quick packs** to skip the opening animation. Settings also include
reduced motion and separate music and effects levels. Leaving the tab pauses
a fight. Settings and records stay in the browser. A reload ends an active run.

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
```

The browser test opens the local file by default. Set `GAME_URL` to test
an HTTP build, `SHOTS` to save screenshots and `BROWSER` to use an installed
Playwright Firefox or WebKit. The browser test plays through both endings
with accelerated combat and uses the ordinary controls for shopping and
placement. The [balance notes](docs/BALANCE.md) describe the test players
and how to reproduce the full comparison.

| File | Responsibility |
| --- | --- |
| [balance.js](balance.js) | Night budgets, enemies, omens, economy, cards and synergies |
| [cards.js](cards.js) | Drafting, eligibility, previews, stacking and effective stats |
| [engine.js](engine.js) | The 60 Hz run shared by the browser and test players |
| [cathedral.js](cathedral.js), [physics.js](physics.js) | Floor generation, visibility, routes and Matter.js bodies |
| [arena.js](arena.js), [pack.js](pack.js) | Arena rendering, attack warnings, pack tearing and card flips |
| [game.js](game.js), [index.html](index.html), [style.css](style.css) | Controls, sound, menus, HUD and local records |
| [tools](tools), [test](test) | Test players, simulations, browser checks, regression tests and art tools |
| [DESIGN.md](DESIGN.md), [DEVLOG.md](DEVLOG.md) | The original design and the history of the game |

## Credits and license

A game by Mikkel Garcia. [MIT license](LICENSE). The art and audio were
generated for Grimpack using [Nanoodle](https://nanoodle.com) and NanoGPT.
See the [workflow graphs](graphs/), [asset manifest](assets/ASSETS.md) and
[development log](DEVLOG.md) for the art, sound and animation work.

The game bundles [Matter.js](https://github.com/liabru/matter-js) under
the [MIT license](assets/matter-LICENSE.txt). Cinzel, Cinzel Decorative and Source Sans 3 are served
locally under the [SIL Open Font License](assets/fonts/).
