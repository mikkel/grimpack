/* Where should the last ash go? Replay one purchase at a time, from
   the same dawn and through the same boss. The player can still make any
   further purchases with the change. A sealed pack stays unknown. */
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const G = require("../../balance.js");
const Purse = require("../../road/purse.js");
const { play, pool, save } = require("./study.js");
const origin = 3798400,
  count = 2880;
const width = 83,
  heads = 16,
  extra = 16 + heads;
const profiles = ["double", "reader", "touch", "double", "patient", "reader"];
const routes = ["counsel", "read", "careful", "counsel", "early", "greed", "random"];
function assign(seed, work) {
  const r = G.rng(seed ^ 0x281c16f4);
  return {
    seed,
    work,
    profile: profiles[Math.floor(r() * profiles.length)],
    diff: r() < 0.25 ? "vigil" : "torment",
    route: routes[Math.floor(r() * routes.length)],
    // Choose when to start looking in each stretch BEFORE seeing a
    // fight. Never require a player to survive to a second decision.
    from: [2, 5, 8].map((n) => n + Math.floor(r() * 2)),
  };
}
function choose(towers, t) {
  const i = t ? towers.indexOf(t) + 1 : 0;
  if (t && !i) throw Error("Unavailable upgrade");
  return i;
}
function observe(s, towers, usual) {
  const rows = Purse.view(s, towers).map(({ x, tower }) => {
    if (x.length !== width || !x.every(Number.isFinite)) throw Error("Invalid offer");
    return {
      id: Purse.kinds.indexOf(tower.type),
      level: tower.level,
      rarity: tower.rarityIdx,
      price: Purse.price(tower),
      x,
    };
  });
  return { ash: s.ashes, pack: s.packCost, opened: s.packsThisBuild, usual: choose(towers, usual), rows };
}
function scenarios(job) {
  const { seed, profile, diff, route } = job;
  const seen = new Set(),
    turns = [];
  let checkpoint = null;
  function purchase(s, usual) {
    const night = s.wave + 1,
      stage = Math.floor((night - 2) / 3);
    if (stage < 0 || seen.has(stage) || night < job.from[stage]) return usual;
    const towers = Purse.bids(s);
    if (!towers) return usual;
    if (!checkpoint) throw Error("Missing dawn");
    seen.add(stage);
    turns.push({ night, checkpoint, menu: observe(s, towers, usual) });
    return usual;
  }
  const result = play({ seed, profile, diff, route, config: { purchase } }, (s, phase) => {
    if (phase === "entry") checkpoint = s.checkpoint();
  });
  return { turns, result };
}

const cap = (x) => Math.min(1, Math.max(0, x));
function outcome(result, night) {
  const stop = night <= 5 ? 5 : 10;
  const list = result.nights.filter((t) => t.night >= night && t.night <= stop);
  const r = list[0],
    last = list.at(-1);
  if (!r || r.night !== night || last.night !== night + list.length - 1 || (last.done && last.night !== stop))
    throw Error("Truncated replay");
  const mean = (f) => list.reduce((sum, n) => sum + f(n), 0) / list.length;
  const count = stop - night + 1;
  return [
    +!r.done,
    r.stolen,
    cap(r.loss / 90),
    1 - cap(r.hpOut / 100),
    1 - cap(r.min / 100),
    r.done ? cap(r.sec / 80) : 1,
    r.near,
    r.crowd,
    +!last.done,
    1 - list.filter((t) => t.done).length / count,
    cap(list.reduce((sum, n) => sum + n.stolen, 0) / 4),
    1 - cap(last.hpOut / 100),
    mean((t) => cap(t.loss / 90)),
    Math.max(...list.map((t) => cap(t.loss / 90))),
    mean((t) => t.near),
    mean((t) => t.crowd),
  ];
}
function counter(job, turn, pick) {
  const { seed, profile, diff, route } = job,
    { checkpoint, menu, night } = turn;
  let observed = false;
  function purchase(s, usual) {
    if (s.wave + 1 !== night || observed) return usual;
    const towers = Purse.bids(s);
    if (!towers) return usual;
    if (JSON.stringify(observe(s, towers, usual)) !== JSON.stringify(menu))
      throw Error("Different price, card history or deployment at " + [seed, night]);
    observed = true;
    return pick ? towers[pick - 1] : null;
  }
  const result = play({
    seed,
    profile,
    diff,
    route,
    checkpoint,
    config: { purchase },
    stop: night <= 5 ? 5 : 10,
  });
  if (!observed) throw Error("Missed decision " + [seed, night]);
  return outcome(result, night);
}
function run(job, verify = false) {
  const { seed, profile, work } = job;
  const { turns, result } = scenarios(job),
    data = [];
  const offers = turns.map((turn, i) => {
    const { menu, night } = turn;
    const original = outcome(result, night);
    if (verify && JSON.stringify(counter(job, turn, menu.usual)) !== JSON.stringify(original))
      throw Error("Baseline changed " + [seed, night]);
    const playOne = (pick) => (pick === menu.usual ? original : counter(job, turn, pick));
    const pack = playOne(0);
    const moves = menu.rows.map((t, j) => {
      const upgraded = playOne(j + 1);
      const meta = [
        seed,
        i,
        night,
        menu.rows.length,
        j + 1,
        t.id,
        t.level,
        t.rarity,
        t.price,
        menu.ash,
        menu.pack,
        menu.opened,
        menu.usual,
        +(profile === "double"),
        +(job.diff === "vigil"),
        night <= 5 ? 5 : 10,
      ];
      data.push(...t.x, ...upgraded, ...meta, ...pack);
      return t.id;
    });
    return [night, menu.usual, ...moves];
  });
  // Some runs never face a forced tradeoff. Keep them in the denominator.
  if (work) {
    if (data.length) save(work, "purse", seed, data, width, heads, extra);
    else
      fs.writeFileSync(
        path.join(work, "purse-" + seed + ".f32"),
        Buffer.from(new Uint32Array([width, heads, heads + extra]).buffer),
      );
  }
  return {
    seed,
    profile,
    route: job.route,
    diff: job.diff,
    offers,
    rows: data.length / (width + heads + extra),
  };
}

async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: String(origin) },
      count: { type: "string", default: String(count) },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  fs.mkdirSync(v.work, { recursive: true });
  const tasks = [],
    end = +v.start + +v.count;
  const existing = v.resume && fs.existsSync(v.output) ? fs.readFileSync(v.output, "utf8") : "";
  const clean = existing.slice(0, existing.lastIndexOf("\n") + 1);
  if (clean !== existing) fs.truncateSync(v.output, Buffer.byteLength(clean));
  const done = new Set();
  for (const line of clean.trim().split("\n").filter(Boolean)) {
    const { seed, rows, offers, profile, diff, route } = JSON.parse(line);
    const spec = assign(seed, v.work);
    if (
      done.has(seed) ||
      seed < +v.start ||
      seed >= end ||
      spec.profile !== profile ||
      spec.diff !== diff ||
      spec.route !== route ||
      rows !== offers.reduce((n, menu) => n + menu.length - 2, 0) ||
      fs.statSync(path.join(v.work, "purse-" + seed + ".f32")).size !== 12 + rows * (width + heads + extra) * 4
    )
      throw Error("Mismatched job " + seed);
    done.add(seed);
  }
  for (let seed = +v.start; seed < end; seed++) if (!done.has(seed)) tasks.push(assign(seed, v.work));
  if (!tasks.length) return;
  const stream = fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" });
  let n = done.size,
    bids = 0;
  const begin = Date.now();
  await pool(
    tasks,
    +v.jobs,
    (r) => {
      stream.write(JSON.stringify(r) + "\n");
      bids += r.rows;
      if (++n % 5 === 0 || n === +v.count)
        console.error(n + "/" + v.count, bids, "bids", Math.round((Date.now() - begin) / 1000) + "s");
    },
    __filename,
  );
  stream.end();
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(run(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { assign, observe, scenarios, counter, run, outcome, width, heads, extra };
