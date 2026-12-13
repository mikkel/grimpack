/* Same player and public warning rules on the chosen road. Outcomes
   from a single campaign share the same prior fights, so resample
   whole campaigns, retaining each four-way comparison intact. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { total, by, intervals, mean } = require("./statistics.js");
const { names } = require("../../road/raid.js");
const fields = ["pressure", "theft", "dead", "failure", "loss", "tension", "damage", "danger", "before"];

function compare(d) {
  const { pick, neutral, cases, beliefs } = d;
  assert.equal(cases.length, 4);
  assert.equal(beliefs.length, 4);
  assert.equal(cases[0].form, 0);
  assert.deepEqual(cases.map((r) => r.form).sort(), [0, 1, 2, 3]);
  assert.equal(new Set(cases.map((o) => o.tickets)).size, 1);
  for (const r of cases) {
    for (const k of fields) assert.ok(Number.isFinite(r[k]));
    assert.equal(r.failure, +!!(r.dead || r.theft));
    assert.ok(!r.before || r.dead);
  }
  const chosen = cases[pick];
  const spread = (k) => new Set(cases.map((o) => o[k])).size > 1;
  const uniform = Object.fromEntries(fields.map((k) => [k, total(cases, (o) => o[k]) / 4]));
  return {
    night: d.night,
    early: d.early,
    chosen,
    uniform,
    prior: cases[neutral],
    base: cases[0],
    name: names[chosen.form],
    adjusted: +(pick !== neutral),
    variedDraft: +spread("draft"),
    variedPosts: +spread("posts"),
    variedFire: +spread("fire"),
    variedFailure: +spread("failure"),
    predicted: beliefs[pick] - total(beliefs) / 4,
    max: Math.max(...cases.map((t) => t.pressure)),
    min: Math.min(...cases.map((t) => t.pressure)),
    cases,
  };
}
function tally(rows) {
  const average = (f) => Object.fromEntries(fields.map((k) => [k, mean(rows, (d) => f(d)[k])]));
  const delta = (t) => Object.fromEntries(fields.map((k) => [k, mean(rows, (d) => d.chosen[k] - d[t][k])]));
  return {
    decisions: rows.length,
    orders: by(
      rows,
      (r) => r.name,
      (a) => a.length,
    ),
    adjusted: total(rows, (r) => r.adjusted),
    distinctDraft: total(rows, (r) => r.variedDraft),
    distinctPosts: total(rows, (r) => r.variedPosts),
    distinctFire: total(rows, (r) => r.variedFire),
    failureChanged: total(rows, (r) => r.variedFailure),
    predictedPressureGain: mean(rows, (r) => r.predicted),
    actualPressureRange: mean(rows, (r) => r.max - r.min),
    announced: average((r) => r.chosen),
    uniform: average((r) => r.uniform),
    vsUniform: delta("uniform"),
    vsOriginal: delta("base"),
    vsPrior: delta("prior"),
  };
}
function report(entries, source) {
  const data = [...entries].sort((a, b) => a.seed - b.seed);
  assert.ok(data.length);
  const { profile, diff, route } = data[0];
  for (const [i, t] of data.entries()) {
    assert.equal(t.seed, data[0].seed + i);
    assert.deepEqual([t.profile, t.diff, t.route], [profile, diff, route]);
    assert.deepEqual(
      t.decisions.map((d) => d.night),
      [2, 3, 4, 6, 7, 8, 9].slice(0, t.decisions.length),
    );
  }
  const campaigns = data.map((t) => t.decisions.map(compare)),
    rows = campaigns.flat();
  assert.ok(rows.length);
  const effects = Object.fromEntries(
    ["uniform", "base", "prior"].flatMap((t) => fields.map((k) => [k + "-" + t, (d) => d.chosen[k] - d[t][k]])),
  );
  const digest = createHash("sha256");
  for (const c of data) digest.update(JSON.stringify(c) + "\n");
  return {
    source,
    revision: require("./revision.js").identify(entries),
    sortedJsonlSha256: digest.digest("hex"),
    firstSeed: data[0].seed,
    lastSeed: data.at(-1).seed,
    profile,
    diff,
    route,
    campaigns: data.length,
    won: total(data, (t) => t.won),
    trials: rows.length * 4,
    ...tally(rows),
    byNight: by(rows, (r) => r.night, tally),
    bell: by(rows, (r) => (r.early ? "ring" : "gift"), tally),
    strategies: by(
      rows.flatMap((r) => r.cases),
      (o) => names[o.form],
      (a) => Object.fromEntries(fields.map((k) => [k, mean(a, (r) => r[k])])),
    ),
    bootstrap95: intervals(campaigns, effects),
    replicates: 2000,
  };
}
function main() {
  const { values: v, positionals } = parseArgs({
    options: { out: { type: "string" }, source: { type: "string" } },
    allowPositionals: true,
  });
  const stats = report(fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse), v.source);
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(stats, null, 2) + "\n");
  console.log(stats.campaigns, "seeds", stats.won, "wins", stats.trials, "trials", stats.orders);
  console.table(
    fields.map((k) => ({
      measure: k,
      announced: stats.announced[k],
      uniform: stats.uniform[k],
      vsUniform: stats.vsUniform[k],
      paired95: stats.bootstrap95[k + "-uniform"].join(" to "),
      vsOriginal: stats.vsOriginal[k],
      vsPrior: stats.vsPrior[k],
    })),
  );
}
if (require.main === module) main();
module.exports = { compare, tally, report };
