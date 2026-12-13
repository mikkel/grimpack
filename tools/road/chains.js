/* Replay one barricade decision across the marked approaches. Hold all
   other placements fixed and start the night without spending more ash.
   Every training label comes from the ensuing fight. No action labels. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const G = require("../../balance.js");
const Engine = require("../../engine.js");
const M = require("../../procession.js");
const Player = require("./player.js");
const Chains = require("../../road/chains.js");
const { play, pool, save } = require("./study.js");
const first = 3316110,
  width = 69,
  outputs = 10,
  extra = 15;
const hp = G.TERRAIN.barrierHp,
  limit = Math.ceil(hp / G.TERRAIN.chainWear);
function assign(seed, work) {
  const i = seed - first;
  const dice = G.rng(seed ^ 0xa4c71bc);
  const pick = (a) => a[Math.floor(dice() * a.length)];
  return {
    seed,
    work,
    profile: pick(["reader", "double", "patient", "touch", "double", "reader", "keep", "flame"]),
    route: pick(["read", "early", "read", "careful", "greed", "random"]),
    diff: dice() < 0.34 ? "vigil" : "torment",
    nights: [1 + (i % 3), 4 + (Math.floor(i / 3) % 3), 7 + (Math.floor(i / 9) % 4)],
    last: dice() < 0.49,
  };
}
function scenarios({ seed, profile, route, diff, nights, last }) {
  const selected = new Map();
  let raise;
  play({ seed, profile, route, diff, stop: nights.at(-1) }, (s, phase) => {
    if (phase !== "entry") return;
    raise ||= s.raise;
    s.raise = (c, r) => {
      const night = s.wave + 1;
      if (nights.includes(night) && (last || !selected.has(night))) {
        const choices = Chains.options(Chains.world(s), { c, r });
        if (choices.length >= 2) {
          assert.deepEqual(choices[0].wall, { c, r });
          selected.set(night, { night, checkpoint: s.checkpoint(), walls: choices.map((a) => a.wall) });
        }
      }
      return raise(c, r);
    };
  });
  return [...selected.values()];
}
function trial(job, point, k, observation) {
  const { seed, diff, profile, route } = job;
  const { night, checkpoint, walls } = point;
  const { c, r } = walls[observation];
  let wall,
    trips = 0,
    early = 0,
    specials = 0,
    thief = 0,
    cracks = 0,
    when = 0;
  const rules = {
    snare(line, e, crack) {
      if (line.wall !== wall) return;
      trips++;
      early += +(s.tick <= arrival);
      specials += +(!!e.elite || !!e.boss || e.type === "brute");
      thief += +(e === s.thief);
      cracks += +crack;
    },
  };
  const s = Engine.create({ campaign: true, seed, difficulty: diff, checkpoint, rules });
  const w = s.forecast.watch;
  const arrival = w?.arrive || 720;
  const line = M.link(s.map, s.towers, { c, r });
  const x = Chains.features(Chains.world(s), line);
  assert.equal(x.length, width);
  assert.ok(
    x.every(Number.isFinite),
    "Bad observation at " + [seed, night, k, c, r, x.findIndex((v) => !Number.isFinite(v))],
  );
  assert.ok(s.raise(c, r));
  wall = s.map.block(c, r);
  const actual = s.wires.find((a) => a.wall === wall);
  assert.equal(actual?.source, line.source);
  const crosses = M.intercept(actual, w);
  assert.equal(x[63] > 0, crosses);
  const before = s.stats.stolen,
    damage = () => Object.values(s.stats.received).reduce((a, b) => a + b, 0);
  const start = damage();
  const knight = Player.create(profile, route);
  assert.ok(s.begin());
  let cmd,
    stock = null;
  while (s.phase === "wave" && s.tick < 60 * 150) {
    if (s.tick % knight.interval === 0) cmd = knight.steer(s);
    s.step(cmd);
    cmd.knell = cmd.dash = false;
    if (wall.hp <= 0 && !when) when = s.tick;
    if (s.tick === arrival) stock = Math.max(0, wall.hp);
  }
  assert.notEqual(s.phase, "wave");
  assert.ok(trips <= limit && early <= trips);
  const lost = s.stats.stolen - before;
  const remaining = Math.max(0, wall.hp);
  // A run can end before the bell. Save its observation time to
  // distinguish a censored stake from a broken one in evaluation.
  const targets = [
    trips / limit,
    early / limit,
    +((stock ?? remaining) > 0),
    (stock ?? remaining) / hp,
    remaining / hp,
    Math.min(1, (when || s.tick) / 1800),
    +!!thief,
    +!!cracks,
    specials / limit,
    +(remaining > 0),
  ];
  const info = [
    seed,
    k,
    night,
    walls.length,
    observation,
    c,
    r,
    +crosses,
    arrival,
    s.tick,
    when,
    s.map.barriers.length,
    lost,
    damage() - start,
    +!!w,
  ];
  assert.equal(info.length, extra);
  return { values: [...x, ...targets, ...info], trips, thief, lost, when, early };
}
function run(job) {
  const { seed, work, profile, diff, route } = job;
  const boards = scenarios(job);
  const rows = [],
    verdicts = [];
  for (const [k, b] of boards.entries()) {
    const tests = b.walls.map((_, i) => trial(job, b, k, i));
    for (const t of tests) rows.push(...t.values);
    verdicts.push({
      night: b.night,
      snares: tests.map((t) => t.trips),
      loss: tests.map((t) => t.lost),
      caught: tests.map((t) => t.thief),
    });
  }
  if (rows.length) save(work, "chains", seed, rows, width, outputs, extra);
  else
    fs.writeFileSync(
      path.join(work, "chains-" + seed + ".f32"),
      Buffer.from(new Uint32Array([width, outputs, outputs + extra]).buffer),
    );
  return { seed, profile, diff, route, boards: verdicts, trials: rows.length / (width + outputs + extra) };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string" },
      count: { type: "string" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  v.start ??= String(first);
  v.count ??= "1920";
  const key = "chains";
  if (!require("../../road/trained.js").footwork) throw Error("Fit the Double before collecting chains");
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
    if (
      fs.statSync(path.join(v.work, key + "-" + seed + ".f32")).size !==
      12 + trials * (width + outputs + extra) * 4
    )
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
module.exports = { assign, scenarios, trial, run };
