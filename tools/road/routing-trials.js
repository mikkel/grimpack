/* Does changing only ParticleGAN's routing change the battle?
   First play a real campaign. At each reached dawn, restore the same
   knight, deal and defenses four times. The controls may react. No
   intervention is active at the fork or during the draft. Node only. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const Nets = require("../../road/nets.js");
const models = require("../../road/trained.js");
const sides = { knight: ["stride", "opportunity", "footwork"], pack: ["pursuit", "cord", "calls"] };
const selection = [...sides.knight, ...sides.pack];
const hash = (text) => createHash("sha256").update(text).digest("hex");
const bundle = hash(JSON.stringify(models));
const order = ["live", "fixedKnight", "fixedPack", "fixedBoth"];
// Zero all query logits and log masses to give the *same* table rows
// equal weight at every decision. Context still flows to the decoder.
// Use a separate copy so the shipped policy is always intact.
function fixed(model) {
  const zero = (words) => Buffer.alloc(Buffer.byteLength(words, "base64")).toString("base64");
  const [n, m, w] = model.query;
  return { ...model, query: [n, m, zero(w)], mass: zero(model.mass) };
}
function instrument() {
  const factory = Nets.routed;
  const slots = new Map(selection.map((name) => [models[name], name]));
  const installed = new Set();
  let counter,
    mask = 0;
  function routed(model, silent) {
    const name = slots.get(model);
    const live = factory(model, silent);
    if (!name) return live;
    installed.add(name);
    const flat = factory(fixed(model), silent);
    const bit = sides.knight.includes(name) ? 1 : 2;
    return Object.assign((x) => {
      if (counter) counter[name]++;
      return mask & bit ? flat(x) : live(x);
    }, live);
  }
  return {
    routed,
    installed,
    start(index) {
      assert.ok(Number.isInteger(index) && order[index]);
      counter = Object.fromEntries(selection.map((name) => [name, 0]));
      mask = index;
    },
    stop() {
      const answer = counter;
      counter = null;
      mask = 0;
      return answer;
    },
  };
}
function worker() {
  // Load only this worker's engine against paired forwards. Other
  // workers, the runner and anything imported later use normal weights.
  assert.ok(
    selection.every((k) => models[k]),
    "Incomplete battle bundle",
  );
  const comparison = instrument();
  const original = Nets.routed;
  let play;
  try {
    Nets.routed = comparison.routed;
    play = require("./study.js").play;
  } finally {
    Nets.routed = original;
  }
  assert.deepEqual(comparison.installed, new Set(selection));
  parentPort.on("message", (job) => parentPort.postMessage(replay(job, play, comparison)));
}
function opening(s) {
  const p = s.player;
  return [
    s.wave,
    s.road.current.site.id,
    s.road.current.proposal,
    s.unspawned,
    s.ashes,
    p.x,
    p.y,
    p.hp,
    p.dmg,
    p.rate,
    s.lights.slice(),
    s.collection.map((c) => c.id),
    s.towers.map((t) => [t.x, t.y, t.level, t.type, t.rarityIdx]),
    s.map.barriers.map((t) => [t.c, t.r, t.hp]),
  ];
}
const fields = [
  "done",
  "loss",
  "stolen",
  "hpOut",
  "min",
  "hits",
  "near",
  "crowd",
  "sec",
  "shots",
  "landed",
  "leads",
  "turned",
  "reassigned",
  "spells",
  "cuts",
  "binds",
];
function summarize(night) {
  const v = Object.fromEntries(fields.map((k) => [k, +night[k]]));
  assert.ok(Object.values(v).every(Number.isFinite));
  return v;
}
function replay(job, play, comparison) {
  const visits = [];
  const base = play(job, (s, phase) => {
    if (phase === "entry") visits.push({ checkpoint: s.checkpoint() });
    if (phase === "step" && s.tick === 0) visits.at(-1).initial = opening(s);
  });
  assert.equal(base.nights.length, visits.length);
  const nights = visits.map(({ initial, checkpoint }, i) => {
    assert.ok(initial && checkpoint);
    const cases = order.map((_, index) => {
      let started = false;
      const match = play({ ...job, checkpoint, stop: i + 1 }, (s, phase) => {
        if (phase !== "step" || started) return;
        assert.equal(s.tick, 0);
        assert.deepEqual(opening(s), initial, "A trial changed the opening position or gear");
        comparison.start(index);
        started = true;
      });
      const reads = comparison.stop();
      assert.ok(started);
      assert.equal(match.nights.length, 1);
      const night = match.nights[0];
      assert.equal(night.night, i + 1);
      if (!index) assert.deepEqual(night, base.nights[i], "Failed to reproduce a live night");
      return { ...summarize(night), reads };
    });
    return { night: i + 1, site: base.nights[i].id, start: hash(JSON.stringify(initial)), cases };
  });
  return { ...job, bundle, nights, won: base.won };
}
async function main() {
  const { pool } = require("./study.js");
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7385000" },
      count: { type: "string", default: "180" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  assert.ok(v.output && Number.isSafeInteger(+v.start) && Number.isSafeInteger(+v.count) && +v.count > 0);
  const jobs = Array.from({ length: +v.count }, (_, i) => ({
    seed: +v.start + i,
    diff: "torment",
    profile: "double",
    route: "counsel",
  }));
  const done = new Set();
  if (v.resume && fs.existsSync(v.output)) {
    const raw = fs.readFileSync(v.output, "utf8");
    for (const row of raw
      .slice(0, raw.lastIndexOf("\n") + 1)
      .split("\n")
      .filter(Boolean)) {
      const { seed, diff, profile, route, bundle: sha } = JSON.parse(row);
      assert.deepEqual({ seed, diff, profile, route }, jobs[seed - v.start]);
      assert.equal(sha, bundle);
      assert.ok(!done.has(seed));
      done.add(seed);
    }
    fs.truncateSync(v.output, Buffer.byteLength(raw.slice(0, raw.lastIndexOf("\n") + 1)));
  } else fs.writeFileSync(v.output, "", { flag: "wx" });
  const begin = Date.now();
  await pool(
    jobs.filter((j) => !done.has(j.seed)),
    +v.jobs,
    (row) => {
      assert.equal(row.bundle, bundle);
      assert.ok(!done.has(row.seed));
      fs.appendFileSync(v.output, JSON.stringify(row) + "\n");
      done.add(row.seed);
      if (done.size % 5 === 0 || done.size === jobs.length)
        console.error(done.size + "/" + jobs.length, Math.round((Date.now() - begin) / 1000) + "s");
    },
    __filename,
  );
}
if (require.main === module) {
  if (isMainThread)
    main().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
  else worker();
}
module.exports = { bundle, selection, sides, order, instrument, fixed };
