/* Tower strategy comparison. For the pack study use hunt-study.js.
   Matched, held-out game evaluation. No training, fast-forwarding or
   re-rolls. The cache is keyed by the rules and ordered policy matrix.
   node tools/audit.js --work=runs/audit --jobs=4 > runs/results.json */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { pool } = require("./trials.js");
const { parameters } = require("./tactician.js");
const G = require("../balance.js");
const maps = require("../cathedral.js").names;
const root = path.join(__dirname, "..");
const modes = ["vigil", "torment"];
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

// Deliberately independent of a Python environment. Mirrors learn.py.
function fingerprint({ includePolicy = true, source = (file) => fs.readFileSync(path.join(root, file)) } = {}) {
  const sha = createHash("sha256");
  for (const file of [
    "engine.js",
    "physics.js",
    "procession.js",
    "cathedral.js",
    "balance.js",
    "ritual.js",
    "cards.js",
    "assets/matter.min.js",
    "tools/bot.js",
    "tools/tactician.js",
    "tools/trials.js",
    "tools/learn.py",
    "hunt.js",
    "tracking.js",
    "hunt-tracker.js",
    ...(includePolicy ? ["hunt-policy.js"] : []),
  ])
    sha.update(source(file));
  return sha.digest("hex");
}

function roster(players, prior) {
  const sources = ["default", "seed", "uniform", "particle"];
  const selected = sources.find((k) => players.names[k] === players.selected);
  assert.ok(selected, "Missing validation winner");
  const policy = players.finalists[selected];
  const entries = sources.map((id) => ({ id, profile: "planner", policy: players.finalists[id] }));
  // All pilot finalists transfer to the new rules, including the
  // all-zero baseline shared with the new search. Play it just once.
  assert.deepEqual(prior.finalists.default, players.finalists.default);
  for (const key of sources.slice(1))
    entries.push({ id: "pilot-" + key, profile: "planner", policy: prior.finalists[key] });
  // Matched changes to what this player is allowed to do. Downstream
  // wealth, health, choices and enemy positions can diverge naturally.
  for (const profile of [
    "bare",
    "fixed",
    "core",
    "stack",
    "sentry",
    "slow",
    "auto",
    "noBell",
    "field",
    "novice",
    "neglect",
  ])
    entries.push({ id: profile, profile, policy });
  for (const profile of ["counter", "kite", "pilgrim"]) entries.push({ id: profile, profile });
  for (const e of entries)
    if (e.profile === "planner" || e.policy) {
      assert.ok(Array.isArray(e.policy));
      parameters(e.policy);
    }
  return { selected, entries };
}
const sum = (xs, fn) => xs.reduce((a, x) => a + fn(x), 0);
const mean = (xs, k) => (xs.length ? +(sum(xs, (x) => x[k]) / xs.length).toFixed(2) : null);
function median(xs, k) {
  if (!xs.length) return null;
  const data = xs.map((x) => x[k]).sort((a, b) => a - b),
    j = data.length >> 1;
  return +((data[j] + data[(data.length - 1) >> 1]) / 2).toFixed(2);
}
function count(rows) {
  return {
    runs: rows.length,
    wins: sum(rows, (r) => +r.win),
    unbroken: sum(rows, (r) => +r.unbroken),
    lastLight: sum(rows, (r) => +(r.cause === "Last light")),
  };
}
function summary(rows, reference) {
  const deaths = {},
    ever = rows.flatMap((r) => r.nights);
  const paired = { both: 0, referenceOnly: 0, thisOnly: 0, neither: 0 };
  let record = "";
  for (const [i, r] of rows.entries()) {
    const ref = reference[i];
    assert.equal(r.seed, ref.seed);
    assert.equal(r.map, ref.map);
    if (!r.win) deaths[r.cause] = (deaths[r.cause] || 0) + 1;
    paired[ref.win ? (r.win ? "both" : "referenceOnly") : r.win ? "thisOnly" : "neither"]++;
    // A reproducible per-seed result without adding 2,688 raw games
    // to the repository. Digit N = died with N completed nights.
    record += r.unbroken ? "U" : r.win ? "W" : String(r.done);
  }
  const nights = G.NIGHTS.map((spec, i) => {
    const played = rows.map((r) => r.nights[i]).filter(Boolean);
    return {
      reached: played.length,
      cleared: sum(played, (n) => +n.cleared),
      saved: sum(played, (n) => n.saved),
      stolen: sum(played, (n) => n.stolen),
      sheltered: sum(played, (n) => n.shelter),
      under30: sum(played, (n) => +(n.min < 30)),
      pressure: mean(played, "active"),
      close: mean(played, "close"),
      hits: mean(played, "hits"),
      blocked: mean(played, "ward"),
      loss: mean(played, "loss"),
      towerPct: mean(played, "tower"),
      trips: mean(played, "trips"),
      counter: mean(played, "counter"),
      casts: mean(played, "cast"),
      perches: mean(played, "high"),
      ring: mean(played, "core"),
      moved: mean(played, "steps"),
      medianSeconds: median(played, "sec"),
      medianMin: median(played, "min"),
      medianBoss: spec.boss ? median(played, "boss") : null,
      medianQuiet: median(played, "deadAir"),
      medianTail: median(played, "tail"),
      maxTail: played.length ? Math.max(...played.map((n) => n.tail)) : null,
    };
  });
  return {
    ...count(rows),
    record,
    paired,
    deaths,
    nightsPlayed: ever.length,
    medianHits: median(rows, "hits"),
    medianWin: median(
      rows.filter((r) => r.win),
      "seconds",
    ),
    medianCounters: median(rows, "counters"),
    medianSnared: median(rows, "snares"),
    medianSaved: median(rows, "saved"),
    meanStolen: mean(rows, "stolen"),
    byMap: Object.fromEntries(maps.map((k) => [k, count(rows.filter((r) => r.map === k))])),
    nights,
  };
}
function verify(row, job) {
  for (const key of ["id", "seed", "diff", "profile"]) assert.equal(row[key], job[key]);
  assert.equal(row.map, maps[Math.floor(G.rng(job.seed)() * maps.length)]);
  assert.equal(row.win, row.done === 10);
  assert.equal(row.unbroken, row.win && row.stolen === 0);
  assert.equal(row.nights.length, row.done + +!row.win);
  assert.equal(row.nights.filter((n) => n.cleared).length, row.done);
  assert.ok(row.win ? !row.cause : !!row.cause);
  for (const [i, n] of row.nights.entries()) {
    assert.equal(n.index, i + 1);
    assert.ok(n.sec > 0 && n.sec <= 160 && n.min >= 0 && n.active >= 0 && n.active <= 100);
    if (n.cleared) assert.equal(n.saved + n.stolen, +!!G.NIGHTS[i].thief);
  }
  if (["bare", "stack", "neglect", "counter", "kite", "pilgrim"].includes(row.id)) assert.equal(row.snares, 0);
  if (row.id === "fixed")
    assert.equal(
      sum(row.nights, (n) => n.steps),
      0,
    );
  if (row.id === "auto") assert.equal(row.aim, 0);
  if (row.id === "noBell") assert.equal(row.knells, 0);
}
const key = (job) => [job.id, job.diff, job.seed].join("/");
async function evaluate({ work, seed, count, jobs, players, prior, smoke }) {
  const digest = fingerprint();
  const original = require("../docs/run-reports/v22-players.json");
  const horde = players.digest === original.digest ? "classic" : "hunt";
  if (horde === "classic") assert.deepEqual(players, original, "Expected the published v22 controls");
  else assert.equal(players.digest, digest, "Policies were selected under different rules");
  const { selected, entries } = roster(players, prior);
  assert.ok(
    [seed, count, jobs].every(Number.isInteger) && jobs >= 1 && count > 0 && seed >= 0 && seed + count <= 2 ** 32,
  );
  const matrix = smoke ? entries.filter((e) => [selected, "stack", "kite"].includes(e.id)) : entries;
  const tasks = [];
  for (let i = seed; i < seed + count; i++)
    for (const diff of modes) for (const entry of matrix) tasks.push({ ...entry, seed: i, diff, horde });
  const expected = new Map(tasks.map((t) => [key(t), t]));
  assert.equal(expected.size, tasks.length);
  fs.mkdirSync(work, { recursive: true });
  const plan = createHash("sha256")
    .update(JSON.stringify({ seed, count, digest, horde, matrix, node: process.version }))
    .digest("hex");
  const file = path.join(work, plan + ".jsonl");
  const cache = new Map();
  function accept(row) {
    const id = key(row);
    assert.ok(!cache.has(id), "Duplicate " + id);
    verify(row, expected.get(id));
    cache.set(id, row);
  }
  if (fs.existsSync(file)) {
    const data = fs.readFileSync(file);
    const valid = data.lastIndexOf(10) + 1;
    // Only the incomplete final line of this tool's own cache can
    // be lost if the process stopped during a write.
    if (valid < data.length) fs.truncateSync(file, valid);
    for (const s of data.subarray(0, valid).toString().split("\n")) if (s) accept(JSON.parse(s));
  }
  const rest = tasks.filter((t) => !cache.has(key(t)));
  const progress = () => console.error(cache.size + "/" + tasks.length + " games verified");
  progress();
  if (rest.length)
    await pool(rest, jobs, (row) => {
      accept(row);
      fs.appendFileSync(file, JSON.stringify(row) + "\n");
      if (cache.size % 64 === 0) progress();
    });
  assert.equal(cache.size, tasks.length);
  assert.equal(fingerprint(), digest, "Rules changed during the audit");
  const results = {};
  for (const diff of modes) {
    const group = (id) => Array.from({ length: count }, (_, i) => cache.get(key({ id, diff, seed: seed + i })));
    const reference = group(selected);
    results[diff] = Object.fromEntries(matrix.map(({ id }) => [id, summary(group(id), reference)]));
  }
  const rows = tasks.map((t) => cache.get(key(t)));
  return {
    node: process.version,
    digest,
    horde,
    playersDigest: players.digest,
    seed,
    count,
    selected,
    search: players.names,
    pilot: prior.names,
    runs: rows.length,
    nights: sum(rows, (r) => r.nights.length),
    timeouts: 0,
    outcomes: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    results,
  };
}
async function main() {
  const folder = path.join(root, "docs/run-reports");
  const { values: v } = parseArgs({
    options: {
      work: { type: "string", default: "runs/audit" },
      players: { type: "string", default: path.join(folder, "v22-players.json") },
      seed: { type: "string", default: "69641" },
      count: { type: "string", default: "64" },
      jobs: { type: "string", default: "4" },
      smoke: { type: "boolean", default: false },
    },
  });
  const data = await evaluate({
    ...v,
    seed: +v.seed,
    count: +v.count,
    jobs: +v.jobs,
    players: read(v.players),
    prior: read(path.join(folder, "v22-pilot.json")),
  });
  console.log(JSON.stringify(data, null, 2));
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { fingerprint, roster, summary, verify, evaluate };
