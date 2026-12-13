/* Factorial contrasts on matched nights. The path is always the live
   campaign's path. Holding tonight's opening fixed avoids conditioning
   later comparisons on surviving an earlier intervention. */
"use strict";
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { total, mean, intervals } = require("./statistics.js");
const { bundle, sides, order, selection } = require("./routing-trials.js");
const keys = ["done", "loss", "stolen", "hits", "near", "sec", "leads", "turned", "reassigned", "binds"];
function contrast(groups, weights) {
  const metrics = Object.fromEntries(
    keys.map((k) => [k, ({ cases }) => total(cases, (r, i) => weights[i] * r[k])]),
  );
  const rows = groups.flat();
  return {
    difference: Object.fromEntries(keys.map((k) => [k, mean(rows, metrics[k])])),
    bootstrap95: intervals(groups, metrics),
  };
}
function changed(rows, arm) {
  const count = (f) => total(rows, ({ cases: c }) => f(c[0], c[arm]));
  return {
    liveSurvivesAlone: count((a, b) => a.done && !b.done),
    fixedSurvivesAlone: count((a, b) => b.done && !a.done),
    differentWounds: count((a, b) => a.loss !== b.loss),
    differentTheft: count((a, b) => a.stolen !== b.stolen),
    differentSpells: count((a, b) => a.spells !== b.spells || a.binds !== b.binds),
    differentBolts: count(
      (a, b) => a.leads !== b.leads || a.turned !== b.turned || a.reassigned !== b.reassigned,
    ),
  };
}
function describe(groups) {
  const rows = groups.flat();
  return {
    openings: rows.length,
    outcomes: Object.fromEntries(
      order.map((arm, index) => {
        const sample = rows.map((r) => r.cases[index]);
        return [
          arm,
          {
            survives: total(sample, (r) => r.done),
            mean: Object.fromEntries(keys.map((k) => [k, mean(sample, (r) => r[k])])),
            reads: Object.fromEntries(selection.map((k) => [k, total(sample, (r) => r.reads[k])])),
            ...(index ? { comparedWithLive: changed(rows, index) } : {}),
          },
        ];
      }),
    ),
    // Factors are always live minus fixed. All four potential outcomes
    // are observed, including the simultaneous switch.
    knight: contrast(groups, [0.5, -0.5, 0.5, -0.5]),
    pack: contrast(groups, [0.5, 0.5, -0.5, -0.5]),
    interaction: contrast(groups, [1, -1, -1, 1]),
    liveVsBothFixed: contrast(groups, [1, 0, 0, -1]),
  };
}
function report(input, source) {
  const runs = input.slice().sort((a, b) => a.seed - b.seed);
  assert.ok(runs.length);
  runs.forEach((r, i) => {
    assert.equal(r.seed, runs[0].seed + i);
    assert.equal(r.bundle, bundle, "Run belongs to another release");
    for (const k of ["diff", "profile", "route"]) assert.equal(r[k], runs[0][k]);
    assert.ok(r.nights.length && r.nights.length <= 10);
    r.nights.forEach((n, j) => {
      assert.equal(n.night, j + 1);
      assert.equal(n.cases.length, 4);
      assert.equal(n.cases[0].done, +(r.won || j + 1 < r.nights.length));
      for (const c of n.cases) {
        assert.ok(keys.every((k) => Number.isFinite(c[k])));
        assert.ok(selection.every((k) => Number.isSafeInteger(c.reads[k]) && c.reads[k] >= 0));
      }
    });
    if (r.won) assert.equal(r.nights.length, 10);
  });
  const { seed, diff, profile, route } = runs[0];
  const all = describe(runs.map((r) => r.nights));
  const dataHash = createHash("sha256")
    .update(runs.map((r) => JSON.stringify(r) + "\n").join(""))
    .digest("hex");
  return {
    source,
    revision: require("./revision.js").identify(input),
    bundleSha256: bundle,
    sortedJsonlSha256: dataHash,
    firstSeed: seed,
    lastSeed: runs.at(-1).seed,
    campaigns: runs.length,
    diff,
    profile,
    route,
    sides,
    won: total(runs, (r) => r.won),
    change:
      "During combat only, replace a side’s routed E22 code with the mean of its own learned particles. Keep the context and all other parameters.",
    observations:
      "Four fights at each dawn actually reached by the live pilot. Check that the live replay matches and all four share gear, health and posts. Commands can react.",
    unit: "Means per reached night. 2,000 bootstrap draws by campaign. Secondary intervals are pointwise. Wounds include damage later healed.",
    direction:
      "Positive means more with routing active. Each side’s effect averages over both states of the other. Interaction is the change in the knight effect when the pack routes.",
    limits:
      "This compares battles from a live campaign, not four independent campaigns. Fixed codes use the same decoder without retraining.",
    ...all,
  };
}
function main() {
  const { values, positionals } = parseArgs({
    options: { source: { type: "string" }, out: { type: "string" } },
    allowPositionals: true,
  });
  const input = fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse);
  const r = report(input, values.source);
  for (const name of order)
    assert.ok(
      Object.values(r.outcomes[name].reads).every((v) => v > 0),
      "Missing network observations",
    );
  if (values.out) fs.writeFileSync(values.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, r.openings, r.won);
  console.table(order.map((arm) => ({ arm, ...r.outcomes[arm].mean })));
  for (const name of ["knight", "pack", "interaction", "liveVsBothFixed"]) {
    const v = r[name];
    console.log(name, ...["done", "loss", "stolen"].map((k) => [k, v.difference[k], ...v.bootstrap95[k]]));
  }
}
if (require.main === module) main();
module.exports = { report, contrast, changed };
