/* Four counterfactuals per actual fork, all the way through the next
   boss. Each seed is an indivisible training or evaluation unit. */
"use strict";
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const path = require("node:path");
const { parentPort, isMainThread } = require("node:worker_threads");
const { trials } = require("./forks.js");
const { pool, save } = require("./study.js");
const Player = require("./player.js");
const Fates = require("../../road/fates.js");
const cap = (x) => Math.max(0, Math.min(1, x));
const pilots = ["reader", "patient", "touch", "reader", "touch", "patient"];
const routes = ["read", "careful", "random", "early", "read", "careful", "greed", "early"];
const start = 914400;
function assign(seed, work, fixed = seed < start + 576) {
  const i = seed < start ? (((seed - start) % 576) + 576) % 576 : seed - start;
  const block = Math.floor(i / 48);
  const order = Math.floor(i / 6);
  return {
    seed,
    work,
    profile: pilots[i % 6],
    route: routes[order % 8],
    // One of every six on Vigil. Rotate the shadowed column across
    // skills, map choices and orders in successive blocks.
    diff: (i + order + block) % 6 === 0 ? "vigil" : "torment",
    rules: fixed ? { order: (i + Math.floor(i / 12) + block) % 4 } : {},
  };
}
function run(job) {
  const rows = [],
    observations = [];
  const a = trials(job, (s) => {
    const best = Player.choose(s, "careful"),
      read = Player.choose(s, "read");
    const options = s.road.offers.flatMap((o) => [o, o.early]);
    observations.push(
      options.map((o) => {
        const x = Fates.features(s, o);
        if (!x.every(Number.isFinite))
          throw Error("Non-finite input at " + [job.seed, s.wave, x.findIndex((v) => !Number.isFinite(v))]);
        return { x, careful: +(o === best), read: +(o === read) };
      }),
    );
  });
  let width;
  for (const [i, f] of a.forks.entries()) {
    const block = observations[i];
    if (!block) throw Error("Missing observations");
    for (const [j, r] of f.cases.entries()) {
      const { x, careful, read } = block[j];
      width = x.length;
      const labels = [
        +!r.cleared,
        cap(r.fires / 2),
        1 - cap(r.hp / 100),
        1 - cap(r.min / 100),
        cap(r.blows / 70),
        r.stolen,
        +!r.first,
      ];
      const meta = [f.night, j, read, careful, +(f.chosen === j), r.fires, r.blows, job.seed];
      rows.push(...x, ...labels, ...meta);
    }
  }
  if (!rows.length) throw Error("Died before the first fork " + job.seed);
  save(job.work, "fates", job.seed, rows, width, 7, 8);
  delete a.work;
  return a;
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(start) },
      count: { type: "string", default: "576" },
      jobs: { type: "string", default: "4" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  fs.mkdirSync(v.work, { recursive: true });
  const end = Number(v.start) + Number(v.count);
  const jobs = [];
  const done = new Set();
  if (v.resume && fs.existsSync(v.output)) {
    const existing = fs.readFileSync(v.output, "utf8");
    const clean = existing.slice(0, existing.lastIndexOf("\n") + 1);
    if (clean !== existing) fs.writeFileSync(v.output, clean);
    for (const line of clean.trim().split("\n").filter(Boolean)) {
      const { seed } = JSON.parse(line);
      if (!fs.existsSync(path.join(v.work, "fates-" + seed + ".f32"))) throw Error("Missing samples " + seed);
      done.add(seed);
    }
  }
  for (let seed = +v.start; seed < end; seed++) if (!done.has(seed)) jobs.push(assign(seed, v.work));
  if (!jobs.length) return;
  if (end > start + 576 && !require("../../road/trained.js").raid)
    throw Error("The second batch requires the trained thief.");
  const out = fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" });
  const begin = Date.now();
  let n = done.size,
    forks = 0;
  await pool(
    jobs,
    +v.jobs,
    (data) => {
      out.write(JSON.stringify(data) + "\n");
      forks += data.forks.length;
      if (++n % 4 === 0 || n === +v.count)
        console.error(n + "/" + v.count, 4 * forks, "choices", Math.round((Date.now() - begin) / 1000) + "s");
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
module.exports = { run, assign };
