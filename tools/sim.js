/* Compare policies on the same seeds using the actual fixed-step game.
   node tools/sim.js [count] [first-seed] [--profiles=kite,orbit]
     [--modes=vigil,torment] [--jobs=2] [--json] [--classic]
   Use playsim.js for per-night data on an individual policy. */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { availableParallelism } = require("node:os");
const { parseArgs } = require("node:util");
const { run, profiles } = require("./playsim.js");
const G = require("../balance.js");

function median(values) {
  if (!values.length) return null;
  const xs = values.slice().sort((a,b) => a-b);
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid-1] + xs[mid]) / 2;
}

function summarize(rows) {
  const { style, diff, seed } = rows[0];
  const winners = rows.filter(r => r.end === "win");
  const timeouts = rows.filter(r => r.end === "wave").map(r => r.seed);
  const nights = G.NIGHTS.map((_, i) => {
    const waves = rows.map(r => r.waves[i]).filter(Boolean);
    const mid = key => median(waves.map(w => w[key]));
    return { reached: waves.length, cleared: waves.filter(w => w.cleared).length,
      seconds: mid("sec"), damage: mid("dmg"), minHP: mid("min"), enemies: mid("peak"), boss: mid("boss") };
  });
  return { style, diff, horde:rows[0].horde, firstSeed: seed, count: rows.length, wins: winners.length, unbroken:winners.filter(r=>r.unbroken).length, timeouts,
    winningSeconds: median(winners.map(r => r.seconds)),
    actions: Object.fromEntries(["knells","counters","severs","deflections","dashes"].map(k => [k, median(rows.map(r => r[k]))])),
    knellDamage: median(rows.map(r => Math.round(100 * (r.damage.Knell || 0) /
      Math.max(1, Object.values(r.damage).reduce((a, b) => a + b, 0))))),
    longestCleanup: Math.max(...rows.map(r => Math.max(...r.waves.map(w => w.tail)))), nights };
}

function simulate({ style, diff, count, seed, horde }) {
  const rows = [];
  for (let i = 0; i < count; i++) rows.push(run(seed + i, style, diff, null, horde));
  return summarize(rows);
}

function worker(job) {
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: job });
    w.once("error", reject);
    w.once("message", resolve);
    w.once("exit", code => { if (code) reject(new Error("Worker exited " + code)); });
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      profiles: { type: "string", default: "planner,trained,stack,bare,field,counter,kite" },
      modes: { type: "string", default: "vigil,torment" },
      jobs: { type: "string", default: String(Math.min(4, availableParallelism())) },
      json: { type: "boolean" },
      classic: { type:"boolean" },
    },
    allowPositionals: true,
  });
  const count = Number(positionals[0] ?? 4), seed = Number(positionals[1] ?? 100);
  const jobs = Number(values.jobs);
  if (![count,seed,jobs].every(Number.isInteger) || seed < 0 || count < 1 || seed + count > 2**32 || jobs < 1 || positionals.length > 2) {
    throw new Error("Use a positive count and job limit, with all seeds in 0..4294967295.");
  }
  const modes = values.modes.split(","), styles = values.profiles.split(",");
  if (!styles.every(k => profiles.includes(k))) throw new Error("Valid profiles are " + profiles.join(", "));
  if (!modes.every(k => Object.hasOwn(G.DIFFS, k))) throw new Error("Valid modes are " + Object.keys(G.DIFFS).join(", "));
  const plans = modes.flatMap(diff => styles.map(style => ({ style, diff, count, seed, horde: values.classic ? "classic" : "hunt" })));
  const results = [];
  let next = 0;
  async function work() {
    while (next < plans.length) {
      const index = next++;
      results[index] = jobs > 1 ? await worker(plans[index]) : simulate(plans[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, plans.length) }, work));
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else {
    console.log(values.classic ? "Classic" : "Hunt", "· Seeds", seed, "to", seed+count-1, "· combat time in seconds · cleanup from last four non-boss foes");
    console.log("Mode     Profile     Runs  Reach 5  Reach 10  Wins  Unbroken  Timeouts  Median win  Max cleanup");
    for (const r of results) {
      const nums = [r.count, r.nights[4].reached, r.nights[9].reached, r.wins, r.unbroken,
        r.timeouts.length, r.winningSeconds ?? "-", r.longestCleanup];
      console.log(r.diff.padEnd(9) + r.style.padEnd(11) + nums.map((n, i) => String(n).padStart([5,9,10,6,10,10,12,13][i])).join(""));
      if (r.timeouts.length) console.error("Timed out seeds", r.timeouts);
    }
  }
  if (results.some(r => r.timeouts.length)) process.exitCode = 1;
}

if (!isMainThread) parentPort.postMessage(simulate(workerData));
else if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { median, summarize };
