/* A fresh test of how to use the same nineteen outputs. The knight
   and the horde first play a campaign to choose the dawn, the site
   and the bell. No legal deck, fire or tower change at the fork.
   Hold the other road out of the comparison to isolate the ranking. */
"use strict";
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { parentPort, isMainThread } = require("node:worker_threads");
const { runBatch } = require("./study.js");
const { measured } = require("./revision.js");
const { assign, openings, compare } = require("./plots.js");
const { measure } = require("./ground-report.js");
const Grounds = require("../../road/grounds.js");

function candidateScores(plans, decision) {
  assert.equal(plans.length, 3);
  const menu = plans.map((p) => ({ score: p.score, x: [p.site.night / 10] }));
  const reference = Grounds.rank(menu, decision.estimates, false);
  const moving = Grounds.rank(menu, decision.estimates, true);
  // The same structural list and measurements must be used for each.
  assert.ok(decision.index === reference.index || decision.index === moving.index);
  return {
    reference: reference.index,
    moving: moving.index,
    ids: plans.map((p) => p.proposal),
    scores: plans.map((p) => p.score),
  };
}
function record({ seed, diff }, start, slate, array) {
  assert.equal(array.length, 12 * 128);
  const values = [];
  for (let i = 0; i < 3; i++) {
    const trials = [];
    for (let j = 0; j < 4; j++) {
      const base = (i * 4 + j) * 128;
      const y = array.slice(base + 109, base + 115);
      assert.equal(Math.round(array[base] * 10), start.night);
      assert.equal(!!array[base + 2], diff === "torment");
      assert.ok(y.every((v) => v >= 0 && v <= 1));
      const [s, n, k, r, id, score, bell, hot, loss, seconds] = array.slice(base + 115, base + 125);
      assert.deepEqual(
        [s, n, k, r, id, score, bell],
        [seed, start.night, i, j, slate.ids[i], slate.scores[i], +start.called],
      );
      trials.push({ y, hot, loss, seconds });
    }
    const v = measure(trials);
    v.utility = Grounds.utility(
      [v.harm, 0, 0, 0, 0, 0, 0, v.safest, v.spread, v.regret, v.costOfStaying, v.contest, 1 - v.possible],
      start.night,
      diff === "torment",
    );
    values.push(v);
  }
  return values;
}
function trials(job) {
  const proposals = new Map();
  function plans(_, list, decision) {
    const { site } = list[0];
    if (!job.nights.includes(site.night)) return;
    assert(!proposals.has(site.id));
    proposals.set(site.id, candidateScores(list, decision));
  }
  const starts = openings({ ...job, rules: { plans } });
  const contests = starts.map((start) => {
    const { night, site, called } = start;
    const slate = proposals.get(site);
    assert(slate);
    // Identical choices have exactly zero effect. Keep them in every
    // denominator but skip the twelve repeated fights in this case.
    const outcomes =
      slate.reference || slate.moving ? record(job, start, slate, compare(job, start).rows) : null;
    return { night, site, called, ...slate, outcomes };
  });
  return { ...job, contests };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7626300" },
      count: { type: "string", default: "1600" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const batch = Array.from({ length: +v.count }, (_, i) => {
    const { seed, diff, profile, route, nights } = assign(+v.start + i);
    // Skip Night 1. No one owns towers they could have moved yet.
    return { seed, diff, profile, route, nights: nights.filter((n) => n !== 1), id: "redeployment" };
  });
  await runBatch(batch, v, __filename, 5);
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(measured(trials(job))));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { trials, record, candidateScores };
