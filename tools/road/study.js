/* Complete campaigns through legal player input on the real engine.
   A worker writes a result only when the knight actually wins or falls.
   Input policy names are never visible to the game. */
"use strict";
const fs = require("node:fs");
const { revision, measured, identify } = require("./revision.js");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { Worker, parentPort, isMainThread } = require("node:worker_threads");
const G = require("../../balance.js");
const Engine = require("../../engine.js");
const Player = require("./player.js");
const Vision = require("../../tracking.js");
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sum = (obj) => Object.values(obj).reduce((v, x) => v + x, 0);
function save(work, name, seed, rows, inputs, outputs, extra = 0) {
  const shape = new Uint32Array([inputs, outputs, outputs + extra]);
  if (!rows.length || rows.length % (inputs + outputs + extra) || !rows.every(Number.isFinite))
    throw Error("Invalid " + name + " samples at " + seed);
  fs.writeFileSync(
    path.join(work, name + "-" + seed + ".f32"),
    Buffer.concat([Buffer.from(shape.buffer), Buffer.from(new Float32Array(rows).buffer)]),
  );
}
function observer() {
  const waiting = [],
    rows = [];
  let width;
  function sight(tick, x, y, input, base) {
    waiting.push({ tick, x, y, input, base, labels: [] });
    width = input.length;
  }
  function label(s) {
    if (!s.tick) waiting.length = 0;
    for (const o of waiting) {
      const age = s.tick - o.tick,
        idx = Vision.horizons.indexOf(age / Vision.interval);
      if (idx < 0) continue;
      const scale = Vision.scales[idx];
      o.labels.push(
        (s.player.x - o.x - o.base[2 * idx]) / scale,
        (s.player.y - o.y - o.base[2 * idx + 1]) / scale,
      );
    }
    while (waiting.length && s.tick - waiting[0].tick >= Vision.interval * Vision.horizons.at(-1)) {
      const o = waiting.shift();
      rows.push(...o.input, ...o.labels, ...o.base.map((v, i) => v / Vision.scales[i >> 1]));
    }
  }
  return { sight, label, finish: (work, seed) => save(work, "pursuit", seed, rows, width, 6, 6) };
}
// Lab-only dose comparison. Keep the live difficulty object immutable.
function amplify(diff, night, drill) {
  const old = G.DIFFS[diff];
  const heat = Math.max(0, (night - 2) / 8);
  const speed = 1 + (drill.shots || 0) * heat;
  return {
    ...old,
    extraSpeed: old.extraSpeed + (drill.speed || 0),
    extraHP: old.extraHP + (drill.armor || 0),
    thief: old.thief * (1 + (drill.theft || 0) * heat),
    shots: Object.fromEntries(
      Object.entries(old.shots).map(([k, v]) => [k, k === "reflectRadius" ? v : Math.round(v * speed)]),
    ),
  };
}
function play(
  {
    seed,
    diff = "torment",
    id = "road",
    profile = "adept",
    route = "read",
    rules = {},
    config = {},
    horde = "hunt",
    work = null,
    observe = false,
    record = false,
    learn = false,
    trace = false,
    drill = null,
    checkpoint = null,
    decision = null,
    stop = 10,
  },
  watch,
) {
  const control = Player.create(profile, route, config);
  const sensor = observe ? observer() : null;
  const reading = learn ? require("./reading.js").create() : null;
  const s = Engine.create({
    seed,
    difficulty: diff,
    horde,
    campaign: true,
    checkpoint,
    rules: { ...rules, sight: sensor?.sight, dealt: reading?.dealt },
  });
  const p = s.player,
    nights = [],
    rows = [];
  let width;
  for (let i = s.wave; i < stop; i++) {
    if (s.phase === "road") {
      if (watch) watch(s, "fork");
      const choice = decision || control.choose(s);
      decision = null;
      if (!s.travel(choice.site.id, !!choice.called)) throw Error("Bad fork " + seed);
    }
    const plan = s.road.current;
    if (drill) s.diff = amplify(diff, i + 1, drill);
    if (watch) watch(s, "entry");
    control.build(s);
    if (s.phase !== "wave" || s.wave !== i + 1) throw Error("Preparation failed at " + seed + " " + i);
    reading?.start(s);
    const stats = { ...s.stats },
      income = sum(s.stats.received),
      damage = sum(s.stats.damage),
      pre = { ...s.stats.damage };
    const result = {
      night: i + 1,
      id: plan.site.id,
      region: plan.site.region,
      pattern: plan.assault.pattern,
      first: plan.assault.first,
      branch: plan.gift,
      called: plan.called?.code,
      skipped: plan.passed?.code,
      debt: plan.band.map((b) => b.code).join(""),
      forecast: plan.prediction?.map((x) => +x.toFixed(3)),
      count: s.unspawned,
      hp: Math.ceil(p.hp),
      fires: s.lights.filter(Boolean).length,
      towers: s.towers.length,
      perches: s.towers.filter((t) => s.map.perch(t.x, t.y)).length,
      wires: s.wires.length,
    };
    if (trace) {
      result.sites = s.towers.map((t) => [t.type, t.level, t.x, t.y]);
      result.debts = s.road.shadows.map((x) => x.id);
      result.ground = plan.proposal;
      result.land = plan.map.field.kind;
      result.arch = plan.site.form;
      result.sign = plan.site.name;
      result.journey = plan.outlook;
      result.coverage = +plan.survey.gain.toFixed(3);
      result.gates = plan.survey.choices;
      result.versus = plan.survey.value;
      result.thief = plan.forecast.watch?.id;
    }
    let cmd = {},
      min = p.hp,
      boss = 0,
      peak = 0,
      last = 0,
      seconds = 0,
      near = 0,
      hot = 0,
      urgent = 0,
      idle = 0,
      quiet = 0,
      crowd = 0,
      moving = 0;
    while (s.phase === "wave" && s.tick < 60 * 150) {
      if (sensor && s.tick % Vision.interval === 0) sensor.label(s);
      if (watch) watch(s, "step");
      reading?.step(s);
      if (s.tick % control.interval === 0) cmd = control.steer(s);
      s.step(cmd);
      cmd.knell = cmd.dash = false;
      if (!Number.isFinite(p.x + p.y + p.hp)) throw Error("Numeric failure at " + seed);
      min = Math.min(min, p.hp);
      if (s.boss) boss++;
      peak = Math.max(peak, s.enemies.length);
      if (s.enemies.length > 4 || s.pending.length || s.unspawned || s.boss) last = s.tick;
      if (s.tick % 6 || s.tick < 60) continue;
      seconds++;
      if (Math.hypot(p.vx, p.vy) > 60) moving++;
      let enemies = 0,
        spell = false;
      for (const e of s.enemies) {
        if (e.hiddenNow) continue;
        if (gap(e, p) < e.r + 124) enemies++;
        if (e.chargeT > 0 || e.windT > 0 || e.volley || e.aimAngle != null) spell = true;
      }
      const active =
        enemies || s.ebolts.some((b) => gap(b, p) < 132) || s.blasts.some((b) => gap(b, p) < b.r + 94);
      if (active) near++;
      if (enemies > 2) crowd++;
      if (s.thief || s.hands.length || (s.peal && !s.peal.passed)) urgent++;
      if (active || spell || s.hands.length || (s.peal && !s.peal.passed)) {
        hot++;
        quiet = 0;
      } else idle = Math.max(idle, ++quiet);
    }
    if (s.phase === "wave") throw Error("Timeout " + [seed, i, s.enemies.map((e) => e.type)].join(" "));
    const hit = sum(s.stats.received) - income;
    const amount = (k) => s.stats[k] - stats[k];
    const volley = s.volley;
    const ratio = (k) => +(k / Math.max(1, seconds)).toFixed(4);
    Object.assign(result, {
      sec: +s.waveTime.toFixed(1),
      boss: +(boss / 60).toFixed(2),
      tail: +((s.tick - last) / 60).toFixed(2),
      hpOut: Math.ceil(p.hp),
      min: Math.ceil(min),
      loss: Math.round(hit),
      hits: amount("hits"),
      blocks: amount("blocks"),
      stolen: amount("stolen"),
      protected: amount("saves"),
      dashes: amount("dashes"),
      trips: amount("snares"),
      shots: volley.launches,
      towersRead: volley.reads,
      landed: volley.landed,
      hitsByBolts: volley.hits,
      turned: volley.turns,
      leads: volley.leads,
      savedShot: volley.saved,
      reassigned: volley.swaps,
      read: volley.assessments,
      delayed: volley.bells,
      spells: volley.cords,
      cuts: volley.cut,
      averted: volley.earlyCuts,
      binds: volley.bound,
      silent: +(volley.silentTicks / 60).toFixed(2),
      targets: volley.targets,
      peak,
      quiet: idle / 10,
      hot: ratio(hot),
      near: ratio(near),
      crowd: ratio(crowd),
      urgent: ratio(urgent),
      moving: ratio(moving),
      ash: s.ashes,
      dmg: Math.round(sum(s.stats.damage) - damage),
      done: s.phase === "road" || s.phase === "win",
    });
    if (trace) {
      result.by = volley.by;
      result.hunt = s.hunt?.counts;
      result.damage = Object.fromEntries(
        Object.keys(s.stats.damage).map((k) => [k, Math.round(s.stats.damage[k] - (pre[k] || 0))]),
      );
      result.features = plan.features;
      result.order = plan.raid;
      result.decision = plan.strategy;
      result.opening = s.stats.nights.at(-1)?.formation;
    }
    if (record) {
      rows.push(...plan.features, result.near, Math.min(1, hit / 45), result.stolen);
      width = plan.features.length;
    }
    nights.push(result);
    reading?.end(s);
    if (watch) watch(s, "exit");
    if (s.phase !== "road") break;
  }
  if (record) save(work, "director", seed, rows, width, 3);
  if (sensor) sensor.finish(work, seed);
  reading?.finish(work, seed, save);
  return {
    id,
    seed,
    diff,
    profile,
    route,
    horde,
    won: s.phase === "win",
    done: s.stats.nights.length,
    night: s.wave,
    lights: s.lights.filter(Boolean).length,
    lost: s.stats.stolen,
    hits: s.stats.hits,
    hurt: Math.round(sum(s.stats.received)),
    cause: s.stats.cause,
    kills: s.kills,
    time: Math.round(s.time),
    cards: s.collection.map((c) => c.id),
    nights,
  };
}
async function pool(jobs, parallel, onResult, script = __filename) {
  if (!jobs.length || !Number.isInteger(parallel) || parallel < 1) throw Error("Invalid batch");
  let cursor = 0;
  const workers = Array.from({ length: Math.min(parallel, jobs.length) }, () => new Worker(script));
  try {
    await Promise.all(
      workers.map(
        (worker) =>
          new Promise((resolve, reject) => {
            const next = () => (cursor < jobs.length ? worker.postMessage(jobs[cursor++]) : resolve());
            worker.once("error", reject);
            worker.on("message", (row) => {
              try {
                onResult(row);
                next();
              } catch (e) {
                reject(e);
              }
            });
            next();
          }),
      ),
    );
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
}
function identity(job) {
  return JSON.stringify([job.seed, job.diff, job.id]);
}
function signature(job) {
  const { work, ...policy } = job;
  return createHash("sha256")
    .update(JSON.stringify([revision(), policy]))
    .digest("hex");
}
// The seed is crossed with each mode and policy. Refuse to silently
// combine arms, or repeat a finished run after an interrupted append.
function remaining(batch, existing = "") {
  const all = new Map();
  for (const job of batch) {
    const id = identity(job);
    if (!job.id || all.has(id)) throw Error("Missing or duplicate campaign id " + id);
    all.set(id, job);
  }
  const clean = existing.slice(0, existing.lastIndexOf("\n") + 1);
  for (const line of clean.split("\n").filter(Boolean)) {
    const row = JSON.parse(line);
    const id = identity(row);
    if (row.revision) identify([{ revision: revision() }, row]);
    if (!all.has(id) || row.configHash !== signature(all.get(id))) throw Error("Campaign mismatch " + id);
    all.delete(id);
  }
  return { jobs: [...all.values()], clean };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "782400" },
      count: { type: "string", default: "8" },
      jobs: { type: "string", default: "4" },
      diff: { type: "string", default: "vigil,torment" },
      profiles: { type: "string", default: "adept,walker" },
      matrix: { type: "string" },
      trace: { type: "boolean" },
      collect: { type: "string" },
      learn: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const policies = v.matrix
    ? JSON.parse(fs.readFileSync(v.matrix, "utf8"))
    : v.profiles.split(",").map((profile) => ({ profile, id: profile }));
  const batch = [];
  for (let i = 0; i < +v.count; i++) {
    const seed = +v.start + i;
    if (v.learn) {
      // Rotate layouts independently of difficulty and choice of road.
      const profile = ["adept", "auto", "towers", "step", "center", "adept", "bare", "keep"][i % 8];
      batch.push({
        id: "reading",
        seed,
        profile,
        diff: Math.floor(i / 8) % 3 === 2 ? "vigil" : "torment",
        route: ["read", "early", "random", "careful", "greed"][i % 5],
        learn: true,
        work: v.learn,
        rules: { cords: false, advice: false },
      });
    } else if (v.collect) {
      const profile = ["adept", "step", "veteran", "adept", "auto", "walker", "adept", "guard"][i % 8];
      const target = {
        id: "data",
        seed,
        profile,
        route: ["random", "read", "greed", "early", "careful", "read", "random"][i % 7],
        diff: Math.floor(i / 8) % 2 ? "vigil" : "torment",
        rules: { director: false, samples: 3, density: i % 5 === 1 ? 2 : i % 5 === 3 ? 0 : undefined },
        work: v.collect,
        record: true,
        observe: profile === "adept",
      };
      batch.push(target);
    } else {
      for (const diff of v.diff.split(","))
        for (const policy of policies) batch.push({ seed, diff, trace: v.trace, ...policy });
    }
  }
  await runBatch(batch, v);
}
async function runBatch(batch, v, script = __filename, every = 16) {
  if (v.resume && !v.output) throw Error("Resume needs a file");
  if (!batch.length) throw Error("No campaigns");
  const existing = v.resume && fs.existsSync(v.output) ? fs.readFileSync(v.output, "utf8") : "";
  const { jobs, clean } = remaining(batch, existing);
  if (clean !== existing) fs.truncateSync(v.output, Buffer.byteLength(clean));
  if (!jobs.length) return;
  const checks = new Map(jobs.map((job) => [identity(job), signature(job)]));
  let done = batch.length - jobs.length;
  const started = Date.now();
  const out = v.output ? fs.openSync(v.output, v.resume ? "a" : "w") : null;
  try {
    await pool(
      jobs,
      +v.jobs,
      (row) => {
        const key = identity(row);
        if (!checks.has(key)) throw Error("Unexpected campaign " + key);
        identify([{ revision: revision() }, row]);
        row.configHash = checks.get(key);
        checks.delete(key);
        const line = JSON.stringify(row) + "\n";
        if (out != null) fs.writeFileSync(out, line);
        else process.stdout.write(line);
        if (++done % every === 0 || done === batch.length)
          console.error(done + "/" + batch.length, Math.round((Date.now() - started) / 1000) + "s");
      },
      script,
    );
    if (checks.size) throw Error("Missing campaigns");
  } finally {
    if (out != null) fs.closeSync(out);
  }
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(measured(play(job))));
else if (require.main === module)
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
module.exports = { play, pool, runBatch, save, amplify, remaining, signature };
