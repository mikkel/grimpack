"""Pack approved art sources only. Run from the Grimpack root after generation."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

run = Path("runs/ashglass")
source = run / "black"
files = [
    Path("LICENSE"), Path("docs/ASHGLASS.md"), Path("package-lock.json"),
    *[Path("ashglass", name) for name in (
      "relief.mjs", "sections.mjs", "living.mjs", "crossbow.mjs", "pilgrim.mjs", "haunt.mjs", "dolly.mjs", "font.mjs",
      "company.mjs", "pressure.mjs", "rig.mjs", "strides.mjs", "fights.md")],
    Path("assets/choir/grasp.webp"), Path("assets/spr/spr-packhand.webp"),
    Path("assets/ashglass/fights/crossbow.webp"),
    *[run / "company" / "pages" / (name + ".png") for name in (
      "pyre", "brute", "husk", "spire", "gate", "stake", "thief", "font", "wraith", "wall",
      "watchfire", "plague", "cultist", "rubble", "abbot", "gallows", "frost")],
    *[run / "company" / (name + ".png") for name in (
      "poses", "hands/Finger_bones", "hands/Palm_face", "more/porter", "more/needle", "more/rails",
      "pools/choirglass", "pools/fen", "pools/kiln", "pools/graves", "pools/leadlight")],
    *[Path("tools/ashglass", stem + ".mjs") for stem in (
      "atlas", "bell-parts", "board", "divide", "film", "glaze", "model", "plates", "proofs",
      "rebuild", "scenery", "sections", "sound", "turns", "casting", "carving", "choir",
      "company", "fingers", "grasp", "pools", "pressure", "reliques", "water")],
    *sorted(Path("graphs/ashglass").glob("[0-9][0-9]-*.noodle-graph.json")),
    *[Path("assets/fonts", name) for name in (
      "cinzel-700.woff2", "cinzel-decorative-700.woff2", "source-sans-3-700.woff2",
      "cinzel-LICENSE.txt", "cinzel-decorative-LICENSE.txt", "source-sans-3-LICENSE.txt")],
    *[Path("assets/ashglass", name) for name in (
      "knight.glb", "bell.glb", "vesper.glb", "witness.glb", "marked-bell.glb", "enamel.png",
      "west.webp", "choir.webp", "vale.webp", "art-sheet.png", "cover.webp", "vigil.webp", "transept.webp",
      "study.webp", "proof.webp", "paint.webp", "bell-paint.webp", "vesper-paint.webp", "witness-paint.webp")],
    *[source / name for name in (
      "cast/Knight.glb", "cast/Vesper.glb", "cast/Witness.glb", "bell/Bell.glb",
      "studies/Grave_watch_A.png", "studies/Mourning_bell_A.png", "studies/Mother_at_the_window_A.png",
      "studies/Witness_B.webp", "studies/witness.png",
      "plates/The_wet_nave_A.webp", "plates/The_watchers_B.png", "plates/The_red_crossing_B.png",
      "plates/Veiled_in_the_apse_B.png", "stage/Ledger.webp", "stage/Afterbell.mp3", "stage/Underwater.mp3",
      "cut-knight/step-walk.png", "cut-knight/step-rest.png", "cut-knight/step-idle.png",
      "cut-bell/step-layers.png", "cut-vesper/step-layers.png", "cut-witness/step-layers.png",
      "camera/step-closed.mp4", "camera/step-parted.mp4")],
]
for subject in ("knight", "bell", "vesper", "witness"):
    for yaw in range(0, 360, 60):
        for prefix in ("step-c", "Paint"):
            files.append(source / (subject + "-lights") / f"{prefix}{yaw}.png")
readme = """# Grimpack · Ashglass / The Drowned Nave

Read [the art guide](docs/ASHGLASS.md) for the palette, camera, character rules, source choices and costs.
This is a production kit. The interactive game lives in the Grimpack project.

Open [the reference sheet](assets/ashglass/art-sheet.png) at full size.
For motion, open either MP4 in `runs/ashglass/black/camera/` or the painted GLBs in
`assets/ashglass/`. Load `05-procession.noodle-graph.json` in Nanoodle and give Actor
the painted knight. Graphs 05 to 08 run locally. The other graphs make paid calls when run.

For a full local rebuild install Node 24.24, FFmpeg 6 or newer and ffprobe.
From this folder run the following commands.

```sh
npm ci
npx playwright install chromium --only-shell
npm run art:rebuild -- --from-sources
```

Each rebuild writes to a fresh `runs/ashglass/local-*/` directory.
The kit includes 20 graphs, 24 glazes and their camera masks, four raw casts, two sound recordings,
the relief studies, registered hands and five flooded floors. The fresh folder includes the
120-layer combat volumes, 240-layer close views and the sliced hand. Use the rendering modules
in `ashglass/` to inspect their camera and pose transforms.
No API key is needed to rebuild from these files.

To render the wordless film, pass the new exports folder to `npm run art:film --`.
The folder name is printed at the end of the full build. FFmpeg needs libx264, AAC,
VP9 and Opus enabled for the two versions.
"""
package = json.loads(Path("package.json").read_text())
package["scripts"] = {key: package["scripts"][key] for key in ("art:rebuild", "art:film")}
target = run / "ashglass-studio.zip"
with ZipFile(target.with_suffix(".part"), "w", compression=ZIP_DEFLATED, compresslevel=4) as z:
    z.writestr("Ashglass/README.md", readme)
    z.writestr("Ashglass/package.json", json.dumps(package, ensure_ascii=False, indent=2) + "\n")
    for file in files:
        assert file.is_file() and not file.is_symlink(), file
        z.write(file, Path("Ashglass") / file)
    assert sum(name.endswith(".noodle-graph.json") for name in z.namelist()) == 20
target.with_suffix(".part").replace(target)
print(f"{target}, {len(files)+2} files, {target.stat().st_size/1024**2:.1f} MiB")
