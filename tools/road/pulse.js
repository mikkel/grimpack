/* The composer learns from uninterrupted combat. For each sample
   measure the next 45 and 90 ticks. On an early finish, keep events
   that really happened, with no actions or crowding after that. */
"use strict";
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const path = require("node:path");
const R = require("../../ritual.js");
const Hear = require("../../road/premonition.js");
const { play, pool, save } = require("./study.js");
const initial = 758100;
const pilots = ["reader", "patient", "touch", "skull", "flame", "keep", "walker", "easy", "pilgrim", "apprentice"];
function assign(seed, work) {
  const n = seed - initial;
  const profile = pilots[n % 10];
  const run = Math.floor(n / 10);
  const diff = (n % 10 >= 6 ? run % 4 !== 3 : (run + (n % 10)) % 4 === 3) ? "vigil" : "torment";
  const rules = n < 320 ? { order: (n + run) % 4 } : {};
  return {
    seed,
    work,
    diff,
    profile,
    route: ["read", "early", "random", "careful", "greed"][(run + n) % 5],
    rules,
  };
}
function observe() {
  const rows = [],
    queue = [];
  let width;
  function label(s, event) {
    if (event !== "step" && event !== "exit") return;
    if (s.tick % 9 && event !== "exit") return;
    const strikes = s.stats.hits + s.stats.blocks;
    const moves = s.stats.dashes + s.stats.knells;
    const d = event === "exit" ? 0 : Hear.density(s);
    for (const sample of queue) {
      const since = s.tick - sample.tick;
      const hit = +(strikes > sample.strikes);
      if (since <= 45 || sample.hit == null) {
        sample.hit = hit;
        sample.action = +(hit || moves > sample.moves);
      }
      // Mean observed crowd at 0.45, 0.60, ..., 1.20 seconds.
      if (since >= 27 && since <= 72) sample.crowd += d / 6;
    }
    while (queue.length && (s.tick - queue[0].tick >= 90 || event === "exit")) {
      const q = queue.shift();
      rows.push(
        ...q.x,
        q.hit,
        +(strikes > q.strikes),
        q.action,
        q.crowd,
        q.before,
        q.pressure,
        s.wave,
        q.tick,
        s.seed,
      );
    }
    if (event === "exit" || s.tick < 27) return;
    const x = Hear.features(s);
    width = x.length;
    queue.push({ x, tick: s.tick, strikes, moves, crowd: 0, before: d, pressure: R.pressure(s) });
  }
  return {
    label,
    finish(work, seed) {
      if (queue.length) throw Error("Unfinished watch");
      save(work, "pulse", seed, rows, width, 4, 5);
      return { width, rows: rows.length / (width + 9) };
    },
  };
}
function run(o) {
  const collector = observe();
  const r = play(o, collector.label);
  return { seed: r.seed, diff: r.diff, profile: r.profile, night: r.night, ...collector.finish(o.work, o.seed) };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(initial) },
      count: { type: "string", default: "320" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const end = +v.start + +v.count;
  if (end > initial + 320 && !require("../../road/trained.js").raid)
    throw Error("Second batch needs the trained raids");
  fs.mkdirSync(v.work, { recursive: true });
  const jobs = [];
  for (let seed = +v.start; seed < end; seed++) {
    if (v.resume && fs.existsSync(path.join(v.work, "pulse-" + seed + ".f32"))) continue;
    jobs.push(assign(seed, v.work));
  }
  if (!jobs.length) return;
  const out = fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" });
  const start = Date.now();
  let n = 0,
    count = 0;
  await pool(
    jobs,
    +v.jobs,
    (r) => {
      out.write(JSON.stringify(r) + "\n");
      count += r.rows;
      if (++n % 10 === 0 || n === jobs.length)
        console.error(n + "/" + jobs.length, count, "samples", Math.round((Date.now() - start) / 1000) + "s");
    },
    __filename,
  );
  out.end();
}
if (!isMainThread && require.main === module) parentPort.on("message", (o) => parentPort.postMessage(run(o)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { assign, observe, run };
