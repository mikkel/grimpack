/* Join the five real-time browser captures, with a short audio fade on
   either side of each cut. Choose the output format by extension. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const { scenes } = require("./record-trailer.js");
const { version } = require("../package.json");

const dir = path.resolve(process.argv[2] || "runs/movie");
const out = path.resolve(process.argv[3] || path.join(dir, "trailer.mp4"));
const webm = path.extname(out) === ".webm";
assert.ok(webm || path.extname(out) === ".mp4", "Choose an MP4 or WebM output");
const command = (args, pipe = false) => {
  const result = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostdin", "-nostats", "-filter_complex_threads", "2", ...args],
    { encoding: "utf8", stdio: pipe ? "pipe" : "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || "ffmpeg failed");
  return result.stderr;
};

const videos = [],
  sounds = [],
  filters = [],
  cuts = [],
  seen = new Set();
let length = 0;
for (const [key, [seed, wave, seek, seconds]] of Object.entries(scenes)) {
  const at = (file) => path.join(dir, key, file);
  const spec = JSON.parse(fs.readFileSync(at("take.json"), "utf8"));
  assert.deepEqual(
    [spec.key, spec.seed, spec.wave, spec.seek, spec.seconds, spec.fps, spec.rate, spec.errors],
    [key, seed, wave, seek, seconds, 60, 48000, []],
  );
  assert.equal(fs.statSync(at("stereo.f32")).size, 48000 * seconds * 2 * 4);
  const frames = fs
    .readdirSync(at(""))
    .filter((f) => /^[0-9]+\.png$/.test(f))
    .sort();
  assert.equal(frames.length, 60 * seconds);
  for (const [i, name] of frames.entries()) {
    assert.equal(name, String(i).padStart(5, "0") + ".png");
    const bytes = fs.readFileSync(at(name));
    assert.equal(bytes.readUInt32BE(16), 1440);
    assert.equal(bytes.readUInt32BE(20), 1080);
    seen.add(createHash("sha256").update(bytes).digest("hex"));
  }
  if (length) cuts.push(length);
  const i = sounds.length;
  videos.push(["-threads", "2", "-framerate", "60", "-i", at("%05d.png")]);
  sounds.push(["-f", "f32le", "-ar", "48000", "-ac", "2", "-i", at("stereo.f32")]);
  const fade = i === Object.keys(scenes).length - 1 ? 0.4 : 0.04;
  filters.push(
    "[" + i + ":a]afade=t=in:st=0:d=0.016,afade=t=out:st=" + (seconds - fade) + ":d=" + fade + "[a" + i + "]",
  );
  length += seconds;
  console.log(key, spec.map, frames.length, "frames", spec.peak, "peak");
}
console.log(seen.size, "distinct frames over", length, "seconds");
assert.ok(seen.size >= 0.99 * 60 * length, "Check for a frozen capture");
const join = (inputs, tag, opts) =>
  inputs.map((_, i) => "[" + tag(i) + "]").join("") + "concat=n=" + inputs.length + opts;
const sound = [...filters, join(sounds, (i) => "a" + i, ":v=0:a=1")].join(";");
const loudness = command(
  [
    ...sounds.flat(),
    "-filter_complex",
    sound + ",ebur128=peak=true:framelog=verbose[a]",
    "-map",
    "[a]",
    "-f",
    "null",
    "-",
  ],
  true,
);
const integrated = Number(loudness.match(/\bI:\s+(-?\d+(?:\.\d+)?) LUFS/)?.[1]);
const peak = Number(loudness.match(/Peak:\s+(-?\d+(?:\.\d+)?) dBFS/)?.[1]);
assert.ok(Number.isFinite(integrated + peak));
const gain = Math.min(-17 - integrated, -2.5 - peak).toFixed(1);
console.log(integrated, "LUFS,", peak, "dBFS. Global gain", gain, "dB");
const video =
  join(videos, (i) => i + sounds.length + ":v", ":v=1:a=0") +
  (webm
    ? ",fps=30:round=up,scale=960:720:flags=lanczos+accurate_rnd+full_chroma_int"
    : ",scale=flags=accurate_rnd+full_chroma_int") +
  ":in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1[v]";
const filtersAV = [sound + ",volume=" + gain + "dB[a]", video].join(";");
command([
  "-y",
  ...sounds.flat(),
  ...videos.flat(),
  "-filter_complex",
  filtersAV,
  "-map",
  "[v]",
  "-map",
  "[a]",
  ...(webm
    ? [
        "-c:v",
        "libvpx-vp9",
        "-threads",
        "3",
        "-tile-columns",
        "1",
        "-row-mt",
        "1",
        "-deadline",
        "good",
        "-cpu-used",
        "4",
        "-b:v",
        "2200k",
        "-crf",
        "28",
        "-maxrate",
        "2900k",
        "-bufsize",
        "4400k",
        "-g",
        "60",
        "-c:a",
        "libopus",
        "-b:a",
        "112k",
      ]
    : [
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-profile:v",
        "high",
        "-level:v",
        "4.2",
        "-g",
        "120",
        "-keyint_min",
        "30",
        "-maxrate",
        "9600k",
        "-bufsize",
        "17400k",
        "-bsf:v",
        "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
      ]),
  "-force_key_frames",
  cuts.join(","),
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-metadata",
  "title=Grimpack — Choir of Teeth",
  "-metadata",
  "comment=v" + version + " · Torment gameplay recorded in Chromium with scripted input",
  out,
]);
const checked = command(
  [
    "-xerror",
    "-threads",
    "3",
    "-i",
    out,
    "-af",
    "ebur128=peak=true:framelog=verbose",
    "-progress",
    "pipe:2",
    "-f",
    "null",
    "-",
  ],
  true,
);
assert.equal(+[...checked.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1], length * (webm ? 30 : 60));
assert.ok(checked.includes("progress=end"));
console.log(checked.slice(checked.lastIndexOf("Summary:")));
console.log(out, fs.statSync(out).size, "bytes");
