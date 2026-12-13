/* Train the thief by replaying the same pre-shopping dawn 16 ways.
   Four attacks x four build policies. All orders have the same number
   of soldiers, pack stream, barriers, climate, ground and carried deck.
   The only change between columns is a legal choice of tower sites.
   Record up to the outcome of the theft, never claim a campaign win. */
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { isMainThread, parentPort } = require("node:worker_threads");
const { parseArgs } = require("node:util");
const { play, pool, save, amplify } = require("./study.js");
const Raid = require("../../road/raid.js");
const Engine = require("../../engine.js");
const Player = require("./player.js");

const training = { speed: 0.135, armor: 0.365, theft: 0.81, shots: 0.14 };
const cost = (s) => Object.values(s.stats.received).reduce((v, n) => v + n, 0);
const cap = (n) => Math.max(0, Math.min(1, n));

function duel(snapshot, raid, style, job) {
  const { profile, diff, drill, config } = job;
  const s = Engine.create({ checkpoint: snapshot });
  const strategy = {
    stay: { stationary: true },
    flame: { suggest: Player.profiles.flame.suggest },
    crowd: { suggest: Player.profiles.skull.suggest },
    adapt: {},
  };
  const player = Player.create(profile, "read", { ...config, ...strategy[style] });
  if (drill) s.diff = amplify(diff, s.wave + 1, drill);
  const newPlan = Raid.propose(s, s.road.current, raid);
  s.road.current = newPlan;
  s.forecast = newPlan.forecast;
  return approach(s, player, raid).reading;
}

// Share the exact training ruler with the later campaign challenge.
// The latter resumes the fight with the same input still held.
function approach(s, player, raid) {
  const incoming = s.stats.stolen,
    previous = cost(s);
  player.build(s);
  const fire = s.forecast.watch;
  if (fire.id !== raid.j || fire.edge !== raid.i || s.phase !== "wave") throw Error("Wrong assignment");
  const draft = s.collection.map((o) => o.id + "-" + o.rarityIdx).join(" ");
  let close = 0,
    danger = 0,
    elapsed = 0,
    last = 0,
    cut = 0,
    flame = 0;
  let cmd = {};
  while (s.phase === "wave" && !s.protected && s.stats.stolen === incoming && s.tick < fire.arrive + 1800) {
    if (s.tick % player.interval === 0) cmd = player.steer(s);
    s.step(cmd);
    cmd.dash = cmd.knell = false;
    const e = s.thief;
    if (s.tick < fire.from) continue;
    elapsed++;
    if (s.tick % 6 === 0) {
      if (
        s.enemies.some(
          (o) => o !== e && !o.hiddenNow && Math.hypot(s.player.x - o.x, s.player.y - o.y) < o.r + 124,
        ) ||
        s.ebolts.some((b) => Math.hypot(s.player.x - b.x, s.player.y - b.y) < 132)
      )
        danger++;
    }
    if (!e) continue;
    const distance = Math.hypot(e.x - fire.x, e.y - fire.y);
    const left = cap(e.hp / e.maxHp);
    close = Math.max(close, 1 - cap(distance / fire.length));
    // Proportion of the thief that survives its approach. Value a
    // spill over the brazier more than health near the entrance.
    last = Math.max(last, cap((200 - distance) / 170) * Math.sqrt(left));
    if (!e.armor && !e.stealAt) cut = 1;
    if (e.stealAt) flame = Math.max(flame, left);
  }
  const fallen = s.phase === "dying" || s.phase === "over",
    stole = s.stats.stolen - incoming;
  if (!s.protected && !fallen && !stole)
    throw Error("Unresolved thief " + [s.seed, s.wave, style, raid.i, raid.j]);
  const damage = cost(s) - previous;
  const tension = 0.3 * close + 0.42 * last + 0.28 * Math.sqrt(flame);
  const labels = [tension, stole, cap(damage / 65), cap((6 * danger) / Math.max(1, elapsed))];
  return { reading: { draft, labels, fallen: +fallen, cut, damage, frames: s.tick }, cmd };
}

function run(job) {
  const { seed, work, route, drill, diff, profile } = job;
  const cuts = [];
  let next;
  const table = play(job, (s, event) => {
    if (event === "fork" && s.road.offers.length > 1) {
      const choice = Player.choose(s, route);
      const plan = s.road.offers.find((o) => o.site === choice.site);
      const arms = Raid.options(s, plan).map((raid) => {
        const trial = Raid.propose(s, plan, raid);
        const x = Raid.features(s, trial);
        if (!x.every(Number.isFinite))
          throw Error("Invalid attack features " + [seed, s.wave, x.findIndex((v) => !Number.isFinite(v))]);
        return { raid, x };
      });
      next = { id: choice.site.id, arms, night: s.wave + 1 };
    }
    if (event === "entry" && next) {
      if (next.id !== s.road.current.site.id) throw Error("Wrong site");
      cuts.push({ ...next, snapshot: s.checkpoint() });
      next = null;
    }
  });
  let inputs = 0,
    frames = 0;
  const labels = [],
    rows = [];
  for (const { night, arms, snapshot } of cuts) {
    let draft;
    for (const [a, { raid, x }] of arms.entries()) {
      for (const [b, style] of Raid.styles.entries()) {
        const r = duel(snapshot, raid, style, job);
        draft ??= r.draft;
        if (draft !== r.draft) throw Error("Books changed " + [seed, night, style]);
        const feats = Raid.context(x, style);
        inputs = feats.length;
        frames += r.frames;
        labels.push(r.labels);
        rows.push(...feats, ...r.labels, night, a, b, r.fallen, raid.form, r.cut);
      }
    }
  }
  if (cuts.length) save(work, "raid", seed, rows, inputs, 4, 6);
  else throw Error("Died before first fork " + seed);
  return {
    seed,
    diff,
    profile,
    route,
    won: table.won,
    forks: cuts.length,
    tests: labels.length,
    frames,
    loss: labels.reduce((v, t) => v + t[1], 0),
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "713200" },
      count: { type: "string", default: "864" },
      jobs: { type: "string", default: "5" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  if (!v.work) throw Error("Specify --work=... for samples");
  fs.mkdirSync(v.work, { recursive: true });
  const batch = [];
  for (let i = 0; i < +v.count; i++) {
    const seed = +v.start + i;
    if (v.resume && fs.existsSync(path.join(v.work, "raid-" + seed + ".f32"))) continue;
    const n = seed - 713200;
    const diff = Math.floor(n / 4) % 4 === 3 ? "vigil" : "torment";
    const profile = ["reader", "patient", "touch", "reader"][n % 4];
    const route = ["read", "careful", "read", "random", "early", "greed", "read"][n % 7];
    batch.push({
      seed,
      profile,
      route,
      diff,
      drill: diff === "vigil" ? null : training,
      config: { noWalls: n % 9 === 4 },
      work: v.work,
    });
  }
  if (!batch.length) return;
  const out = v.output ? fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" }) : process.stdout;
  let done = 0,
    tests = 0,
    frames = 0,
    loss = 0;
  const t = Date.now();
  await pool(
    batch,
    +v.jobs,
    (value) => {
      out.write(JSON.stringify(value) + "\n");
      tests += value.tests;
      frames += value.frames;
      loss += value.loss;
      if (++done % 4 === 0 || done === batch.length)
        console.error(
          done + "/" + batch.length,
          tests,
          "tests",
          frames,
          "ticks",
          loss,
          "stolen",
          Math.round((Date.now() - t) / 1000) + "s",
        );
    },
    __filename,
  );
  if (v.output) out.end();
}
if (!isMainThread && require.main === module) parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { run, duel, approach, training };
