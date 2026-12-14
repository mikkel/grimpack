# Drawing Grimpack

[**Ashglass**](ASHGLASS.md) brings the drowned nave to the cast, the Grasp, the towers and all ten arenas. [Open the layers in a fight](../index.html?art=ashglass&fight=knell&impact=1&layers=1) or [check the hand against the original](../ashglass/compare.html#hand). [Turn the painted figures](../ashglass/) or [enter the first night](../index.html?art=ashglass&night=1) from a served copy.

The light on the knight’s visor, the three amber marks and the narrow dash
ring identify the player. Incoming shots carry a slit pupil. Loose ash
looks like a coal with one bright fleck. The red gouges of the Grasp turn
turquoise on the last beat. Their outer edge follows the same rounded
line that [the combat code](../ritual.js) tests.

## The Bell Road

![Looking up from the valley at the gates of the city](../assets/road/cover.webp)

The two maps are original paintings made for Grimpack with OpenAI image
generation. Neither has lettering or routes painted into the ground.
The [atlas](../road/atlas.js) lays the roads over the
[Cinder Vale](../assets/road/valley.webp) and the
[Ascent](../assets/road/ascent.webp). Look closely at a red thread.
A company at the far end of it will be at the bell if you pass them by.
As the knight climbs, the drawing remembers which way you came.

The fight takes place on a new floor with the same stone and weather.
Ten paintings supply its ground. Carved wall faces sit on exposed edges.
[Ruins](../assets/road/reliquaries.webp) stand in for clusters of stone.
The [renderer](../road/scenery.js) places those pieces against the actual
floor plan. The route preview, the battle and the replay use the same
geometry. A distant battlement is paint. A broken wall inside the gates
can cost the archer a shot.

| Place | Floor paintings |
| --- | --- |
| The Cinder Vale | [Gate](../assets/road/gate.webp) · [Fen](../assets/road/fen.webp) · [Kiln](../assets/road/kiln.webp) · [Tomb](../assets/road/tomb.webp) · [Wood](../assets/road/wood.webp) · [Abbey](../assets/road/abbey.webp) |
| The Ascent | [Ice](../assets/road/ice.webp) · [Rust](../assets/road/rust.webp) · [Spire](../assets/road/spire.webp) · [Tomb](../assets/road/tomb.webp) · [Wood](../assets/road/wood.webp) · [Heart](../assets/road/heart.webp) |

The [new artwork](../assets/road/) also includes the wall reliefs, the
traveling knight, painted sigils and figures for the timetable. The knight you
control, its towers and their enemies still come from the original cast.
Your shade uses that same travelling figure with its torch gone cold.
The steps it traces over the last floor are your own.

The [two new endings](../assets/road/lastbells.webp) are an original
diptych made with OpenAI image generation using the previous ending
painting as a visual reference. **The Silent Road** goes out into the
snow. **The Full Choir** takes place inside the helmet. The seven
decisions determine which panel you see. If you ring early and take a
blessing on the same journey, **The Last Hand** keeps the original
broken bell at dawn. Soften horror effects hides the choir painting.

[The Book of the Living](../assets/road/folio.webp) uses a second
original diptych made for Grimpack with OpenAI image generation.
The book loads the sheet only when you open it. Its lower half
illustrates the last page. The page numbers and the places you’ve
cleared are live buttons and text.

## Paintings in the game

The [original artwork](../assets/ASSETS.md) supplies the cover, stone,
the knight, the original enemies and the towers. The same illustration appears on a tower card
and on the floor after you play it.

| Subject | Source |
| --- | --- |
| Cover and floor | [Title](../assets/title-art.jpg) and [worn stone](../assets/arena-v19.jpg) |
| Grave-knight | [Armored figure](../assets/spr/spr-hero.webp) and [portrait](../assets/hero.jpg) |
| First ranks | [Husk](../assets/husk.jpg), [cultist](../assets/cultist.jpg), [wraith](../assets/wraith.jpg) |
| Heavy enemies | [Brute](../assets/brute.jpg) and [plague bearer](../assets/plague.jpg) |
| Bosses | [Abbot](../assets/abbot.jpg) and [Vesper](../assets/boss.jpg) |
| Towers | [Bone Spire](../assets/tower-bone.jpg), [Grave Bell](../assets/tower-bell.jpg), [Soul Pyre](../assets/tower-pyre.jpg), [Frost Obelisk](../assets/tower-frost.jpg), [Gallows Tree](../assets/tower-gallows.jpg), [Font](../assets/tower-font.jpg) |
| Walls and obstacles | [Stone](../assets/wall.jpg), [rubble](../assets/spr/spr-rubble.webp) and [barricades](../assets/spr/spr-barricade.webp) |

### Putting the paintings in motion

Black runs all the way from the background into the folds of a robe.
[The painter](../paint.js) clips to a traced outline so that removing the
background preserves those shadows. On load it lights the cutout, reduces
it in steps and separates the moving pieces at their pivots. A step lifts
the trailing foot. The Abbot’s bell swings from his moving staff. The
first glint of an attack and the last light in a fallen enemy’s eyes
travel with the body.

Outlines and pivots use source pixels. The knight is 512 pixels square,
the two bosses are 768 and each other monster and tower is 640. If you
replace a painting, check its outline and joints in `paint.js`, then
check its eye coordinates and size in [the arena](../arena.js).
The renderer can draw the game directly from a local folder without
reading pixels back from a canvas.

[The Grasp](../grasp.js) uses four poses from the hand sheet.
[The effects layer](../impact.js) draws the incoming boss behind the
fight, using a larger crop of the same painting. The choir appears
when health runs low. Blood follows the first point of contact as a body
slides. Six variations keep the stains from repeating in a crowd.

## Choir of Teeth illustrations

The following WebP illustrations were made for the game with OpenAI
image generation. Version 22 keeps the original grave-knight and painted
enemies from 21.1. It adds the flame thief and architecture to the
crypt, Grasp, choir and ending art. The nave appears beneath the build
panel. The alternate cover, cast and tower sheets from 21.0 are archived.

| Game file | Pixels | Contents |
| --- | ---: | --- |
| [vigil.webp](../assets/choir/vigil.webp) | 1672×941 | Cover, with the knight and Vesper on the right for a portrait crop. |
| [nave.webp](../assets/choir/nave.webp) | 1536×1024 | Nave and floor rose. The playable circle is drawn separately. |
| [congregation.webp](../assets/choir/congregation.webp) | 1152×576 | Knight, husk, cultist, wraith, brute, plague bearer, Abbot, Vesper. |
| [knight.webp](../assets/choir/knight.webp) | 736×368 | Four strides, shot, dash, invocation, kneel. |
| [assault.webp](../assets/choir/assault.webp) | 976×488 | Recoil for the knight and attack poses for each enemy in cast order. |
| [reliquary.webp](../assets/choir/reliquary.webp) | 768×384 | Spire, Grave Bell, pyre, obelisk, gallows, font, barricade and rubble. |
| [crypt.webp](../assets/choir/crypt.webp) | 736×368 | Masonry, tombs, votives, braziers, gates and the Knell. |
| [crossing.webp](../assets/choir/crossing.webp) | 768×768 | Flame thief, arched gate, buttress and elevated perch. |
| [grasp.webp](../assets/choir/grasp.webp) | 848×424 | Four stages of the hand reaching out of the cathedral. |
| [visions.webp](../assets/choir/visions.webp) | 1536×1024 | Choir, Abbot, Vesper and knight portraits. |
| [judgement.webp](../assets/choir/judgement.webp) | 1056×704 | Defeat in the top panel and dawn in the bottom panel. |

In **Settings → Game**, **Reduce combat motion**
cuts camera impulses, moving trails and the end-of-night hold. **Soften
horror effects** removes the spectral overlays, blood pools, reaching hand
image and staring eyes at death, and tones down vocal effects. The marked
floor attack remains playable with either option. The game uses the
system motion preference for both defaults on first use.

**Settings → Animations** controls stage travel and pack openings
independently. Both default to on. The flame color tints the route,
the knight’s torch, the wrapper and the sparks. Rarity colors stay
fixed so that a Rare card is recognizable with any flame.

## Generation prompts

Each entry records the prompt used to generate the corresponding source
illustration before conversion to WebP. The knight and assault sheets
used the original cast sheet as their visual reference. Reusing a prompt
can produce different results. Use the checked-in files for the exact art.

<details>
<summary>vigil.webp</summary>

```text
Use case: stylized-concept. Production horizontal 16:9 dark fantasy HORROR key art for an original action game. The most arresting and frightening hand-painted cover you could find on a vintage doom metal LP. High-end gothic oil with the incisive ink shapes of a graphic novel, expressive painted brushwork. Exquisite, haunted, dreadful, intimate, visceral, NOT glossy generic concept art. No writing whatsoever.
A massively tall and impossibly thin shrieking spectral abbess looms over a very small tarnished silver-armored, red-caped grave-knight on the steps of a ruined cathedral. She wears an ash-black nun's veil with a rim of torn ivory lace, a huge corroded brass disc halo pierced by a starburst of long iron nails. She has an unnaturally long porcelain-white mask with two pure black eye holes and an enormous open howling hole for a mouth, no nose. Six spindly ashen arms reach out from her mantle in terrible symmetry, clutching swinging bells dripping black ink. A congregation of frantic bony revenants, grasping wizened hands and staring ivory death masks is rising up out of the smoke around the knight. The knight, entirely seen from behind, a scarlet cloak whipping into the wind, faces her alone. His black slit silver helmet, pauldrons, brass crossbow, and long torn red cape are clear. Carved arches, churning soot and distant hanging gothic bells, thin rain of sparks. Ragged arch of pale backlight, a smear of blood-red sky behind her. Limited palette of pitch black, bone ash, clotted crimson, antique brass, hot vermilion fire reflected in the metal. Powerful chiaroscuro. Bold legible graphic shapes.
IMPORTANT layout. Weighted to the right, 16:9. The masked face and the knight stand on ONE vertical axis at 72% of the width. The screaming mask near the top third, knight in the lower right third, full helmet clearly silhouetted against pale golden fire. Strong depth and foreshortening. The entire LEFT 42% recedes into deep near-black shadow with silhouettes of crooked cathedral pillars and smoke, minimal visual activity there, an area of quiet negative space which the game will later cover with its own type. Keep the most important imagery in the right half fit for a tall narrow mobile crop. Paint all the way to the edges. No text, titles, interface, logos, frames or borders. No modern objects. No nudity or sexualization.
```

</details>

<details>
<summary>nave.webp</summary>

```text
Use case: stylized-concept. A single very beautiful and sinister, low-contrast playable BACKGROUND texture for an overhead gothic action-horror game. 1536 x 1024 landscape, strictly 3:2. LOOKING DIRECTLY DOWN AT THE GROUND, perfectly orthographic, NO perspective, zero horizon, NO characters. A vast expanse of cool slate-black flagstones forming the floor of an abandoned medieval cathedral. Tessellated large worn dark blue-grey and charcoal stone slabs with tiny cracks at their edges, fine dust, the faint glisten of spilt crimson and black wax, almost no rubble. Highly painterly oil and ink textures, cohesive and somber. Make it feel lonely and sinister, ancient, dread filled. Use desaturated black petrol blue moonlight across the CENTER with values subtle, readable yet muted and low-contrast. A worn very faint and dark circular gothic rose-window pattern carved INTO the stone in the EXACT middle, no glow, its tracery barely discernible like a rubbed-out coin. Absolute center is directly overhead floor and level. Empty floor extends the whole way to all four edges except the outermost thin 4 percent. Framing at the extreme edges is almost black, like a subtle vignette. Here in this thin margin are a few tiny grotesque faces and little heaps of skulls tucked between cracked medieval friezes, broken chain and teeth. A faint touch of deep rust or dark red paint near the corners. Beautiful crisp details at the very edges with much quieter, dark but clear and uniform texture through 90% of the picture to enable readability during action. It is FLOOR ART. No light sources, torches, fire, foreground shapes, pillars, furniture, standing walls, steps, altars, bodies, crests, cross motifs, symbols, UI, text, lettering, borders, grid overlays, map icons or any obstacles in this space. No cream or bright highlights. No isometric tilt. No light shafts. No lifted camera. A top down hand-painted floor plate prepared for a 2D survival game.
```

</details>

<details>
<summary>congregation.webp</summary>

```text
Use case: stylized-concept. Create a usable professional transparent PNG sprite ATLAS for GRIMPACK, an original, mature gothic folk horror survival game. One wide 2:1 canvas, 2048x1024, precisely 4 columns by 2 rows of equal square cells. EXACTLY EIGHT small full-body artwork cutouts, one centered within each cell, arranged in straight rows. All independent, no objects crossing a cell, each entire figure visible with transparent margin on all sides, feet at about 90% of the height of its own cell, faces near top third. No frames, shadows on the ground, words, letters, scenery, floors, swatches, UI or grid lines. Genuine transparency. Slightly elevated frontal view (looking down 15 degrees), vivid weighty action poses, readable even when shrunk to 50px, large distinct heads, powerful compact silhouettes. Striking ink-black shapes and oil-painted bone highlights. Medieval German woodcut meets beautifully art-directed painted horror game art. Grim, repulsive living nightmares. Natural proportions, deadly serious. High value contrast against a very dark game floor with strong rims of moonlight. Break up the anatomy with very deep black shadows. Limited color and simple dramatic shapes, resist noisy detail.
TOP ROW from left to right
1. The ONLY heroic figure. A sturdy noble grave-knight in bright SILVER full plate with a sealed black slit visor, powerful red scarf and one long torn scarlet cape streaming to the left, a gold sun on the breast, both hands gripping a compact brass crossbow at the waist aimed diagonally forward. Ready stance.
2. A leaping ivory skeletal corpse, hugely grinning pale skull, bent forward like a dog, tattered umber cloth rags, oversized bony arms reaching out, black holes for eyes.
3. A thin wine PURPLE hooded cultist with two glowing violet palms, faceless dark hood with a single pink eye, curved processional robes.
4. A cold CYAN blue-white screaming eyeless wraith, elongated black jaw agape, arms spread hungrily, streaming upward tattered shroud, trails instead of legs.
BOTTOM ROW from left to right
5. An immense very wide hunched infernal bull gargoyle charging on huge knuckles with a pair of curling bone horns, charcoal black basalt armor split by violent molten vermilion fissures, bright eyes.
6. A bilious swollen plague ghoul dragging its long clawed hands, its back bloated with poison YELLOW-GREEN pustules, glowing sickly green from within, tiny dead head and crooked legs.
7. The Abbot, an imposing unholy monstrous bishop in heavy ripped crimson and black vestments and a tall bleeding red mitre with ornate gilded edges, a huge fanged skull face, both skeletal hands raised to curse.
8. Vesper, Mother of Bells, a floating giant shrieking pale masked apparition draped in long black and pearl veils, crescent halo of cold tarnished silver spines, FOUR outstretched long pale arms dangling small brass cathedral bells.
Maintain strict geometry of 4 by 2 with the same apparent height for all, cutouts isolated on transparent pixels. Avoid cute/toy/anime/chibi, avoid thin line-art or gold outlines.
```

</details>

<details>
<summary>knight.webp</summary>

Reference image [congregation](../assets/choir/congregation.webp).

```text
Use case: stylized-concept. Make an ANIMATION CEL SHEET of 8 poses of the ONE original silver grave-knight character from the TOP LEFT cell of the reference. The other characters in the reference must be completely removed, replace them with the specified poses of the knight. Preserve the bold painterly chiaroscuro, ink-dark edges, warm bone light on silver plate, SUN MEDALLION on breast, brass crossbow, closed slit visor helmet, tattered crimson cape. NO other characters. We need actual animation frames to implement combat in a dark fantasy video game. Slightly elevated 3/4 side view, always looking to the RIGHT, always the exact same design, same anatomy and scale across frames. All standing/running full heights equal 81% of a cell, slight top-down view seeing the top of the helmet and shoulders. Cape flying behind to left in every cell. No bars, ground, shadows, text, pointers, grid lines, fx or sparks, just 8 full body isolated cutouts on an ACTUALLY transparent canvas.
SAME LAYOUT as source, wide 2:1 canvas, EXACTLY 2 rows of 4 regularly spaced sprites each, one in each SQUARE cell, equal blank padding separating them, do not let the cutouts touch or cross the cell boundaries for any reason. Feet align on a level common ground line in each row. Every cell is independent.
TOP ROW: Four keyframes of a strong RUN CYCLE to the right, both hands holding the compact crossbow near the chest. Frame 1: left knee bent forward right leg kicking behind. Frame 2: transition passing pose, feet close, left foot under him, right knee coming up. Frame 3: OPPOSITE stride, the other leg fully extended all the way forward at heel strike, rear leg stretched far behind. Frame 4: weight low, right foot on floor, left knee tucked up, pushing off.
BOTTOM ROW: 4 sharply DIFFERENT action keyframes in this order. 1. Standing braced and aiming the raised crossbow horizontally to the right, his helmet tilted down the sight. 2. Powerful straight low forward dash at extreme speed, lunging horizontally with his cape streaking back. 3. Triumphant invocation with his left silver gauntlet raised high, face turned upwards. 4. Fallen, collapsed low to both knees, bows his head forward exhausted and fading. Keep every pose completely inside its own square including the cape. Transparent, no text or extra elements.
```

</details>

<details>
<summary>assault.webp</summary>

Reference image [congregation](../assets/choir/congregation.webp).

```text
Use case: stylized-concept. Edit this original ensemble of 8 game sprite cutouts to make the ATTACK ANIMATION KEYFRAME of each character in place. Keep exactly the same identity, count, style, transparency, color code, relative scales, aspect and strict 4 columns x 2 rows LAYOUT as this reference. Each of the eight full-body creatures in its own square cell must be posed differently and much more violently. They are facing TOWARDS THE VIEWER, attacking out of the screen in visceral horror. Dramatic foreshortening, staring right into your soul. Nightmare ink and oil painted action fantasy illustration. Reflect the changes by really changing the position of every character’s hands, head, legs or other extremities. No shadow, floor, fx sprites or UI.
TOP ROW from left to right. First the SAME silver grave knight now in a braced pose with arms crossed tight across his body, head thrown back REELING from a forceful hit and the cape flying to the left. Second, the same crouching skeletal ragged husk, now pouncing with BOTH hands to the front and one huge skeletal claw reaching very close up towards camera with weight and aggression. Third the purple hood with a single pink eye now thrusting both hands together forward, fingers framing one ball of glowing violet plasma in front of the chest. Fourth: shrieking icy pale blue wraith now lunging low quickly with an ENLARGED wide-open screaming skull surrounded by clawing fingers, teeth coming right at the viewer, exploding tendrils of ghostly blue cloth.
BOTTOM ROW. The exact same basalt bull gargoyle lowering his skull, the two horns pointing FORWARD to ram the viewer, one enormous right fist raised to smash down on the ground, molten orange fissures burning. The same plague ghoul visibly retching up a fountain of luminous yellow-green poison down its chest, arms wrenched open. The same crimson abbot glaring directly at the viewer with his skeletal arms spread wide with open hands and crimson eyes and jaw glowing red like living coals. Finally the same Vesper pale shrouded mother of bells, tossing her elongated pale masked head BACK in a shriek towards the sky, huge black throat visible and all four of her arms arched up in pairs to ring her four little brass bells high.
Exact art style as original, irregular strong chiaroscuro highlights. Preserve good anatomy and silhouettes, isolated readable full-body cutouts. Keep each creature entirely within its own equally spaced 1/4 width 1/2 height cell, with margins of clear transparent pixels. Transparent empty background everywhere. No cropping. No labels, words, extra figures, cell borders or connecting elements.
```

</details>

<details>
<summary>reliquary.webp</summary>

```text
Use case: stylized-concept. A high quality transparent PNG GAME SPRITE ATLAS. 2:1 wide image, 2048x1024, exactly 4 columns x 2 rows, equally spaced square cells. 8 separate medieval structures as full color painted cutouts on a genuine transparent background. A set of six distinctly different small gothic TOWERS plus 2 defensive obstacles. Isolated, evenly spaced, no panel lines, no grids, no lettering. Keep within their cells. Vital that each structure fits in 84% of the height and 80% of the width of its square, centered and with a small transparent gap between it and the next asset. Every tower sits on its own heavy squat ROUND stone base. All seen from a slightly elevated view FRONT with a hint of the top surface like a 2D tower defense video game. Very grim horror dark fantasy art. Pitch black ink darks and sharp, oil-painted off-white and rich bronze highlights. Fearful, exquisitely handcrafted. Bold clear exaggerated silhouettes, avoid busy texture, very strong value and color contrast on a dark background, legible even when scaled down to 48 pixels. Each has only one very clear concept and strong color accent. No ground shadows, tile, extra figures, scenery, background or ornaments outside each object.
TOP ROW left to right
1. Bone spire. A narrow, VERY BRIGHT bone-white spiraling lance of human ribs with a fanged skull sprouting from a pile of ancient bones, ivory spines, like a terrifying bone tower.
2. Grave bell. A single prominent LARGE hanging verdigris-streaked brass church bell inside a black wrought iron gothic belfry decorated with spiked finials, warm gold glint on polished metal.
3. Soul pyre. A squat rough stone tower with a large iron brazier atop burning MARIGOLD and vermilion flames flying high, fire peeking from eyeslit windows.
4. Frost obelisk. A luminous bright ice-CYAN sharp jagged tall crystal obelisk with icy spikes and sparkling cold light where it rises from the base, silver mounts.
BOTTOM ROW left to right
5. Gallows tree. A crooked sinister bare black thorn tree with a single big noose, bright poisonous violet runes carved into its branches, a tiny purple flame in the roots.
6. Blood font. A gothic cathedral stone basin elevated on a short column with three curled stone gargoyles drooling a glowing crimson torrent of blood into the basin. Clearly defined and ominous.
7. Barricade. A wall of roughly lashed together brown timber stakes and thick iron bands, skull in center, squat and wide. No round base.
8. Broken stone. A small chunky pile of fractured dark blue-gray gothic masonry blocks and a partial carved gargoyle head facing the viewer. Low ground pile, NO base.
Two straight horizontal rows of 4 objects each. No characters. No numbered labels. No cartoons. No clipped objects.
```

</details>

<details>
<summary>crypt.webp</summary>

```text
Use case: stylized-concept. Create a SET OF EIGHT isolated original hand-painted game TERRAIN tiles on an ACTUALLY transparent PNG, for an unnerving survival game in a cursed cathedral. Art direction opulent gothic horror, high-end dark graphic fantasy oil-painted realism with clear ink shadows, worn and lovingly detailed at full size with large forms that remain legible at 50 pixels. Night palette of black, dark storm-slate grey, brass gold, sickly ivory moonlit accents and scarlet. View from HIGH ABOVE (60 degrees down), orthogonal slight perspective seeing top and FRONT like a tactical game. EIGHT ISOLATED OBJECTS in a 4x2 ATLAS on a 2:1 wide rectangular canvas, equal square cells, each object centered in its own cell with 6% margin all around. No crossing boundaries or objects touching, no shadows on ground, no background, no figures, completely transparent around each tile. No UI, frames, words, numbers or free-floating decoration.
TOP row 4 left to right. First, a single weathered, chipped, massive SQUARE stone block column base in perspective, dark blue slate, bevelled gothic trim, bronze corner caps, an eroded golden cross pressed into top surface. Second, same size same square dark gothic stone block, chipped, grotesque sculpted screaming skull on top, bronze chains. Third, same stone block with a tiny cluster of glowing votive ivory candles atop a metal plate spilling hot wax over the stone. Fourth, a low round carved black stone BRAZIER fire pit filled with burning embers and shining orange gold flames framed by a spiked iron rim, fire rising.
BOTTOM row 4 left to right. First, a concentrated mound of glowing embers and tall yellow WHITE ethereal bonfire burning on a pile of little demon skulls, bright core. Second, a swirling gouge in the stone floor like an open pit with broken stone around the rim and black fissures, a clutch of pale claw hands groping out of its black depths, crimson sparks in its center. Third, a dramatic fleshy round black hole filled with concentric concentric rings of jagged sharp interlocking ivory TEETH and a dark bottomless center, surrounded by dripping black sinews. Fourth, a single hammered gothic cathedral bell made of shining pale old gilded bronze, worn with patina, luminous golden sunburst in relief, clearly visible dark clapper. All elements completely isolated. Focus on geometry, weight, separation and true transparency for use as a game asset.
```

</details>

<details>
<summary>grasp.webp</summary>

```text
Use case: stylized-concept. Create a production transparent 2x2 CEL SHEET for an original gothic action horror game. Four isolated painted cutouts of a HUGE monstrous right clawed HAND seen strictly from above at full length, forearm entering from LEFT, claws reaching horizontally to the RIGHT. Horrendous emaciated revenant hand, shadowy charcoal burned sinews, grotesquely long spindly pale ivory fingers with extra angular knuckles, black hooked talons. A horrifying bright red vertically slit EYE open in the back of the clammy hand, framed by ragged black lashes. Sickly moonlit rim on the top of the knuckles, deep near-black inner shadows and wisps of black tissue at the wrist. Weighty expressive oil painted realism, detailed and painterly but legible at 150px. Natural contiguous anatomy of one elongated hand with four fingers and a thumb in each panel. Visual identity and colors absolutely consistent across all four cels. No blood, no gore, no human figures, no text, no scenery, no floor, no grid, no frames.
Wide 2:1 overall canvas of 2 columns x 2 rows equally sized LANDSCAPE cells, a different pose in each. EACH local rectangular 2:1 cell contains one and only one long horizontal forearm, wrist and claw pointing towards the right side within that cell. Isolate all art leaving transparent negative space around each cell's edges. The forearm base aligns centrally on each left edge of each cell. No object overlaps another.
TOP LEFT ready pose with fingers curled, crouching low like a tarantula, eye barely open. TOP RIGHT threatening grasp motion with five angular fingers extending out wide and long starting to reach, eye blazing red. BOTTOM LEFT moment of attack, fingers fully extended straight to the right, terrible pale nails with curling jagged ends, eyeball fully open. BOTTOM RIGHT pose of fingers bent and sharply clenched down in a terrible GRABBING FIST with the eyelid squeezed shut. Same scale for all. All four isolated fully transparent-background cutouts aligned with their own cell, hand backs facing camera, forearms horizontal. No other imagery.
```

</details>

<details>
<summary>visions.webp</summary>

```text
Use case: stylized-concept. Paint an eerie four-panel sheet for the original survival-horror game GRIMPACK. Entire image landscape 3:2, 1536 by 1024 px. PRECISE two columns and two rows dividing the canvas exactly in half, four equal horizontal panels touching each other directly. Four distinct disturbing extreme closeup paintings centered in their own panels. No text. No outlines, margins, divider lines or borders. Zoom in on faces and eyes with dark shadows to the edges, keep essential subjects inside the middle horizontal band of each panel. All four paintings ink black at the outer margins. Graphic, genuinely nightmarish oil-painted horror in the manner of a medieval engraving with dark smoky brushwork and unsettling bold chiaroscuro, high craft and lush textures. A very limited ink-black, tarnished brass, chalk white, oxidized red palette. Powerful readable darks and lights. Grotesque, unsettling, evil. No photorealism.
Upper left: THE CONGREGATION. A crowded mass of twisting grasping pale corpse hands around a group of ashen shrieking wraiths surging straight at the viewer out of the dark, great black mouths and staring white pinprick eyes on a blue-black ground. Someone in the middle has a huge stretched open grin, razor teeth and long tendrils of black ink. Thin swath of vermilion light at eye level. Intense and terrifying.
Upper right: THE ABBOT. A fiercely grinning skeletal bishop in a heavily tarnished, embroidered crimson and gold mitre, skull's eye sockets glow deep red, gritted sharp teeth, dark censer chains sway across a background glowing with burnt scarlet strokes and ash. Two clawed hands split the shadows toward viewer. Imposing close-up.
Lower left: MOTHER OF BELLS. Head of a horrible dark veiled abbess with an unnaturally elongated smooth white porcelain death mask, deep black circular eye holes, no nose, a huge impossible stretched vertical black screaming mouth, black tears. Golden halo with long black iron nails, reaching pale witch fingers dangling brass bells from frayed cords near either cheek. Pitch black background with a little candlelight. No human skin showing on face.
Lower right: THE GRAVE-KNIGHT. A lone battered silver closed great helm in profile facing left, pronounced cross visor with narrow single dark eye-slit lit by one tiny bright spark, deep-red scarf and heavy shoulder plates, brass sun ornament, silhouetted against golden inferno and dense ranks of clawed hands. No face visible. Maintain separate compositions in all four tightly fitted panels, no lettering or graphic signs.
```

</details>

<details>
<summary>judgement.webp</summary>

```text
Use case: stylized-concept. Create a production diptych of two ending illustrations for GRIMPACK, an original gothic horror action game. A high-end oil-painted doom metal album cover, boldly inked shadows, tactile medieval materials, ragged baroque detail, unforgettable composition and emotionally legible at thumbnail scale.

The image is a landscape 3:2 canvas split at the exact horizontal midpoint, into TWO distinct ultrawide panoramic illustrations stacked vertically one above the other, each a 3:1 ratio. Two equal edge-to-edge bands, no divider, border, ornament, title, writing or whitespace. Each band shows a separate scene with big clear silhouettes centered. Make these two very different outcomes for the same fully armored knight.

TOP HALF only (0–50% height): The defeat. An intimate, truly unsettling, low-angle close-up. One battered empty silver medieval great helm, a weathered black slit across the visor, lying on its side on a crushed and torn scarlet cloak spilled across the cathedral's midnight black paving stones. A mound of shadowy gnarled, skeletal clawed gray hands converging, fingers intimately curled through its eye slit, dragging it back into the dark. Above it in dense darkness float many pale eyeless deformed death masks with dark open screaming mouths, peering from between the fingers, and tiny glints of garnet-red eyes. Thin crimson backlight. One point of icy blue escaping soul light. A beautifully painted eerie nightmare in cold pewter, purple-black and blood red. Make the big fallen helmet the key focal point of the upper band.

BOTTOM HALF only (50–100% height): Victory, true respite and awe. A sweeping low camera panorama. A solitary living grave knight viewed from behind in a weathered steel great helm, full silver plate armor, a long tattered scarlet cape blown to one side, shoulders hunched with exhaustion. The knight stands silhouetted at the center-left of a majestic ruined cathedral in the first honey-gold shaft of sunrise. A gigantic cracked bronze bell fallen on its side to the right, a shattered white porcelain mask and broken brass halo in the foreground. Misty blue-grey ruined Gothic arches, almost unbearably luminous white-gold sky, flurry of ash and white birds. Deep atmospheric perspective. Triumph mixed with melancholy. Handsome bold red, gold and icy dawn blue palette. The scene feels utterly silent.

Keep both images entirely separate with their own horizons, perfectly horizontal seam exactly at half the canvas height. Both are full-bleed. No typography, logos, game UI, dividers, modern things or nudity.
```

</details>
