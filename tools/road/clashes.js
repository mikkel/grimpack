/* Replay a visible confrontation nine ways. Three calls from the
   hunting pack, each met by the same three responses from a skilled
   knight. Keep a cell only when all nine openings were identical. */
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const { play, pool, save } = require("./study.js");
const Player = require("./player.js");
const E = require("../../engine.js"),
  G = require("../../balance.js");
const Words = require("../../road/calls.js");
const initial = 2210058,
  width = 112,
  heads = 14,
  extra = 9;
const horizon = Words.length + 60;
const cap = (v) => Math.min(1, Math.max(0, v));
const loss = (s) => Object.values(s.stats.received).reduce((a, b) => a + b, 0);
function assign(seed, work, double = false) {
  const i = Math.abs(seed - initial),
    r = G.rng(seed ^ 0x657ea086);
  const nights = [2 + (i % 3), 5 + (Math.floor(i / 3) % 3), 8 + (Math.floor(i / 9) % 3)];
  const profile = ["reader", "reader", "touch", "patient"][Math.floor(4 * r())];
  const diff = r() < 0.25 ? "vigil" : "torment";
  const route = ["read", "early", "careful", "greed", "random"][Math.floor(5 * r())];
  // Reuse the same trial protocol against the fully mobile Double.
  // Both opening play and all nine branches run its footwork network.
  return { seed, work, diff, profile: double ? "double" : profile, route, nights };
}
function scenes(job) {
  const starts = [];
  const { seed, diff, profile, route, nights } = job;
  const rng = G.rng(seed ^ 0x27f99ba5);
  let ready = false;
  play({ seed, diff, profile, route, stop: nights.at(-1), rules: { calls: false } }, (s, phase) => {
    if (phase !== "entry" || ready) return;
    ready = true;
    const begin = s.begin;
    s.begin = () => {
      const night = s.wave + 1;
      if (nights.includes(night)) {
        const alarm = s.forecast.watch?.arrive || 570;
        const when = [145, Math.max(160, alarm - 145), alarm + 25, 250];
        const from = when[Math.floor(rng() * when.length)];
        starts.push({ night, checkpoint: s.checkpoint(), from });
      }
      return begin();
    };
  });
  return starts;
}
// Frequent, cheap measurements of the threats that are actually present.
// No score from another model is a target here.
function pressure(s) {
  const p = s.player;
  let melee = 0,
    hazard = 0;
  for (const e of s.enemies) {
    if (e.dead || e.hiddenNow) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - e.r - p.r;
    if (d >= 128) continue;
    if (d > 38 && e.type !== "wraith" && s.map.blocked(e.x, e.y, p.x, p.y)) continue;
    melee += cap(1 - d / 128) ** 2 * (e.chargeT > 0 || e.boss ? 1.4 : 1);
  }
  for (const b of s.ebolts) {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < 114 && (p.x - b.x) * b.vx + (p.y - b.y) * b.vy > 0) hazard += 1 - d / 114;
  }
  for (const b of s.blasts)
    if (b.t < 0.55 && Math.hypot(p.x - b.x, p.y - b.y) < b.r + 26) hazard += 1 - b.t / 0.55;
  const exposed = p.dashT > 0 || p.invuln > 0 ? 0.21 : 1;
  return [cap(melee) * exposed, cap(hazard) * exposed];
}
function duel(job, scene, row, column) {
  let data;
  const trial = {
    from: scene.from,
    row,
    column,
    observe(x, card) {
      if (data) throw Error("Two confrontations in a test");
      if (x.length !== width || !x.every(Number.isFinite))
        throw Error("Bad signal " + [x.length, x.findIndex((k) => !Number.isFinite(k))]);
      data = {
        x,
        at: card.at,
        hp: s.player.hp,
        kills: s.kills,
        lost: s.stats.stolen,
        blocked: s.stats.blocks,
        hits: s.stats.hits,
        dash: s.stats.dashes,
        bell: s.stats.knells,
        loss: loss(s),
        melee: 0,
        hazard: 0,
        count: 0,
        travel: 0,
        exposure: 0,
        ash: s.stats.ashPicked,
        blockedFlame: 0,
        incoming: 0,
      };
    },
  };
  const s = E.create({ checkpoint: scene.checkpoint, rules: { duel: trial } }),
    driver = Player.create(job.profile, job.route, { terrain: Player.respond });
  if (!s.begin()) throw Error("Unable to start clash");
  let cmd = {};
  while (s.phase === "wave") {
    if (s.tick % driver.interval === 0) cmd = driver.steer(s);
    const x = s.player.x,
      y = s.player.y;
    s.step(cmd);
    cmd.dash = cmd.knell = false;
    if (!data) {
      if (s.tick >= scene.from + 259) return null;
      continue;
    }
    const dt = s.tick - data.at;
    data.travel += Math.hypot(s.player.x - x, s.player.y - y);
    if (s.phase === "wave" && dt % 6 === 0) {
      const [a, b] = pressure(s);
      data.melee += a;
      data.hazard += b;
      data.exposure += +(s.hunt?.call != null);
      if (s.thief || s.stats.stolen > data.lost) {
        data.blockedFlame += s.thief ? cap(s.thief.hp / s.thief.maxHp) : 1;
      }
      data.incoming += s.enemies.reduce((n, e) => n + (!e.dead && e.born <= data.at && !e.hiddenNow ? 1 : 0), 0);
      data.count++;
    }
    if (dt >= horizon) break;
  }
  if (!data) return null;
  const { at, hp, hits, kills, lost, blocked, bell, dash, melee, hazard, travel, count, x } = data;
  const dead = +(s.phase === "dying" || s.phase === "over"),
    end = +(s.phase === "road" || s.phase === "win");
  const damage = loss(s) - data.loss,
    cuts = s.stats.hits - hits,
    wards = s.stats.blocks - blocked;
  // A fall must never score as a quick quiet ending. Use the same
  // denominator of 35 observations for every surviving branch.
  const y = [
    cap(damage / 52),
    cap((cuts + wards) / 3),
    s.stats.stolen - lost,
    dead,
    ((melee + (dead ? horizon / 6 - count : 0)) * 6) / horizon,
    ((hazard + (dead ? horizon / 6 - count : 0)) * 6) / horizon,
    cap((s.kills - kills) / 18),
    end,
    cap(s.stats.dashes - dash),
    cap(s.stats.knells - bell),
    cap((s.stats.ashPicked - data.ash) / 32),
    cap((data.blockedFlame * 6) / horizon),
    cap((data.incoming * 6) / (10 * horizon)),
    cap((data.exposure * 6) / Words.length),
  ];
  return { x, y, at, damage, hp, hits: cuts, travel };
}
function compare(job, scene) {
  const rows = [],
    harm = [],
    opens = [];
  let start;
  for (let row = 0; row < 3; row++)
    for (let column = 0; column < 3; column++) {
      const trial = duel(job, scene, row, column);
      if (!trial && !rows.length) return null;
      if (!trial) throw Error("Lost the original fight at " + [job.seed, scene.night, row, column]);
      const { x, y, at, damage, hp, hits, travel } = trial;
      const key = JSON.stringify([x, at, hp]);
      if (start && start !== key) throw Error("Opening drift " + [job.seed, scene.night, row, column, at]);
      start = key;
      rows.push(...x, ...y, job.seed, scene.night, row, column, at, damage, hp, hits, travel);
      harm.push(damage);
      opens.push(y[4]);
    }
  return { rows, harm, opens };
}
function run(job) {
  const { seed, profile, diff, route, work } = job;
  const boards = scenes(job);
  const bouts = boards.map((s) => compare(job, s)).filter(Boolean);
  const rows = bouts.flatMap((o) => o.rows);
  const name = path.join(work, "calls-" + seed + ".f32");
  if (rows.length) save(work, "calls", seed, rows, width, heads, extra);
  else fs.writeFileSync(name, Buffer.from(new Uint32Array([width, heads, heads + extra]).buffer));
  return {
    seed,
    diff,
    route,
    profile,
    attempts: boards.length,
    groups: bouts.length,
    trials: bouts.length * 9,
    injuries: bouts.map((b) => b.harm),
    pressure: bouts.map((b) => b.opens.map((q) => Math.round(q * 1000))),
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string" },
      count: { type: "string" },
      double: { type: "boolean" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  if (v.double && !require("../../road/trained.js").footwork)
    throw Error("Fit the Double before collecting its clashes");
  v.start ??= String(v.double ? 2264058 : initial);
  v.count ??= v.double ? "1728" : "2160";
  if (!require("../../road/trained.js").raid) throw Error("Fit the thief before collecting combat trials");
  fs.mkdirSync(v.work, { recursive: true });
  const tasks = [];
  const end = +v.start + +v.count;
  const existing = v.resume && fs.existsSync(v.output) ? fs.readFileSync(v.output, "utf8") : "";
  const clean = existing.slice(0, existing.lastIndexOf("\n") + 1);
  if (clean !== existing) fs.truncateSync(v.output, Buffer.byteLength(clean));
  const done = new Set();
  for (const line of clean.trim().split("\n").filter(Boolean)) {
    const { seed, trials, profile } = JSON.parse(line);
    if (profile !== assign(seed, v.work, v.double).profile) throw Error("Wrong opponent for seed " + seed);
    if (done.has(seed) || seed < +v.start || seed >= end) throw Error("Mismatched jobs");
    if (
      fs.statSync(path.join(v.work, "calls-" + seed + ".f32")).size !==
      12 + trials * (width + heads + extra) * 4
    )
      throw Error("Bad file " + seed);
    done.add(seed);
  }
  for (let seed = +v.start; seed < end; seed++) if (!done.has(seed)) tasks.push(assign(seed, v.work, v.double));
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
module.exports = { assign, scenes, duel, compare, run };
