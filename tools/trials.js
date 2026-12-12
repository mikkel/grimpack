/* Run complete 60 Hz games with legal inputs. JSON Lines keeps big
   matrices resumable and lets us evaluate learned policies without Python
   in the game. See docs/BALANCE.md for the matched controls. */
"use strict";
const { Worker, isMainThread, parentPort } = require("node:worker_threads");
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const G = require("../balance.js");
const E = require("../engine.js");
const C = require("../cards.js");
const B = require("./bot.js");
const T = require("./tactician.js");
const M = require("../procession.js");
const towers = G.CARDS.filter((c) => c.kind === "tower").map((c) => c.name);
const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
const delta = (obj, prev) =>
  Object.fromEntries(
    Object.entries(obj)
      .map(([k, v]) => [k, Math.round(v - (prev[k] || 0))])
      .filter(([k, v]) => v),
  );
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const options = {
  planner: {},
  core: { layout: "core" },
  sentry: { layout: "perches" },
  bare: { noWalls: true },
  stack: { layout: "core", noWalls: true },
  fixed: { stationary: true },
  slow: { every: 18 },
  auto: { auto: true },
  noBell: { silent: true },
  field: { motion: "counter" },
  guard: { motion: "counter", layout: "core" },
  foot: { motion: "counter", layout: "core", noWalls: true },
  neglect: { layout: "core", noWalls: true, ignoreFire: true },
  novice: { motion: "pilgrim" },
  sortie: { motion: "pilgrim", layout: "core", noWalls: true },
};

function play(
  {
    id,
    seed,
    diff = "torment",
    profile = "planner",
    policy,
    config = {},
    horde = "hunt",
    monsterWeights,
    prediction,
    trace = false,
  },
  observe,
) {
  const old = B.profiles.includes(profile);
  if (!old && !Object.hasOwn(options, profile)) throw Error("Unknown profile " + profile);
  const controller = old
    ? { interval: B.interval(profile), build: (s) => B.build(s, profile), steer: (s) => B.steer(s, profile) }
    : T.create({ ...options[profile], ...config, weights: policy });
  const s = E.create({ seed, difficulty: diff, horde, monsterWeights, prediction }),
    nights = [];
  const p = s.player;
  let aim = 0;
  for (let i = 0; i < 10; i++) {
    const prev = s.towers.map((o) => [o.x, o.y]);
    controller.build(s);
    const oldStats = { ...s.stats },
      before = { ...s.stats.damage },
      received = { ...s.stats.received };
    const n = {
      index: i + 1,
      omen: s.omen.id,
      start: Math.ceil(p.hp),
      wires: s.wires.length,
      steps: s.towers.filter((t, i) => prev[i] && (t.x !== prev[i][0] || t.y !== prev[i][1])).length,
      high: s.towers.filter((t) => C.high(s, t)).length,
      core: s.towers.filter((t) => C.inside(s, t)).length,
      total: s.towers.length,
      min: p.hp,
      intercept: s.wires.some((l) => M.intercept(l, s.forecast.watch)),
      caught: false,
    };
    if (trace) {
      n.towers = s.towers.map((t) => [t.type, t.level, t.x, t.y]);
      n.gates = s.forecast.busy.map((d) => [d.abbr, d.total]);
      n.walls = s.map.barriers.map((b) => [b.c, b.r]);
      n.pulls = s.collection.map((c) => c.id + c.rarityIdx);
    }
    let cmd = {},
      last = 0,
      peak = 0,
      boss = 0,
      alive = 0,
      hot = 0,
      rest = 0,
      quiet = 0,
      first = 0,
      swarm = 0;
    let firstHit = 0,
      shots = 0,
      actual = 0,
      moving = 0;
    while (s.phase === "wave" && s.tick < 160 * E.HZ) {
      if (observe) observe(s);
      if (s.tick % controller.interval === 0) {
        cmd = controller.steer(s);
        if (cmd.aim) aim++;
      }
      s.step(cmd);
      cmd.knell = cmd.dash = false;
      if (!Number.isFinite(p.hp + p.x + p.y)) throw Error("Invalid player position at " + seed);
      n.min = Math.min(n.min, p.hp);
      if (s.thief?.crossed?.size) n.caught = true;
      peak = Math.max(peak, s.enemies.length);
      if (s.boss) boss++;
      if (s.enemies.length > 4 || s.pending.length || s.unspawned || s.boss) last = s.tick;
      if (!first && s.enemies.length) first = s.tick;
      if (!firstHit && s.stats.hits > oldStats.hits) firstHit = s.tick;
      if (s.tick % 6 === 0 && first) {
        // Samples at 10 Hz after the first spawn. Measure pressure, not
        // forced damage. Wind-ups and nearby dodge windows count even if
        // the player successfully turns them back.
        alive++;
        if (Math.hypot(p.vx, p.vy) > 60) moving++;
        const incoming = s.ebolts.some((b) => dist(b, p) < 132);
        if (incoming) shots++;
        let crowd = 0,
          threat = false;
        for (const e of s.enemies)
          if (!e.hiddenNow) {
            if (dist(e, p) < 124 + e.r) crowd++;
            if (e.windT > 0 || e.chargeT > 0 || e.volley || e.aimAngle != null) threat = true;
          }
        if (crowd >= 3) swarm++;
        if (crowd || incoming || s.blasts.some((b) => dist(b, p) < b.r + 94)) actual++;
        if (
          crowd ||
          threat ||
          incoming ||
          s.hands.length ||
          (s.peal && !s.peal.passed) ||
          s.blasts.some((b) => dist(b, p) < b.r + 94)
        ) {
          hot++;
          rest = 0;
        } else quiet = Math.max(quiet, ++rest);
      }
    }
    if (s.phase === "wave") throw Error("Timeout " + [id, seed, diff, profile, i + 1].join("/"));
    const percent = (a) => Math.round((a * 100) / Math.max(alive, 1));
    const dmg = delta(s.stats.damage, before),
      hurt = delta(s.stats.received, received);
    const changed = (key) => s.stats[key] - oldStats[key];
    Object.assign(n, {
      sec: +s.waveTime.toFixed(1),
      min: Math.ceil(n.min),
      hp: Math.ceil(p.hp),
      hits: changed("hits"),
      timeToHit: firstHit ? +(firstHit / 60).toFixed(1) : null,
      cast: changed("knells"),
      dash: changed("dashes"),
      counter: changed("counters"),
      sever: changed("severs"),
      trips: changed("snares"),
      flame: changed("flames"),
      peak,
      shelter: changed("shelters"),
      waveDamage: hurt["Funeral wave"] || 0,
      ward: changed("blocks"),
      deflect: changed("deflections"),
      active: percent(hot),
      close: percent(actual),
      crowd: percent(swarm),
      fire: percent(shots),
      moving: percent(moving),
      deadAir: quiet / 10,
      tail: +((s.tick - last) / 60).toFixed(1),
      boss: +(boss / 60).toFixed(1),
      stolen: changed("stolen"),
      saved: changed("saves"),
      left: s.lights.filter(Boolean).length,
      loss: sum(hurt),
      tower: Math.round((100 * towers.reduce((a, k) => a + (dmg[k] || 0), 0)) / Math.max(1, sum(dmg))),
      dealt: sum(dmg),
      ash: s.ashes,
      cleared: s.phase === "build" || s.phase === "win",
    });
    if (s.hunt) n.hunt = { ...s.hunt.counts };
    if (trace) {
      n.dmg = dmg;
      n.hurt = hurt;
    }
    nights.push(n);
    if (s.phase !== "build") break;
  }
  const win = s.phase === "win",
    done = s.stats.nights.length;
  const kills = s.kills,
    loss = Math.round(sum(s.stats.received));
  const row = {
    id,
    seed,
    diff,
    profile,
    map: s.map.name,
    done,
    win,
    kills,
    loss,
    hits: s.stats.hits,
    counters: s.stats.counters,
    knells: s.stats.knells,
    snares: s.stats.snares,
    aim,
    saved: s.stats.saves,
    stolen: s.stats.stolen,
    lights: s.lights.filter(Boolean).length,
    unbroken: win && !s.stats.stolen,
    cards: s.collection.map((c) => c.id),
    seconds: Math.round(s.time),
    cause: s.stats.cause,
    dmg: delta(s.stats.damage, {}),
    hurt: delta(s.stats.received, {}),
    nights,
  };
  return row;
}

async function pool(jobs, count, out) {
  if (!Number.isInteger(count) || count < 1 || !jobs.length) throw Error("No workers or no jobs");
  if (count === 1) {
    for (const job of jobs) out(play(job));
    return;
  }
  let next = 0;
  const workers = Array.from({ length: Math.min(jobs.length, count) }, () => new Worker(__filename));
  try {
    await Promise.all(
      workers.map(
        (w) =>
          new Promise((ok, bad) => {
            w.on("error", bad);
            w.on("exit", (status) => {
              if (status) bad(Error("Worker stopped " + status));
            });
            const send = () => (next < jobs.length ? w.postMessage(jobs[next++]) : ok());
            w.on("message", (result) => {
              try {
                out(result);
                send();
              } catch (e) {
                bad(e);
              }
            });
            send();
          }),
      ),
    );
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      jobs: { type: "string", default: "4" },
      seed: { type: "string", default: "3000" },
      count: { type: "string", default: "4" },
      profiles: { type: "string", default: "planner" },
      modes: { type: "string", default: "vigil,torment" },
      matrix: { type: "string" },
      trace: { type: "boolean", default: false },
    },
  });
  const menu = v.matrix
    ? JSON.parse(fs.readFileSync(v.matrix, "utf8"))
    : v.profiles.split(",").map((profile) => ({ profile }));
  const requests = [];
  if (
    !Number.isInteger(+v.count) ||
    !(+v.count > 0) ||
    !Number.isInteger(+v.seed) ||
    +v.seed < 0 ||
    +v.seed + +v.count > 4294967296
  )
    throw Error("Bad seed interval");
  for (let i = 0; i < +v.count; i++)
    for (const diff of v.modes.split(","))
      for (const [idx, entry] of menu.entries())
        requests.push({ ...entry, id: entry.id ?? idx, diff, seed: +v.seed + i, trace: v.trace });
  await pool(requests, +v.jobs, (row) => console.log(JSON.stringify(row)));
}
module.exports = { play, pool, options };
if (!isMainThread) parentPort.on("message", (job) => parentPort.postMessage(play(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e.stack);
    process.exitCode = 1;
  });
