/* Rebuild each placement from the matched battlefield experiment.
   Consumer checks the exact 109 public blueprint features and six
   identifiers against the corresponding result BEFORE joining rows.
   Run on the same version as plots.js, with this observer added. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { isMainThread, parentPort } = require("node:worker_threads");
const { pool, save } = require("./study.js");
const { assign, openings, snapshot, placements } = require("./plots.js");
const Player = require("./player.js");
const Engine = require("../../engine.js");
const Formation = require("../../road/garrison.js");

function group(job, before) {
  const { seed, diff, profile, route } = job;
  const { site, night, called, checkpoint } = before;
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const { x, rank, saved } = snapshot(job, checkpoint, site, called, i);
    let invariant;
    for (const [j, style] of placements(night).entries()) {
      const state = Engine.create({
        checkpoint: saved,
        rules: { ...job.rules, samples: 1, raids: false, director: false, council: false },
      });
      const pilot = Player.create(profile, route, { ...job.config, ...style });
      let v;
      pilot.build(state, (key, ...args) => {
        if (key === "begin") {
          if (state.phase !== "build" || state.pack || state.hand.length || state.wave !== night - 1)
            throw Error("Incomplete formation");
          const stationary = Formation.context(state);
          const line = Formation.positions(state);
          if (stationary.length !== 36 || line.length !== 53) throw Error("Unexpected dimensions");
          const sig = JSON.stringify(stationary);
          invariant ??= sig;
          if (invariant !== sig) throw Error("Mismatched company " + [seed, night, i, j]);
          v = stationary.concat(line);
        }
        if (!state[key](...args)) throw Error("Illegal " + key);
      });
      if (state.phase !== "wave" || !v || !v.every(Number.isFinite))
        throw Error("Invalid defense " + [seed, night, i, j]);
      rows.push(...v, ...x, seed, night, i, j, rank, +called);
    }
  }
  return rows;
}
function run(job) {
  const { seed, work } = job;
  const starts = openings(job);
  const rows = starts.flatMap((before) => group(job, before));
  const file = path.join(work, "defense-" + seed + ".f32");
  if (rows.length) save(work, "defense", seed, rows, 89, 109, 6);
  else fs.writeFileSync(file, Buffer.from(new Uint32Array([89, 109, 115]).buffer));
  return { seed, boards: starts.length * 3, trials: rows.length / 204 };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "1804300" },
      count: { type: "string", default: "1600" },
      work: { type: "string" },
      jobs: { type: "string", default: "2" },
      resume: { type: "boolean" },
    },
  });
  fs.mkdirSync(v.work, { recursive: true });
  const tasks = [];
  for (let k = 0; k < +v.count; k++) {
    const seed = +v.start + k;
    const filename = path.join(v.work, "defense-" + seed + ".f32");
    if (v.resume && fs.existsSync(filename)) {
      const bytes = fs.statSync(filename).size - 12;
      if (bytes >= 0 && bytes <= 204 * 24 * 4 && bytes % (204 * 12 * 4) === 0) continue;
      throw Error("Corrupt record " + filename);
    }
    tasks.push(assign(seed, v.work));
  }
  if (!tasks.length) return;
  const start = Date.now();
  let count = 0,
    trials = 0;
  await pool(
    tasks,
    +v.jobs,
    (r) => {
      trials += r.trials;
      if (++count < 4 || count % 8 === 0 || count === tasks.length)
        console.error(count + "/" + tasks.length, trials, "trials", Math.round((Date.now() - start) / 1000) + "s");
    },
    __filename,
  );
}
if (!isMainThread && require.main === module) parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (require.main === module)
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
module.exports = { group };
