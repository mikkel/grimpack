# The Bell Road in 55 seconds

[Watch the trailer](https://mikkel.github.io/grimpack/trailer/) or
[download the MP4](https://mikkel.github.io/grimpack/trailer.mp4?v=25.1.0).
On a slow connection, [request the smaller version](https://mikkel.github.io/grimpack/trailer/?lite=1).
The WebM plays at 960×720 and 30 fps. The MP4 plays at
1440×1080 and 60 fps. The page prefers WebM when the browser supports
it and requests reduced data, or when it cannot play the MP4.

Follow the Ashen Double along one road on **Torment, seed 255**. Pause
during a fight and choose **Step in**. Move to take control. At the
fork, **Choose** hands you the road before the knight has opened a pack.
Both start in Practice. For a full campaign, [start at Cinder
Gate](https://mikkel.github.io/grimpack/?seed=255&mode=torment).

| Film time | Night | Play this cut | Watch for |
| --- | --- | --- | --- |
| 0:00 | 2 | [Drowned Parish](https://mikkel.github.io/grimpack/?seed=255&mode=torment&take=2&tick=390) | The thief goes for the southeast fire. The knight waits for the blue edge and dashes into the Grasp. |
| 0:07 | 3 | [Hanger’s Wood or the Bone Quay](https://mikkel.github.io/grimpack/?seed=255&mode=torment&cross=3) | The knight chooses the wood, opens the seal and sets a Grave Bell. What happens at the Abbot if you choose the Quay? |
| 0:16 | 5 | [The Abbot’s Bridge](https://mikkel.github.io/grimpack/?seed=255&mode=torment&take=5&tick=810) | A pillar shields the knight from the funeral wave. A hand reaches in from the west. |
| 0:27 | 8 | [Frost Reliquary](https://mikkel.github.io/grimpack/?seed=255&mode=torment&take=8&tick=870) | The armored thief reaches a fire as the Grasp comes down. One dash counters the hand and saves the flame. |
| 0:38 | 10 | [Vesper’s Belfry](https://mikkel.github.io/grimpack/?seed=255&mode=torment&take=10&tick=1530) | Companies passed in the mountains come back as elites. Watch for the Blind Choir, the Iron Vein and the Last Sepulchre. |

## Where the footage comes from

[The recorder](../tools/record-trailer.js) loads the game page in Chromium.
[The pilot](../tools/road/reel.js) uses the spectator’s actual controller
to reach each scene. It plays every earlier night, including the drafts,
blessings, bells, wounds and stolen fires. While recording combat the
browser checks its own knight position, health, kill count, enemy and
projectile counts, lit fires and launches against the simulation at each
frame. A mismatch stops the recording. The fork uses the actual map, pack
and tower controls with a timed swipe. The recorder waits for the layered
cast and the recorded toll to load. The same knight crosses the map, opens
the pack and fights in the nave.

The game draws all 3,300 frames, one per tick during combat. Its Web
Audio mixer supplies 48 kHz stereo sound. Each fight has three seconds
of lead-in and the fork has 0.75 seconds. [The encoder](../tools/encode-trailer.js)
makes straight cuts, fades the sound at the joins, applies one gain
to the whole track and writes H.264 with AAC audio and a front-loaded
MP4 index. The second encode uses the same source frames and audio
with VP9 and Opus. The [poster](../trailer/grasp.webp) is frame 295
of the Abbot clip. The [captions](../trailer/sounds.vtt) follow the
in-game cue times.

[Five public dawns](../trailer/dawns.js) let the browser retrace just
the fight you chose. If session storage is unavailable the game starts
the simulation from seed 255 instead. [The builder](../tools/road/openings.js)
checks the public starts and each fight against the spectator and
Practice. A visitor’s private game never enters this file.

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
node tools/road/openings.js trailer/dawns.js
node tools/record-trailer.js --out runs/movie
node tools/encode-trailer.js runs/movie
node tools/encode-trailer.js runs/movie runs/movie/small.webm
```

The scene names are `thief`, `fork`, `abbot`, `ice` and `vesper`. Append a name
to the recording command to repeat a single take. The encoder checks
the scene metadata, audio length, unique frames and decoded frame count.
Browser, font, audio and floating-point differences can affect a recording.
Check the event logs in each `take.json` before reusing the captions.

After reviewing a new cut, update the film, poster and versioned URLs
together. These commands reproduce the poster and check the hosted build.

```sh
cp runs/movie/trailer.mp4 trailer.mp4
cp runs/movie/small.webm trailer/small.webm
ffmpeg -y -i runs/movie/abbot/00295.png -frames:v 1 -c:v png -pred mixed -compression_level 9 -update 1 trailer/grasp.png
ffmpeg -y -i runs/movie/abbot/00295.png -frames:v 1 -c:v libwebp -quality 90 -compression_level 6 trailer/grasp.webp
node tools/road/openings.js trailer/dawns.js --check
npm run test:footage
npm run test:trailer
LITE=1 npm run test:trailer
GAME_URL=https://mikkel.github.io/grimpack/ npm run test:trailer
```

The browser check loads the captions, steps through all five chapters,
checks each seed link, plays the final seconds and follows the last
link into the Torment menu. The footage check reopens each scene in the
game and takes the other road at the fork. On a server that cannot seek, the trailer
page keeps playback and downloads available and hides unavailable jumps.
