/* Score the blueprint chosen by the served policy on matched simulations.
   The policy receives only the measurements available before travel.
   Keep the structural winner (first plan) as a paired control. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { total, mean, by, intervals } = require("./statistics.js");
const { heldOut } = require("./held-out.js");
const Grounds = require("../../road/grounds.js");
const weights = [0.42, 0.26, 0.22, 0.1];
const avg = (rows, f) => total(rows, f) / rows.length;
const range = (v) => Math.max(...v) - Math.min(...v);
function measure(rows) {
  const harm = rows.map((r) => total(weights, (w, k) => w * r.y[k]));
  const best = Math.min(...harm);
  const saved = rows.map((r) => +(r.y[1] + r.y[2] === 0));
  const loss = rows.map((r) => r.loss);
  const fire = rows.map((r) => r.y[1]);
  const defeat = rows.map((r) => r.y[2]);
  // A reversal in the player's goals. Two living replies exist. The one
  // defending a fire gives up at least ten HP compared with the other.
  const trade = rows.some(
    (r, i) => saved[i] && rows.some((q, j) => fire[j] && !defeat[j] && q.loss + 10 <= r.loss),
  );
  return {
    harm: avg(harm),
    damage: avg(loss),
    fire: avg(fire),
    defeat: avg(defeat),
    danger: avg(rows, (r) => r.y[3]),
    crowd: avg(rows, (r) => r.y[4]),
    kept: avg(saved),
    safest: best,
    spread: range(harm),
    regret: avg(harm) - best,
    trade,
    costOfStaying: harm[1] - Math.min(harm[0], harm[2], harm[3]),
    contest: +!!(range(fire) || range(defeat)),
    possible: +!!Math.max(...saved),
    cleanSwing: range(saved),
    swingFire: range(fire),
    swingSurvival: range(defeat),
    hpRange: range(loss),
    peak: Math.max(...harm),
    hot: avg(rows, (r) => r.hot),
    adapt: harm[0],
    carry: harm[1],
    volley: harm[2],
    guard: harm[3],
    seconds: avg(rows, (r) => r.seconds),
  };
}
function read(buffer, previews, seed, choose) {
  assert.deepEqual(
    [0, 4, 8].map((i) => previews.readUInt32LE(i)),
    [159, 109, 115],
  );
  assert.deepEqual(
    [0, 4, 8].map((i) => buffer.readUInt32LE(i)),
    [109, 6, 19],
  );
  const bytes = 128 * 4;
  assert.equal((buffer.length - 12) % (12 * bytes), 0);
  const width = 274 * 4;
  const count = (buffer.length - 12) / (12 * bytes);
  assert.equal(previews.length, 12 + count * 3 * width);
  const games = [];
  for (let at = 12; at < buffer.length; at += 12 * bytes) {
    const menu = [],
      truth = [];
    let n, called;
    for (let i = 0; i < 3; i++) {
      const outcomes = [];
      for (let j = 0; j < 4; j++) {
        const row = Array.from({ length: 128 }, (_, k) => buffer.readFloatLE(at + (i * 4 + j) * bytes + k * 4));
        assert.ok(row.every(Number.isFinite));
        const x = row.slice(0, 109),
          y = row.slice(109, 115);
        const [origin, night, rank, reply, proposal, score, ring, hot, loss, seconds] = row.slice(115);
        n ??= night;
        called ??= ring;
        assert.deepEqual([origin, night, rank, reply, ring], [seed, n, i, j, called]);
        assert.equal(Math.round(x[0] * 10), n);
        assert.ok(y.every((v) => v >= 0 && v <= 1));
        // Both archives must describe exactly this proposal. Every
        // deployment is measured *before* borrowing any of its outcomes.
        if (j === 0) {
          const base = 12 + (games.length * 3 + i) * width;
          const row = Array.from({ length: 274 }, (_, k) => previews.readFloatLE(base + 4 * k));
          assert.ok(row.every(Number.isFinite));
          assert.deepEqual(row.slice(159), [...x, seed, night, rank, proposal, score, ring]);
          menu.push({ x, score, prospect: row.slice(0, 159) });
        } else {
          assert.deepEqual(x, menu[i].x);
          assert.equal(score, menu[i].score);
          assert.equal(proposal, outcomes[0].proposal);
        }
        outcomes.push({ y, proposal, loss, hot, seconds });
      }
      const v = measure(outcomes);
      v.utility = Grounds.utility(
        [
          v.harm,
          v.damage,
          v.fire,
          v.defeat,
          v.danger,
          v.crowd,
          0,
          v.safest,
          v.spread,
          v.regret,
          v.costOfStaying,
          v.contest,
          1 - v.possible,
        ],
        n,
        !!menu[i].x[2],
      );
      truth.push(v);
    }
    assert.ok(menu.every((o, i) => !i || o.score <= menu[i - 1].score));
    const { index } = choose(menu);
    assert.ok(Number.isInteger(index) && index >= 0 && index < 3);
    games.push({
      seed,
      night: n,
      called,
      hard: !!menu[0].x[2],
      index,
      rejectedMargin: menu[0].score - menu[index].score,
      first: truth[0],
      choice: truth[index],
      truth,
    });
  }
  return games;
}
function summary(rows) {
  if (!rows.length) return { boards: 0 };
  const keys = Object.keys(rows[0].first);
  const entries = (f) => Object.fromEntries(keys.map((k) => [k, mean(rows, (r) => f(r, k))]));
  return {
    boards: rows.length,
    trials: 12 * rows.length,
    ranks: [0, 1, 2].map((j) => total(rows, (r) => r.index === j)),
    meanScoreGivenUp: mean(rows, (r) => r.rejectedMargin),
    first: entries((r, k) => r.first[k]),
    learned: entries((r, k) => r.choice[k]),
    uniform: entries((r, k) => avg(r.truth, (t) => t[k])),
    paired: entries((r, k) => r.choice[k] - r.first[k]),
    // For context only. An oracle knows the outcomes of all twelve fights.
    maximumCleanSwing: mean(rows, (r) => Math.max(...r.truth.map((t) => t.cleanSwing))),
    maximumSpread: mean(rows, (r) => Math.max(...r.truth.map((t) => t.spread))),
  };
}
// Reproduce the first terrain test under the original utility-only
// rule even when the game itself now values redeployment. Both rules
// are tested prospectively by redeployment-report.js on new seeds.
function original(menu) {
  return Grounds.rank(menu, Grounds.comparison(menu), false);
}
function report({ work, source, start, count, choose = original }) {
  const study = start == null && count == null ? heldOut("grounds") : null;
  if (study) ({ start, count } = study);
  assert.ok(
    Number.isSafeInteger(start) && Number.isSafeInteger(count) && count > 0,
    "Supply both bounds to override the test set",
  );
  const hash = createHash("sha256");
  const campaigns = Array.from({ length: count }, (_, i) => {
    const data = fs.readFileSync(path.join(work, "grounds-" + (start + i) + ".f32"));
    const previews = fs.readFileSync(path.join(work, "prospect-" + (start + i) + ".f32"));
    hash.update(data).update(previews);
    return read(data, previews, start + i, choose);
  });
  const all = campaigns.flat();
  const keys = [
    "utility",
    "spread",
    "regret",
    "safest",
    "costOfStaying",
    "damage",
    "defeat",
    "fire",
    "danger",
    "trade",
    "contest",
    "possible",
    "cleanSwing",
    "swingSurvival",
    "swingFire",
  ];
  const measures = Object.fromEntries(keys.map((k) => [k, (r) => r.choice[k] - r.first[k]]));
  return {
    source,
    modelSHA256: study?.sha256,
    firstSeed: start,
    lastSeed: start + count - 1,
    seeds: count,
    sha256: hash.digest("hex"),
    trialsPerChoice: "Three floors, four placements per floor. One set per dawn and seed.",
    comparison:
      "Selected floor minus the highest structural score. Rehearse the carried towers before any pack opens. Paired intervals resample whole seeds.",
    weights,
    styles: Grounds.goals,
    ...summary(all),
    replicates: 2000,
    bootstrap95: intervals(campaigns, measures),
    byMode: by(all, (r) => (r.hard ? "torment" : "vigil"), summary),
    byStage: by(
      all,
      (r) => (r.night === 1 ? "first" : r.night % 5 === 0 ? "bell" : r.night < 5 ? "valley" : "ascent"),
      summary,
    ),
    byNight: by(all, (r) => r.night, summary),
  };
}
if (require.main === module) {
  const { values: v } = parseArgs({
    options: {
      source: { type: "string" },
      work: { type: "string" },
      out: { type: "string" },
      start: { type: "string" },
      count: { type: "string" },
    },
  });
  if (!v.source || !v.work) throw Error("Supply --source and --work");
  if (!Grounds.ready) throw Error("Missing map policy");
  const r = report({ ...v, start: v.start && +v.start, count: v.count && +v.count });
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(r, null, 2) + "\n");
  const { boards, trials, ranks, paired, bootstrap95 } = r;
  console.log({ boards, trials, ranks, paired, bootstrap95 });
}
module.exports = { measure, read, summary, report };
