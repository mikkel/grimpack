# A night in the cathedral

[Watch the 55-second trailer](https://mikkel.github.io/grimpack/trailer/) or
[download the MP4](https://mikkel.github.io/grimpack/trailer.mp4?v=23.0.0).
On a slow connection, [request the smaller version](https://mikkel.github.io/grimpack/trailer/?lite=1).
The 16 MB WebM plays at 960×720 and 30 fps. The 68 MB MP4 plays at
1440×1080 and 60 fps. The page prefers WebM when the browser supports
it and requests reduced data, or when it cannot play the MP4.

Four cuts show four different **Torment** campaigns. Each chapter’s
**Play seed** link opens the same map from Night 1 with the classic
monsters used in the recording. Your cards and the fires you save will
change how the later nights unfold. To see the new pack in action, try
[the live hunt](https://mikkel.github.io/grimpack/hunt/).

| Film time | Start of clip | Map | Watch for |
| --- | --- | --- | --- |
| 0:00 | Night 4 at 9 s | [The Shattered Nave · 3010](https://mikkel.github.io/grimpack/?seed=3010&mode=torment&horde=classic) | The knight dashes through the thief’s armor and rings the Knell as it drains the northeast fire. |
| 0:10 | Night 5 at 12.5 s | [The Crooked Choir · 0](https://mikkel.github.io/grimpack/?seed=0&mode=torment&horde=classic) | The Abbot’s expanding wave stops behind cover as the Grasp crosses the aisle. |
| 0:20 | Night 9 at 18.5 s | [The Cloister · 1](https://mikkel.github.io/grimpack/?seed=1&mode=torment&horde=classic) | The Grasp closes in from two sides. Saint’s Candle brings the knight back. |
| 0:32 | Night 10 at 25.25 s | [The Colonnade · 100](https://mikkel.github.io/grimpack/?seed=100&mode=torment&horde=classic) | Vesper calls a second chorus from the four gates. Watch the gaps between the volleys. |

## Where the footage comes from

[The recorder](../tools/record-trailer.js) loads the game page in Chromium
and uses the [default planner](../tools/tactician.js) for input. It plays
every earlier night, including its drafts, terrain damage, lost health
and rewards. It advances past the earlier fights without recording them.
During each take the game draws the arena, both bars, health, warnings,
boss portraits and every impact. The recorder steps the browser clock at
60 Hz and takes one 1440×1080 screenshot per frame. Fight time and screen
time advance together even on a slow capture machine.

The score and effects play through the game’s Web Audio mixer in a stereo
48 kHz offline context. Each clip has three seconds of lead-in for effects
and music to settle. [The encoder](../tools/encode-trailer.js) makes
straight cuts with very short sound fades, applies a single gain to the
whole track and writes H.264 with AAC audio and a front-loaded MP4 index.
The second encode uses the same source frames and audio with VP9 and Opus.
The [poster](../trailer/grasp.png) is frame 390 of the second clip, at
16.5 seconds in the film. The [captions](../trailer/sounds.vtt) follow
the in-game cue times.

## Record and check the film

Install Node.js, Chromium via Playwright, and FFmpeg with libx264,
libvpx-vp9, libopus and ebur128 support. Allow about 9 GB of scratch space. Use an HTTP server
that supports byte ranges to test seeking. From the project root, run
the server in one terminal.

```sh
npm ci
npx playwright install chromium
npx --yes http-server@14.1.1 . -a 127.0.0.1 -p 8000 -c-1
```

In a second terminal, record into a fresh folder.

```sh
node tools/record-trailer.js --out runs/movie
node tools/encode-trailer.js runs/movie
node tools/encode-trailer.js runs/movie runs/movie/small.webm
```

The scene names are `nave`, `choir`, `cloister` and `bells`. Append a name
to the recording command to repeat a single take. The encoder checks
the scene metadata, audio length, unique frames and decoded frame count.
Browser, font, audio and floating-point differences can affect a recording.
Check the event logs in each `take.json` before reusing the captions.

After reviewing a new cut, update the film, poster and versioned URLs
together. These commands reproduce the poster and check the hosted build.

```sh
cp runs/movie/trailer.mp4 trailer.mp4
cp runs/movie/small.webm trailer/small.webm
ffmpeg -y -i runs/movie/choir/00390.png -frames:v 1 -c:v png -pred mixed -compression_level 9 -update 1 trailer/grasp.png
npm run test:trailer
LITE=1 npm run test:trailer
GAME_URL=https://mikkel.github.io/grimpack/ npm run test:trailer
```

The browser check loads the captions, steps through all four chapters,
checks each seed link, plays the final seconds and follows the last
link into the Torment menu. On a server that cannot seek, the trailer
page keeps playback and downloads available and hides unavailable jumps.
