# The sound of the Bell Road

The map has a memory you can hear. At each fork, a company you pass joins
the next boss. Listen to the gap after the first bell. There is room for
one distant answer per company still waiting for you. At the White Stair,
glass and solo voice take over the parts the psaltery and cello played
in the valley. The bass figure stays with you.

In a fight, listen for a pair of metal strikes about a fifth of a second
apart. A **Flank** has begun. The two answers come from opposite sides.
A **Rush** brings a horn and a drum almost together. A **Feint** brings
a whisper and the scrape of a bow. These are the [actual calls](../audio.js)
the pack has committed to. The eyes and the on-screen warning carry the
same information with the sound off.

A different sound comes *before* contact. At most once every nine ticks
[Pulse](../road/premonition.js) reads the visible fight. Its estimate of
pressure can bring a bow in a semitone above the root and sometimes an
answer from the choir. This is a prediction. It can be wrong. The
[score](../score.js) leaves space for boss warnings and gives each place
its own sound. Listen for steel in the Kiln and plucked strings in the wood.

## The Drowned Nave

In [Ashglass](ASHGLASS.md) the first Knell strike mixes in six seconds of
a longer, lower bell. It shares the effects level, mute, pause and voice
limit with the other cues. If the extra recording is still loading, the
regular Knell carries the strike. The three timed answers stay on the
combat clock. The [gallery](../ashglass/) plays the full sixteen-second
tail against submerged room sound once the visitor interacts.

The two recordings came from Stable Audio 3 in [graph 16](../graphs/ashglass/16-the-water.noodle-graph.json).
The [audio export](../tools/ashglass/sound.mjs) aligns the attack and fades out the room.

### The fight study

The [optional combat mix](../ashglass/fights.md) reuses the same instruments
and recordings. Reduce incidental hits while retaining the countdown and
enemy warnings. On the Knell, separate the first iron attack and the low
return by 80 ms. The three replies step down by 0, 1 and 7 semitones from
the base note. During Vesper’s inhale the music dips for her actual wind-up.
Her mask lands 1.28 seconds after the killing blow.

## The reveal chord

In **Settings → Audio**, choose harp, bells or choir. **Play reveal chord**
plays three notes at the selected animation speed through the effects mixer
while the game stays paused. During the deal, each note follows its card
as it turns. Rare cards add a chime and the strongest pull turns last.
Turn off **Pack sounds** to silence the wrapper and cards independently
of combat cues.

## Choir of Teeth

The knight's Knell plays like an instrument. Ring it during a fight. The
first blow lands as soon as the game accepts input, even between beats.
Three bells answer on the quarter notes. Hold your aim on a brute to hear
the pattern while watching the strikes move with it. With the master volume
muted, the ring in the floor and the four diamonds keep the same time.

## Listen for the attack

| Moment | Sound | Visual counterpart |
| --- | --- | --- |
| Crossing a projectile during a dash | Steel, drum, then a high chime | Turquoise parry and a returning bolt |
| The Grasp | Panned breath from the entry side, metal countdown and a sharper last stroke | Locked red lane with a turquoise seam on the last beat |
| Unbroken kill streak | Short harp response | Ash award above the knight |
| A chain catches a foe | Steel with an iron echo | Flash along the chain |
| A thief enters, then starts to drain a fire | Whisper over a low peal, then bell and iron | Gold flight path, then the countdown at the brazier |
| A fire survives or returns | Chime with a high harp answer | The corner stays lit |
| A fire is stolen | Low gong and falling choir | One flame goes dark |
| A funeral wave | Low bell and breath, then thunder | Red floor, blue shelter and an expanding rim |
| Taking cover successfully | Steel and a chime | Blue shelter flash |
| Boss volley | Intake of breath before the peal | Fixed spokes with safe gaps between them |
| Vesper at half health | Four answering bells moving around the room | Fans of shots from the north, east, south and west |
| Low health | A heartbeat, twice as frequent below 21% | Red border and a pulse at the edge of the floor |

## Score and timing

[score.js](../score.js) writes a separate progression for each night. Short
bow strokes and a low D pedal anchor the music. The semitone between D and
E-flat recurs in the upper lines. A 3+3+2 rhythm drives the strings and
percussion. The Abbot pulls the drums into half time. Vesper brings in the
organ, high voices and an answering brass line. Pressure from nearby shots,
closing enemies, the Grasp and lost health adds shorter subdivisions.
Certain bars drop away so an entrance has room to land.

The simulation runs at 60 ticks per second. Each beat lasts 30 ticks
(120 BPM). [ritual.js](../ritual.js) sets the first answering stroke on the
first beat at least eight ticks away from the button press. That leaves room
for the initial impact. Only the **sound of the bells** is scheduled in
advance. Targets are chosen at each strike, so you can still steer the
echoes. Empty strokes sound without hitting a future enemy.

[audio.js](../audio.js) schedules the score a little over an eighth of a
second ahead using Web Audio. The knight's three notes and Vesper's four
notes are each scheduled together, 500 ms apart. The audio thread keeps
time through ordinary frame jitter. A pause cancels future notes and fades
the reverb return. Resume follows the simulation from its current tick.

Very slow rendering or a stopped audio device can make the picture and
audio drift. When a reserved stroke is over 68 ms off the new clock and
still more than 20 ms away, the conductor moves it. If a hit arrives with
its sound over 40 ms in the future, the game cancels that note and plays
it now. A note that's already sounded is never replayed. This can change
the spacing during recovery. Controls and hit tests always follow game time.

Shots, cuts, hits and blocks have an immediate sound. Their resonances can
answer on a later subdivision. Important hits briefly lower the music. Panning
carries direction, one shared stereo convolution supplies early reflections
and the tail, and a compressor catches overlapping peaks. Incidental sounds
give up their channels first. **Soften horror effects** reduces the creature
voices independently of music volume.

## Recordings and credits

The arrangements, synthesized voices and effects processing are in this
repository. The sampled instruments are from Versilian Studios' two CC0
collections. Many thanks to the players, recordists and maintainers.

- [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/)
  supplies 23 recordings, including bowed strings, brass, harp and organ.
  [Pinned source tree](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e).
- [VCSL](https://github.com/sgossner/VCSL) supplies 20 recordings, including
  drums, tubular bells, glass, metal and psaltery.
  [Pinned source tree](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e).

The [source manifest](../tools/sound/sources.json) gives the exact repository,
commit, path, byte size and Git blob ID of every recording. The builder also
uses Grimpack's [original effects](../assets/sfx/) for the pack, crossbow,
impacts, dash and pickups. The choir, cries and whispers use oscillators,
noise and moving vowel resonances. The voice generator is in
[build.py](../tools/sound/build.py).

## Rebuild the sound banks

The browser plays the checked-in banks. The following is only needed to
change the sounds. Install Python, FFmpeg with libmp3lame and the Python
packages below. The first build downloads about 77 MiB to the specified
cache. Files in that cache are verified before use. No network request to
a sample library is made by the game.

```sh
python3 -m venv /tmp/grimpack-audio
/tmp/grimpack-audio/bin/python -m pip install numpy scipy soundfile
/tmp/grimpack-audio/bin/python tools/sound/build.py \
  --cache /tmp/grimpack-recordings \
  --preview /tmp/grimpack-listening
```

Use `--dest /tmp/grimpack-banks` to build without replacing the checked-in
files. The release rebuild used NumPy 2.5.5, SciPy 1.18.1 and SoundFile
0.14.0. Different MP3 encoder versions may give different bytes.

The 38 effects and 25 instruments are two mono MP3 streams with a short
silence between sounds. A calibration pulse before the first playable
sample compensates for differences in decoder padding. The files are
packed in [foley.js](../assets/choir/foley.js) and
[orchestra.js](../assets/choir/orchestra.js) so the game can be opened
directly from disk. On a cold visit the cover painting loads first. Pressing
Begin at any point opens the audio device and starts loading the arena if
needed. With sound enabled, the two scripts start downloading as soon as
the main character sheet arrives, fails or takes four seconds. Decoding runs
asynchronously. A small synthesized set covers essential feedback while the
banks load.

## Test

```sh
node --test test/score.test.js test/conductor.test.js
npm ci
npx playwright install chromium
npm run test:audio
```

The browser check renders the three decoded bell attacks on separate
channels at 48 kHz. It then listens after the compressor in a live game,
rings the Knell with a right-click and measures scheduled intervals,
output peak, mute, pause and recovery. It also runs with both banks
absent and with Web Audio unavailable. Set `BROWSER` to `firefox` or
`webkit` after installing the matching Playwright browser. Set `GAME_URL`
to exercise a served copy.

The log distinguishes decoded waveform onset from live scheduling and
frame delay. A blocked renderer can't present an impact until the next
frame. The test reports the raw offset and checks for additional delay
after that first frame. None of these measurements includes the delay
of a particular speaker, display or pair of Bluetooth headphones.
