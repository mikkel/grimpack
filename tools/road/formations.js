/* At each pre-draft position play through the shop four times. Keep the
   same cards, upgrades and wall budget. The label is the rule that placed
   those towers, even if another rule would do exactly the same thing.
   No pixels, assists, mouse input or controller state are recorded. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { isMainThread, parentPort } = require("node:worker_threads");
const { parseArgs } = require("node:util");
const { play, pool, save } = require("./study.js");
const Engine = require("../../engine.js");
const Player = require("./player.js");
const Strategy = require("../../road/stratagem.js");
const Raid = require("../../road/raid.js");
const start = 794400;
function assign(seed, work) {
  const i = seed - start;
  const profile = ["reader", "keep", "skull", "flame", "mixed", "center", "touch", "bare"][i % 8];
  const route = ["read", "early", "random", "greed", "careful"][(i + Math.floor(i / 8)) % 5];
  const diff = Math.floor(i / 8) % 3 === 2 ? "vigil" : "torment";
  const rules = { order: (i + Math.floor(i / 8)) % 4 };
  return { seed, work, profile, route, diff, rules, stop: 8 };
}
function run(job) {
  const { seed, work } = job;
  const rows = [];
  let width,
    boards = 0,
    skipped = 0;
  const layouts = [
    {},
    { stationary: true },
    { suggest: Player.profiles.skull.suggest },
    { suggest: Player.profiles.flame.suggest },
  ];
  const control = layouts.map((o) => Player.create("reader", "read", { ...o, noWalls: seed % 5 === 1 }));
  const base = play(job, (s, event) => {
    if (event !== "entry" || !s.forecast.watch) return;
    const before = s.checkpoint();
    const group = control.map((player) => {
      const next = Engine.create({ checkpoint: before, rules: job.rules });
      player.build(next);
      if (next.phase !== "wave") throw Error("Draft incomplete");
      return {
        draft: next.collection.map((p) => p.id + p.rarityIdx).join(" "),
        x: Strategy.formation(next).footprint,
      };
    });
    if (group.some((o) => o.draft !== group[0].draft)) throw Error("Cards varied at " + seed);
    if (!group[0].x) {
      skipped++;
      return;
    }
    boards++;
    for (const [j, { x }] of group.entries()) {
      width = x.length;
      rows.push(...x, ...Raid.styles.map((_, i) => +(i === j)), s.wave + 1, j, seed);
    }
  });
  if (!boards) throw Error("No attack tower at " + seed);
  save(work, "habit", seed, rows, width, 4, 3);
  return { seed, width, boards, skipped, done: base.done, profile: job.profile, diff: job.diff };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(start) },
      count: { type: "string", default: "512" },
      jobs: { type: "string", default: "2" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  fs.mkdirSync(v.work, { recursive: true });
  const tasks = [];
  for (let i = 0; i < +v.count; i++) {
    const seed = +v.start + i;
    if (v.resume && fs.existsSync(path.join(v.work, "habit-" + seed + ".f32"))) continue;
    tasks.push(assign(seed, v.work));
  }
  if (!tasks.length) return;
  const out = fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" });
  const begin = Date.now();
  let n = 0,
    boards = 0;
  await pool(
    tasks,
    +v.jobs,
    (data) => {
      out.write(JSON.stringify(data) + "\n");
      boards += data.boards;
      if (++n % 8 === 0 || n === tasks.length)
        console.error(
          n + "/" + tasks.length,
          4 * boards,
          "layouts",
          Math.round((Date.now() - begin) / 1000) + "s",
        );
    },
    __filename,
  );
  out.end();
}
if (!isMainThread && require.main === module) parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { assign, run };
