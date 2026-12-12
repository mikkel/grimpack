/* Paired, held-out evaluation. Run after freezing the pack, its tracker
   and all controllers. The seed blocks use only the first RNG draw (the
   cathedral) for stratification. No test results enter policy selection. */
"use strict";
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { pool } = require("./trials.js");
const { verify, fingerprint } = require("./audit.js");
const { names: maps } = require("../cathedral.js");
const { finalists, names } = require("../docs/run-reports/v22-players.json");
const { rng } = require("../balance.js");
const knight = require("../hunt/knight.js");
const roster = [
  { id: "particle", profile: "planner", policy: finalists.particle },
  { id: "uniform", profile: "planner", policy: finalists.uniform },
  { id: "field", profile: "field", policy: finalists.uniform },
  { id: "counter", profile: "counter" },
  { id: "pilgrim", profile: "pilgrim" },
  { id: "core", profile: "core", policy: finalists.uniform },
  { id: "stack", profile: "stack", policy: finalists.uniform },
  { id: "novice", profile: "novice", policy: finalists.uniform },
];
const sha = (data) => createHash("sha256").update(data).digest("hex");
const hash = (data) => sha(JSON.stringify(data));
const layouts = ["classic", "hunt", "noPredictor"];
const blocks = { common: [93021, 64], extended: [201600, 256] };
const sequence = ([start, n]) => Array.from({ length: n }, (_, i) => start + i);
function plan(quick = false, recovered = false) {
  assert.deepEqual(knight, finalists.particle);
  const common = sequence(quick ? [82126, 8] : blocks.common);
  const extended = quick ? [] : sequence(blocks.extended);
  const all = common.concat(extended);
  assert.equal(new Set(all).size, all.length);
  const tasks = [];
  for (const seeds of [common, extended]) {
    const counts = Array(maps.length).fill(0);
    for (const seed of seeds) {
      counts[Math.floor(rng(seed)() * maps.length)]++;
      for (const diff of ["torment", "vigil"]) {
        for (const entry of roster) {
          const target = diff === "torment" && entry.id === "particle";
          if (!target && (seeds === extended || recovered)) continue;
          for (const kind of layouts) {
            if (!target && kind === "noPredictor") continue;
            tasks.push({
              ...entry,
              ...(recovered ? { config: { recover: true } } : {}),
              diff,
              seed,
              id: entry.id + "/" + kind,
              horde: kind === "classic" ? "classic" : "hunt",
              prediction: kind !== "noPredictor",
            });
          }
        }
      }
    }
    assert.ok(counts.every((n) => n === seeds.length / maps.length));
  }
  if (quick) return tasks.filter((t) => ["particle", "novice"].includes(t.id.split("/")[0]));
  return tasks;
}
const key = ({ id, seed, diff }) => [id, diff, seed].join("/");
const round = (v) => Math.round(v * 1000) / 1000;
const mean = (rows, f) => (rows.length ? round(rows.reduce((n, r) => n + f(r), 0) / rows.length) : null);
const count = (rows, p) => rows.filter(p).length;
const total = (rows, p) => rows.reduce((n, r) => n + p(r), 0);
const killed = (r) => !r.win && r.cause !== "Last light";
const activeKill = (r) => killed(r) && r.nights.at(-1).moving >= 5;
const lost = (r) => !r.win;
function stats(rows) {
  assert.ok(rows.length > 0);
  return {
    games: rows.length,
    won: count(rows, (r) => r.win),
    unbroken: count(rows, (r) => r.unbroken),
    killed: count(rows, killed),
    activeKills: count(rows, activeKill),
    lights: count(rows, (r) => r.cause === "Last light"),
    meanNights: mean(rows, (r) => r.done),
    meanHits: mean(rows, (r) => r.hits),
    hitsPerMinute: round((60 * total(rows, (r) => r.hits)) / total(rows, (r) => r.seconds)),
    damagePerMinute: round((60 * total(rows, (r) => r.loss)) / total(rows, (r) => r.seconds)),
    meanFiresLost: mean(rows, (r) => r.stolen),
    meanDuration: mean(rows, (r) => r.seconds),
  };
}
// Exact two-sided test on the discordant binary pairs. This describes
// the simulated player and seed distribution, never a human win rate.
function paired(a, b, defeat) {
  assert.equal(a.length, b.length);
  let left = 0,
    right = 0,
    both = 0;
  for (const [i, r] of a.entries()) {
    assert.equal(r.seed, b[i].seed);
    const x = defeat(r),
      y = defeat(b[i]);
    if (x && y) both++;
    else if (x) left++;
    else if (y) right++;
  }
  const n = left + right;
  let mass = Math.pow(0.5, n),
    tail = mass;
  for (let i = 1; i <= Math.min(left, right); i++) {
    mass *= (n + 1 - i) / i;
    tail += mass;
  }
  return {
    huntOnly: left,
    controlOnly: right,
    both,
    neither: a.length - both - n,
    differencePoints: round((100 * (left - right)) / a.length),
    exactP: Number(Math.min(1, 2 * tail).toPrecision(5)),
  };
}
// Keep both versions of a seed together. Resample whole campaigns
// within cathedrals so a long wave cannot supply extra observations.
function intervals(a, b, draws = 4096) {
  assert.ok(a.length && a.length === b.length && Number.isInteger(draws) && draws > 0);
  const strata = new Map();
  for (const [i, r] of a.entries()) {
    const c = b[i];
    assert.ok(r.seed === c.seed && r.map === c.map && r.seconds > 0 && c.seconds > 0);
    if (!strata.has(r.map)) strata.set(r.map, []);
    strata
      .get(r.map)
      .push([killed(r) - killed(c), lost(r) - lost(c), r.hits, c.hits, r.loss, c.loss, r.seconds, c.seconds]);
  }
  const random = rng(23203);
  const results = { killPoints: [], lossPoints: [], hitsPerMinute: [], damagePerMinute: [] };
  for (let d = 0; d <= draws; d++) {
    const total = Array(8).fill(0);
    for (const rows of strata.values())
      for (let i = 0; i < rows.length; i++) {
        const pair = rows[d === 0 ? i : Math.floor(random() * rows.length)];
        for (let j = 0; j < total.length; j++) total[j] += pair[j];
      }
    const [k, l, x, y, p, q, t, u] = total;
    results.killPoints.push((100 * k) / a.length);
    results.lossPoints.push((100 * l) / a.length);
    results.hitsPerMinute.push(60 * (x / t - y / u));
    results.damagePerMinute.push(60 * (p / t - q / u));
  }
  const summary = { draws };
  for (const [key, values] of Object.entries(results)) {
    const delta = values.shift();
    values.sort((x, y) => x - y);
    const at = (q) => round(values[Math.floor((draws - 1) * q)]);
    summary[key] = { delta: round(delta), lo: at(0.025), hi: at(0.975) };
  }
  return summary;
}
function profiles(rows) {
  const table = {};
  for (const diff of ["torment", "vigil"]) {
    const groups = {};
    for (const r of rows.filter((x) => x.diff === diff)) {
      const [id, kind] = r.id.split("/");
      const parts = (groups[id] ||= {});
      (parts[kind] ||= []).push(r);
    }
    table[diff] = {};
    for (const [id, parts] of Object.entries(groups)) {
      const body = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, stats(v)]));
      body.comparison = {};
      for (const [kind, values] of Object.entries(parts))
        if (kind !== "hunt") {
          body.comparison[kind] = {
            kill: paired(parts.hunt, values, killed),
            activeKill: paired(parts.hunt, values, activeKill),
            anyLoss: paired(parts.hunt, values, lost),
          };
        }
      table[diff][id] = body;
    }
  }
  return table;
}
function byNight(rows) {
  return Array.from({ length: 10 }, (_, i) => {
    const nights = rows.map((r) => r.nights[i]).filter(Boolean);
    return {
      night: i + 1,
      reached: nights.length,
      cleared: count(nights, (n) => n.cleared),
      killed: count(rows, (r) => r.done === i && killed(r)),
      activeKills: count(rows, (r) => r.done === i && activeKill(r)),
      lights: count(rows, (r) => r.done === i && r.cause === "Last light"),
      hits: mean(nights, (n) => n.hits),
      threat: mean(nights, (n) => n.active),
      contact: mean(nights, (n) => n.close),
      seconds: mean(nights, (n) => n.sec),
      tail: mean(nights, (n) => n.tail),
      quiet: mean(nights, (n) => n.deadAir),
      low: mean(nights, (n) => n.min),
      dash: mean(nights, (n) => n.dash),
      knell: mean(nights, (n) => n.cast),
      moving: mean(nights, (n) => n.moving),
      still: count(nights, (n) => n.moving === 0),
      orders: nights[0]?.hunt
        ? Object.fromEntries(Object.keys(nights[0].hunt).map((k) => [k, mean(nights, (n) => n.hunt[k])]))
        : undefined,
    };
  });
}
function sources(rows) {
  const names = new Set(rows.flatMap((r) => [...Object.keys(r.hurt), ...(killed(r) ? [r.cause] : [])]));
  return Object.fromEntries(
    [...names].sort().map((source) => [
      source,
      {
        kills: count(rows, (r) => killed(r) && r.cause === source),
        damage: total(rows, (r) => r.hurt[source] || 0),
      },
    ]),
  );
}
// Select a shared entry point for each replay. Include every seed, even
// if both packs fail. Where neither fight ends early, show the night with
// the most hits across both packs, breaking ties with the earlier night.
function spotlight(hunt, classic) {
  assert.equal(hunt.seed, classic.seed);
  if (!hunt.win || !classic.win) return Math.min(hunt.nights.length, classic.nights.length);
  const hits = hunt.nights.map((n, i) => n.hits + classic.nights[i].hits);
  return hits.indexOf(Math.max(...hits)) + 1;
}
function report(rows, quick, digest, recovered = false) {
  const common = rows.filter(
    (r) => quick || (r.seed >= blocks.common[0] && r.seed < blocks.common[0] + blocks.common[1]),
  );
  const main = rows.filter((r) => r.diff === "torment" && r.id.startsWith("particle/"));
  const split = (r) => Object.fromEntries(layouts.map((k) => [k, r.filter((v) => v.id.endsWith("/" + k))]));
  const keyMap = (r, fn) => Object.fromEntries(Object.entries(r).map(([k, arr]) => [k, fn(arr)]));
  const primary = profiles(main).torment.particle;
  const target = split(main);
  for (const k of ["classic", "noPredictor"]) primary.comparison[k].paired95 = intervals(target.hunt, target[k]);
  const records = keyMap(target, (arr) => arr.map((r) => [r.seed, r.done, r.hits, r.cause, r.loss, r.seconds]));
  return {
    digest,
    quick,
    blocks: quick ? { common: [82126, 8] } : blocks,
    node: process.version,
    player: names.particle,
    recovered,
    weights: hash(finalists.particle),
    policy: hash(require("../hunt-policy.js")),
    rules: hash(recovered ? [{ ...roster[0], config: { recover: true } }] : roster),
    games: rows.length,
    nights: total(rows, (r) => r.nights.length),
    timeouts: 0,
    outcomes: hash(rows),
    primary,
    byMap: Object.fromEntries(maps.map((m) => [m, keyMap(split(main.filter((r) => r.map === m)), stats)])),
    byNight: keyMap(split(main), byNight),
    bySource: keyMap(split(main), sources),
    transfer: recovered ? undefined : profiles(common),
    spotlight: recovered ? target.hunt.map((r, i) => spotlight(r, target.classic[i])) : undefined,
    recordFields: ["seed", "nightsCleared", "hits", "cause", "damageTaken", "seconds"],
    records,
    lastNightMovingPct: keyMap(target, (arr) => arr.map((r) => r.nights.at(-1).moving)),
  };
}
async function evaluate(work, jobs, quick, recovered = false) {
  const digest = fingerprint();
  const tasks = plan(quick, recovered);
  const file = path.join(work, hash({ digest, node: process.version, tasks }) + ".jsonl");
  const expected = new Map(tasks.map((t) => [key(t), t])),
    done = new Map();
  assert.equal(expected.size, tasks.length);
  fs.mkdirSync(work, { recursive: true });
  function accept(r) {
    const k = key(r),
      t = expected.get(k);
    assert.ok(!done.has(k) && t, "Unknown or repeated trial " + k);
    const id = r.id.split("/")[0];
    verify({ ...r, id }, { ...t, id });
    for (const n of r.nights) {
      assert.equal(!!n.hunt, t.horde === "hunt");
      if (n.hunt && !t.prediction) assert.equal(n.hunt.forecasts, 0);
    }
    done.set(k, r);
  }
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file),
      end = raw.lastIndexOf(10) + 1;
    if (end < raw.length) fs.truncateSync(file, end);
    for (const line of raw.subarray(0, end).toString().split("\n")) if (line) accept(JSON.parse(line));
  }
  const pending = tasks.filter((t) => !done.has(key(t)));
  const progress = () => console.error(done.size + "/" + tasks.length + " games matched");
  progress();
  if (pending.length)
    await pool(pending, jobs, (r) => {
      accept(r);
      fs.appendFileSync(file, JSON.stringify(r) + "\n");
      if (done.size % 64 === 0) progress();
    });
  assert.equal(done.size, tasks.length);
  assert.equal(fingerprint(), digest, "Simulation changed during verification");
  return report(
    tasks.map((t) => done.get(key(t))),
    quick,
    digest,
    recovered,
  );
}
if (require.main === module) {
  const { values: v } = parseArgs({
    options: {
      work: { type: "string", default: "runs/hunt-study" },
      jobs: { type: "string", default: "4" },
      quick: { type: "boolean", default: false },
      recovered: { type: "boolean", default: false },
    },
  });
  evaluate(v.work, Number(v.jobs), v.quick, v.recovered)
    .then((data) => console.log(JSON.stringify(data, null, 2)))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
module.exports = { plan, paired, intervals, stats, evaluate, report, spotlight };
