/* Matched battlefield trials. Choose a destination before shopping and
   keep it. Replay the exact dawn on the best three proposed layouts, in
   turn using each of four placement rules through the END of the fight.
   No layout gets a different blessing or a fresh pack draw. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const Engine = require("../../engine.js");
const Grounds = require("../../road/grounds.js");
const Player = require("./player.js");
const { play, pool, save } = require("./study.js");
const initial = 1804300;
const cap = (v) => Math.max(0, Math.min(1, v));
function assign(seed, work) {
  const i = seed - initial;
  const batch = Math.floor(i / 25);
  const a = 1 + (i % 5),
    b = 6 + (Math.floor(i / 5) % 5);
  const diff = (batch + (i % 5) + Math.floor(i / 5)) % 4 === 0 ? "vigil" : "torment";
  const profile = ["reader", "patient", "reader", "touch"][(i + Math.floor(batch / 4)) % 4];
  const route = ["read", "careful", "early", "greed", "random", "read", "careful", "early"][
    (i + batch + Math.floor(batch / 4)) % 8
  ];
  return { seed, profile, diff, route, nights: [a, b], work };
}
function snapshot(job, checkpoint, site, called, index) {
  const { seed, diff: difficulty, rules } = job;
  let x, rank, score;
  const landscape = (s, list) => {
    if (list[0].site.id !== site) return;
    if (list.length !== 3) throw Error("Expected three candidates");
    const plan = list[index];
    x = Grounds.features(s, plan);
    rank = plan.proposal;
    score = plan.score;
    if (!x.every(Number.isFinite))
      throw Error("Bad observation " + [seed, site, x.findIndex((t) => !Number.isFinite(t))]);
    return plan;
  };
  const game = Engine.create({ seed, difficulty, campaign: true, checkpoint, rules: { ...rules, landscape } });
  if (checkpoint && !game.travel(site, called)) throw Error("Missed the fork");
  const q = game.road.current;
  if (!x || q.proposal !== rank || q.site.id !== site || !!q.called !== called) throw Error("Wrong location");
  return { x, rank, score, saved: game.checkpoint(), arrival: game.player.hp, count: q.forecast.tickets.length };
}
function placements(night) {
  // The first shop has no carried units. Test a crossing placement
  // there. At a great bell, replace the fire guard with high perches.
  return [
    {},
    night === 1 ? { layout: "core" } : { stationary: true },
    { suggest: Player.profiles.skull.suggest },
    night % 5 ? { suggest: Player.profiles.flame.suggest } : { layout: "perches" },
  ];
}
function compare(job, before) {
  const { seed, diff, profile } = job;
  const { site, called, checkpoint, night } = before;
  const rules = placements(night);
  let width,
    alive = 0,
    draw,
    power,
    base,
    count,
    thefts = 0,
    damage = 0;
  const ranks = new Set(),
    rows = [];
  for (let i = 0; i < 3; i++) {
    const { x, rank, score, saved, arrival, count: n } = snapshot(job, checkpoint, site, called, i);
    ranks.add(rank);
    width = x.length;
    base ??= arrival;
    count ??= n;
    for (const [j, style] of rules.entries()) {
      const config = { ...job.config, ...style };
      // Only the *following* dawn can be abbreviated. Ledger rebuilds
      // the committed layout, order, equipment and the original draft.
      const r = play({
        seed,
        diff,
        profile,
        config,
        checkpoint: saved,
        stop: night,
        trace: true,
        rules: { ...job.rules, samples: 1, raids: false, director: false, council: false },
      });
      const first = r.nights[0];
      const pulls = r.cards.join("/");
      const levels = first.sites.map(([id, level]) => id + level).join("/");
      draw ??= pulls;
      power ??= levels;
      if (
        arrival !== base ||
        n !== count ||
        first.id !== site ||
        first.ground !== rank ||
        first.count !== n ||
        draw !== pulls ||
        levels !== power ||
        !!first.called !== called ||
        r.nights.length !== 1
      )
        throw Error("Unequal trials " + [seed, night, i, j, n, count, rank]);
      alive += +first.done;
      damage += first.loss;
      thefts += first.stolen;
      rows.push(
        ...x,
        cap(first.loss / 88),
        first.stolen,
        +!first.done,
        first.near,
        first.crowd,
        cap(first.silent / 14),
        seed,
        night,
        i,
        j,
        rank,
        score,
        +called,
        first.hot,
        first.loss,
        first.sec,
        first.min,
        first.shots,
        first.landed,
      );
    }
  }
  if (ranks.size !== 3) throw Error("Duplicate proposal");
  return { width, rows, alive, damage, stolen: thefts };
}
function openings(job) {
  const { nights } = job;
  const starts = [];
  let pending = null;
  play({ ...job, stop: nights.at(-1) }, (s, phase) => {
    if (phase === "fork" && nights.includes(s.wave + 1)) pending = s.checkpoint();
    if (phase !== "entry" || !nights.includes(s.wave + 1)) return;
    const plan = s.road.current;
    starts.push({ site: plan.site.id, called: !!plan.called, night: plan.site.night, checkpoint: pending });
    pending = null;
  });
  return starts;
}
function run(job) {
  const { seed, diff, profile, route, nights, work } = job;
  const starts = openings(job);
  const matches = starts.map((a) => compare(job, a));
  const tallies = (k) => matches.reduce((n, o) => n + o[k], 0);
  const rows = matches.flatMap((g) => g.rows);
  const name = path.join(work, "grounds-" + seed + ".f32");
  if (!matches.length) fs.writeFileSync(name, Buffer.from(new Uint32Array([109, 6, 19]).buffer));
  else {
    if (!matches.every((m) => m.width === 109)) throw Error("Feature drift");
    save(work, "grounds", seed, rows, 109, 6, 13);
  }
  return {
    seed,
    diff,
    profile,
    route,
    planned: nights,
    nights: starts.map((a) => a.night),
    boards: matches.length,
    trials: matches.length * 12,
    clears: tallies("alive"),
    stolen: tallies("stolen"),
    damage: tallies("damage"),
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(initial) },
      count: { type: "string", default: "1600" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  if (!require("../../road/trained.js").raid) throw Error("Fit the thief before collecting its battlefields");
  fs.mkdirSync(v.work, { recursive: true });
  const tasks = [];
  const end = +v.start + +v.count;
  const existing = v.resume && fs.existsSync(v.output) ? fs.readFileSync(v.output, "utf8") : "";
  const clean = existing.slice(0, existing.lastIndexOf("\n") + 1);
  if (clean !== existing) fs.truncateSync(v.output, Buffer.byteLength(clean));
  const done = new Set();
  for (const line of clean.trim().split("\n").filter(Boolean)) {
    const { seed, trials } = JSON.parse(line);
    if (done.has(seed) || seed < +v.start || seed >= end) throw Error("Mismatched jobs");
    if (fs.statSync(path.join(v.work, "grounds-" + seed + ".f32")).size !== 12 + trials * 128 * 4)
      throw Error("Bad file " + seed);
    done.add(seed);
  }
  for (let seed = +v.start; seed < end; seed++) if (!done.has(seed)) tasks.push(assign(seed, v.work));
  if (!tasks.length) return;
  const out = fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" });
  let n = done.size,
    count = 0;
  const begin = Date.now();
  await pool(
    tasks,
    +v.jobs,
    (r) => {
      out.write(JSON.stringify(r) + "\n");
      count += r.trials;
      if (++n % 5 === 0 || n === +v.count)
        console.error(n + "/" + v.count, count, "trials", Math.round((Date.now() - begin) / 1000) + "s");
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
module.exports = { assign, snapshot, compare, run, openings, placements };
