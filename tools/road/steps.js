/* Explore ordinary legal steps in real campaigns. Collect what happens
   over the next 0.2, 0.4 and 0.7 seconds. The earlier knight's ranks
   control exploration only. They are not model inputs or targets. */
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const { play, pool, save } = require("./study.js");
const G = require("../../balance.js");
const Feet = require("../../road/footwork.js");
const { density } = require("../../road/premonition.js");
const initial = 3821900;
function assign(seed, work) {
  const i = seed - initial;
  const r = G.rng(seed ^ 0x11643fa5);
  const route = ["read", "greed", "careful", "early", "random"][Math.floor(5 * r())];
  const profile = ["reader", "patient", "touch", "reader", "skull", "flame", "reader", "reader"][i % 8];
  const diff = (Math.floor(i / 8) + i) % 4 === 0 ? "vigil" : "torment";
  return { seed, work, diff, profile, route };
}
function run(job) {
  const r = G.rng(job.seed ^ 0x42210afa);
  const queue = [],
    rows = [];
  const health = (s) => Object.values(s.stats.received).reduce((v, k) => v + k, 0);
  const hits = (s) => s.stats.hits + s.stats.blocks;
  let overrides = 0;
  const length = 45;
  function select(view) {
    const { s, winner, choices, scene } = view;
    // Most of each run still follows a skilled policy. Restrict the
    // randomisation to encounters and use an independent random stream.
    if (!scene.enemies.length && !scene.shots.length && !scene.blasts.length && !scene.urgent) return winner;
    const ranked = choices.slice().sort((a, b) => b.value - a.value);
    const u = r();
    const choice = ranked[u < 0.68 ? 0 : u < 0.83 ? 1 : Math.floor(r() * ranked.length)];
    overrides += +(choice.input !== winner);
    const x = Feet.features(view, choice);
    if (x.length !== length || !x.every(Number.isFinite))
      throw Error("Bad step " + [x.length, x.findIndex((q) => !Number.isFinite(q))]);
    queue.push({
      x,
      hits: hits(s),
      damage: health(s),
      tick: s.tick,
      night: s.wave,
      other: +(choice.input !== winner),
      danger: choice.danger,
      crowd: 0,
      contacts: [0, 0, 0],
    });
    return choice.input;
  }
  function see(s, event) {
    if (!queue.length || !(event === "step" || event === "exit")) return;
    if (event === "step" && s.tick % 6) return;
    const strikes = hits(s),
      crowd = event === "step" ? density(s) : 0;
    for (const sample of queue) {
      const age = s.tick - sample.tick;
      const cut = +(strikes > sample.hits);
      // At the end a loss or a win has no further contacts.
      if (age <= 12) sample.contacts[0] = cut;
      if (age <= 24) sample.contacts[1] = cut;
      sample.contacts[2] = cut;
      if (age >= 12) sample.crowd += crowd / 6;
    }
    while (queue.length && (event === "exit" || s.tick - queue[0].tick >= 42)) {
      const b = queue.shift();
      rows.push(
        ...b.x,
        ...b.contacts,
        Math.min(1, (health(s) - b.damage) / 36),
        b.crowd,
        b.danger,
        b.other,
        b.night,
        b.tick,
        job.seed,
      );
    }
  }
  const result = play({ ...job, config: { footwork: select } }, see);
  if (queue.length) throw Error("Unfinished roll");
  save(job.work, "footwork", job.seed, rows, length, 5, 5);
  return {
    seed: job.seed,
    profile: job.profile,
    diff: job.diff,
    night: result.night,
    won: result.won,
    overrides,
    rows: rows.length / (length + 10),
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(initial) },
      count: { type: "string", default: "1280" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const end = +v.start + +v.count;
  fs.mkdirSync(v.work, { recursive: true });
  const jobs = [];
  const done = new Set();
  if (v.resume && fs.existsSync(v.output)) {
    const log = fs.readFileSync(v.output, "utf8");
    const rows = log.slice(0, log.lastIndexOf("\n") + 1);
    if (rows !== log) fs.truncateSync(v.output, Buffer.byteLength(rows));
    for (const line of rows.split("\n").filter(Boolean)) {
      const r = JSON.parse(line),
        job = assign(r.seed, v.work);
      const pathName = path.join(v.work, "footwork-" + r.seed + ".f32");
      if (
        r.seed < +v.start ||
        r.seed >= end ||
        done.has(r.seed) ||
        r.profile !== job.profile ||
        r.diff !== job.diff ||
        !r.rows ||
        fs.statSync(pathName).size !== 12 + r.rows * 55 * 4
      )
        throw Error("Mismatched campaign " + r.seed);
      done.add(r.seed);
    }
  }
  for (let seed = +v.start; seed < end; seed++) {
    if (done.has(seed)) continue;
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
module.exports = { assign, run };
