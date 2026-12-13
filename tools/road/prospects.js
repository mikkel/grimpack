/* Collect public deployment previews on the same archived dawns as
   plots.js. Read each shortlist BEFORE travel. Save enough to verify
   the exact offer, order and map when joining the measured outcomes. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const { save, pool } = require("./study.js");
const { assign, openings } = require("./plots.js");
const Engine = require("../../engine.js");
const Grounds = require("../../road/grounds.js");
const { rehearse } = require("../../road/prospect.js");

function group(job, { site, called, checkpoint, night }) {
  const rows = [];
  function landscape(s, list) {
    if (list[0].site.id !== site) return;
    if (list.length !== 3) throw Error("Expected a complete shortlist");
    for (const [index, plan] of list.entries()) {
      const x = Grounds.features(s, plan);
      const v = rehearse(s, plan, Engine.planTowers);
      if (v.length !== 159 || !v.every(Number.isFinite) || x.length !== 109)
        throw Error("Invalid rehearsal on " + [job.seed, site, index]);
      rows.push(...v, ...x, job.seed, night, index, plan.proposal, plan.score, +called);
    }
  }
  Engine.create({ seed: job.seed, difficulty: job.diff, campaign: true, checkpoint, rules: { landscape } });
  if (rows.length !== 822) throw Error("Unable to recover shortlist " + [job.seed, site]);
  return rows;
}

function run(job) {
  const { work, seed } = job;
  const rows = openings(job).flatMap((entry) => group(job, entry));
  if (rows.length) save(work, "prospect", seed, rows, 159, 109, 6);
  else
    fs.writeFileSync(
      path.join(work, "prospect-" + seed + ".f32"),
      Buffer.from(new Uint32Array([159, 109, 115]).buffer),
    );
  return rows.length / 274;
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
  for (let i = 0; i < +v.count; i++) {
    const seed = +v.start + i;
    const file = path.join(v.work, "prospect-" + seed + ".f32");
    if (v.resume && fs.existsSync(file)) {
      const n = fs.statSync(file).size - 12;
      if (n >= 0 && n <= 274 * 6 * 4 && n % (274 * 3 * 4) === 0) continue;
      throw Error("Bad record at " + file);
    }
    tasks.push(assign(seed, v.work));
  }
  if (!tasks.length) return;
  const started = Date.now();
  let n = 0,
    plans = 0;
  await pool(
    tasks,
    +v.jobs,
    (size) => {
      plans += size;
      if (++n <= 4 || n % 8 === 0 || n === tasks.length)
        console.error(
          n + "/" + tasks.length,
          plans,
          "blueprints",
          Math.round((Date.now() - started) / 1000) + "s",
        );
    },
    __filename,
  );
}
if (!isMainThread && require.main === module) parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { group };
