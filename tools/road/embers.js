/* A paired card experiment. Copy the exact position BEFORE a real pack
   opens, including any ash already spent. Choose each pull in turn and let
   the same player finish buying, placing and defending through the night.
   Observe a mix of free, gifted and paid packs. No hypothetical redraws. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const G = require("../../balance.js");
const Embers = require("../../road/embers.js");
const { play, pool, save } = require("./study.js");
const first = 2735200,
  width = 115,
  heads = 8,
  extra = 15;
const cap = (v) => Math.max(0, Math.min(1, v));
// The long experiment spends its budget on complete campaigns from
// one pack in each act. Vesper's own night already has a one-night model.
// The player and future draft rule stay the same for all three branches.
const after = 3025400,
  future = 8;
function assign(seed, work, vow = false) {
  if (vow) {
    const i = seed - after;
    const r = G.rng(seed ^ 0x241c76ac);
    const profile = ["reader", "double", "patient", "touch", "double", "reader"][Math.floor(r() * 6)];
    const diff = r() < 0.25 ? "vigil" : "torment";
    const route = ["read", "early", "careful", "read", "careful", "greed", "random"][Math.floor(r() * 7)];
    return {
      seed,
      work,
      diff,
      profile,
      route,
      nights: [1 + (i % 4), 5 + (Math.floor(i / 4) % 5)],
      other: Math.floor(i / 20) % 2,
      vow,
    };
  }
  const i = Math.abs(seed - first),
    batch = Math.floor(i / 36);
  const nights = [1 + (i % 3), 4 + (Math.floor(i / 3) % 3), 7 + (Math.floor(i / 9) % 4)];
  const control = G.rng(seed ^ 0x28faf541);
  const diff = control() < 0.32 ? "vigil" : "torment";
  const profile = ["reader", "reader", "patient", "touch", "easy", "pilgrim"][Math.floor(control() * 6)];
  const route = ["read", "early", "careful", "read", "greed", "random"][Math.floor(control() * 6)];
  return { seed, work, diff, profile, route, nights, other: (i + batch) % 3 };
}

function scenarios(job) {
  const { seed, profile, route, diff, nights, other } = job;
  const starts = [];
  let reached = false;
  let target = null,
    original = null;
  play({ seed, profile, route, diff, stop: nights.at(-1) }, (s, phase) => {
    if (phase !== "entry") return;
    if (nights.includes(s.wave + 1)) reached = true;
    // Hooks record, but never issue or modify, preparation commands.
    if (!original) {
      const open = s.openPack,
        take = s.takeCard;
      original = open;
      s.openPack = () => {
        const saveThis =
          nights.includes(s.wave + 1) &&
          (!s.packsThisBuild || (s.packsThisBuild === 1 && s.wave + 1 === nights[other]));
        const checkpoint = saveThis ? s.checkpoint() : null;
        const paid = !s.freePacks;
        const pack = open();
        if (!pack) throw Error("Unpaid pack");
        target = null;
        if (saveThis) {
          target = { night: s.wave + 1, paid, pack: JSON.stringify(pack), checkpoint, menu: pack.length };
          starts.push(target);
        }
        return pack;
      };
      s.takeCard = (j) => {
        if (target) target.pick = j;
        target = null;
        return take(j);
      };
    }
  });
  if (reached && !starts.length) throw Error("No observed packs at " + seed);
  return starts;
}

function atVesper(result, start) {
  const { won, lights, night, nights } = result;
  if (night !== start + nights.length - 1 || (won && night !== 10) || (!won && nights.at(-1).done))
    throw Error("Incomplete campaign");
  const mean = (f) => nights.reduce((v, r) => v + f(r), 0) / nights.length;
  // A short failed run should not have a smaller cost merely because it
  // never fought the rest of the dead. Report survival separately.
  return [
    +!won,
    (11 - start - nights.filter((r) => r.done).length) / (11 - start),
    1 - lights / 4,
    1 - cap(nights.at(-1).hpOut / 100),
    mean((r) => cap(r.loss / 90)),
    Math.max(...nights.map((r) => cap(r.loss / 90))),
    mean((r) => r.near),
    mean((r) => r.crowd),
  ];
}
function compare(job, a, index) {
  const { seed, profile, route, diff } = job;
  const { night, checkpoint, pack, menu, pick } = a;
  if (!Number.isInteger(pick) || menu < 3 || menu > 4)
    throw Error("Unexpected pack at " + [seed, night, menu, pick]);
  const rows = [];
  const verdicts = [];
  let context;
  for (let j = 0; j < menu; j++) {
    let x, id, rarity;
    const result = play({ seed, profile, route, diff, checkpoint, stop: job.vow ? 10 : night }, (s, phase) => {
      if (phase !== "entry" || x) return;
      const dealt = s.openPack();
      if (JSON.stringify(dealt) !== pack) throw Error("Divergent cards " + [seed, night, j]);
      const c = Embers.situation(s);
      if (context && JSON.stringify(context) !== JSON.stringify(c)) throw Error("Divergent context");
      context = c;
      x = c.concat(Embers.effect(s, dealt[j]));
      if (x.length !== width || !x.every(Number.isFinite))
        throw Error("Invalid observation " + [seed, night, j, x.length, x.findIndex((v) => !Number.isFinite(v))]);
      id = G.CARDS.findIndex((k) => k.id === dealt[j].id);
      rarity = dealt[j].rarityIdx;
      if (!s.takeCard(j)) throw Error("Missing pull");
    });
    const r = result.nights[0];
    if (r.night !== night || (!job.vow && result.nights.length !== 1)) throw Error("Wrong night");
    const rest = job.vow ? atVesper(result, night) : [];
    // Keep both capped targets and raw diagnostics. Rapid death must
    // never count as clearing a room quickly.
    rows.push(
      ...x,
      +!r.done,
      r.stolen,
      cap(r.loss / 90),
      1 - cap(r.hpOut / 100),
      1 - cap(r.min / 100),
      r.done ? cap(r.sec / 80) : 1,
      r.near,
      r.crowd,
      ...rest,
      seed,
      index,
      night,
      menu,
      j,
      id,
      rarity,
      pick,
      +a.paid,
      r.hpOut,
      r.loss,
      r.min,
      r.sec,
      r.ash,
      r.hits,
    );
    verdicts.push([
      id,
      rarity,
      +!r.done,
      r.stolen,
      r.loss,
      r.hpOut,
      ...(job.vow ? [result.night, +result.won, result.lights] : []),
    ]);
  }
  return { rows, verdicts };
}
function run(job) {
  const { seed, work, diff, profile, route } = job;
  const starts = scenarios(job);
  const all = starts.map((s, i) => compare(job, s, i));
  const rows = all.flatMap((a) => a.rows);
  // A knight can die before the first sampled dawn. Keep the seed
  // in the assigned cohort and record zero observations for it.
  const key = job.vow ? "vow" : "embers",
    outputs = heads + (job.vow ? future : 0);
  if (rows.length) save(work, key, seed, rows, width, outputs, extra);
  else
    fs.writeFileSync(
      path.join(work, key + "-" + seed + ".f32"),
      Buffer.from(new Uint32Array([width, outputs, outputs + extra]).buffer),
    );
  return {
    seed,
    diff,
    profile,
    route,
    trials: all.reduce((a, b) => a + b.verdicts.length, 0),
    packs: starts.map(({ night, pick, paid }, i) => ({ night, pick, paid, hands: all[i].verdicts })),
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string" },
      count: { type: "string" },
      vow: { type: "boolean" },
      jobs: { type: "string", default: "3" },
      work: { type: "string" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  v.start ??= String(v.vow ? after : first);
  v.count ??= v.vow ? "1920" : "2592";
  const key = v.vow ? "vow" : "embers";
  const outputs = heads + (v.vow ? future : 0);
  if (v.vow && (!require("../../road/trained.js").footwork || +v.start < after))
    throw Error("Need a Double and a valid first seed");
  if (!require("../../road/trained.js").raid) throw Error("Fit the thief before collecting pack trials");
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
  for (let seed = +v.start; seed < end; seed++) if (!done.has(seed)) tasks.push(assign(seed, v.work, v.vow));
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
module.exports = { assign, scenarios, compare, run, atVesper };
