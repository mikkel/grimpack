/* Pair each choice with the other forward pass on the very same view.
   Keep observations clustered by campaign, including nights with no
   eligible decision. The comparison never advances an alternative world. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { protocol } = require("./paired-moves.js");
const { bundle, selection } = require("./routing-trials.js");
const { identify } = require("./revision.js");
const { bootstrap, round, total } = require("./statistics.js");
const targets = ["knight", "pyre", "spire", "gallows", "frost"];
const fields = ["done", "loss", "stolen", "hpOut", "min", "sec", "shots", "landed", "reassigned", "turned"];
const bins = [30, 60, 90];
const hash = (a) =>
  createHash("sha256")
    .update(a.map((r) => JSON.stringify(r) + "\n").join(""))
    .digest("hex");
const sorted = (a) => a.slice().sort((a, b) => a.seed - b.seed);
function match(input, battles) {
  assert.ok(input.length);
  assert.equal(input.length, battles.length);
  const revision = identify([...input, ...battles]);
  assert.equal(revision?.modelsSha256, bundle);
  for (const [i, r] of input.entries()) {
    const old = battles[i];
    assert.equal(old.id, "routing");
    assert.equal(r.id, "paired-moves");
    assert.equal(r.protocol, protocol, "Unexpected measurement code");
    assert.equal(r.bundle, bundle);
    assert.equal(r.seed, input[0].seed + i);
    assert.equal(r.diff, "torment");
    assert.equal(r.profile, "double");
    assert.equal(r.route, "counsel");
    for (const k of ["seed", "diff", "route", "profile", "bundle", "won"]) assert.equal(r[k], old[k], k);
    assert.equal(r.nights.length, old.nights.length);
    assert.ok(r.nights.length && r.nights.length <= 10);
    if (r.won) assert.equal(r.nights.length, 10);
    for (const [j, d] of r.nights.entries()) {
      const ref = old.nights[j],
        actual = ref.cases[0];
      const mark = "Seed " + r.seed + ", night " + (j + 1);
      assert.equal(d.night, j + 1, mark);
      assert.equal(d.night, ref.night, mark);
      assert.equal(d.site, ref.site, mark);
      assert.deepEqual(d.reads, actual.reads, mark + " reads");
      assert.deepEqual(
        d.outcome,
        fields.map((k) => actual[k]),
        mark + " fight",
      );
      assert.ok(d.outcome.every(Number.isFinite));
      assert.ok(selection.every((k) => Number.isSafeInteger(d.reads[k]) && d.reads[k] >= 0));
      const count = (k, p = "n") => d[k]?.[p] ?? 0;
      assert.equal(count("call"), d.reads.calls);
      for (const t of bins) {
        assert.equal(count("sight" + t), d.reads.pursuit);
        assert.ok(count("error" + t) <= count("sight" + t));
      }
      assert.ok(2 * count("target") <= d.reads.opportunity);
      assert.ok(2 * count("step") <= d.reads.footwork);
      assert.ok(2 * count("cord") <= d.reads.cord);
      assert.ok(count("turn") + count("blocked") + count("bell") <= d.reads.stride);
      assert.ok(count("lead") <= count("blocked"));
      assert.ok(count("shot") + count("shell") <= count("blocked"));
      assert.ok(count("shotError") <= count("shot") && count("shellError") <= count("shell"));
      assert.equal(
        total(targets, (k) => count("target", k)),
        count("target"),
      );
      assert.equal(
        total(targets, (k) => count("target", k + "Swaps")),
        count("target", "changed"),
      );
      for (const v of Object.values(d))
        if (v?.n !== undefined) {
          assert.ok(Number.isSafeInteger(v.n) && v.n > 0);
          assert.ok(Number.isSafeInteger(v.changed) && v.changed >= 0 && v.changed <= v.n);
        }
    }
  }
  return revision;
}
function grouped(runs, key) {
  return runs.map((r) => r.nights.map((t) => t[key]).filter(Boolean));
}
function ratio(n, d) {
  return d ? round(n / d) : null;
}
function summary(groups, counts = [], distances = []) {
  const rows = groups.flat(),
    sum = (k) => total(rows, (r) => r[k] ?? 0);
  const n = sum("n"),
    changed = sum("changed");
  const samples = groups.map((a) => [total(a, (r) => r.n), total(a, (r) => r.changed)]);
  return {
    n,
    changed,
    rate: ratio(changed, n),
    bootstrap95: bootstrap(samples, ["rate"])?.rate ?? null,
    nightsChanged: rows.filter((r) => r.changed).length,
    campaignsChanged: samples.filter((a) => a[1]).length,
    ...Object.fromEntries(counts.map((k) => [k, sum(k)])),
    ...Object.fromEntries(distances.map((k) => ["mean" + k[0].toUpperCase() + k.slice(1), ratio(sum(k), n)])),
  };
}
function accuracy(groups, alternatives) {
  const rows = groups.flat();
  const n = total(rows, (r) => r.n);
  const keys = ["errorFixed", ...alternatives];
  const sums = groups.map((a) => [
    total(a, (r) => r.n),
    ...keys.map((k) => total(a, (r) => r[k] - r.errorLive)),
  ]);
  const ci = bootstrap(sums, keys);
  const avg = (k) =>
    ratio(
      total(rows, (r) => r[k]),
      n,
    );
  return {
    n,
    meanError: avg("errorLive"),
    comparisons: Object.fromEntries(
      keys.map((k, j) => {
        const base = j ? k : "fixed";
        return [
          base,
          {
            meanError: avg(k),
            meanReduction: ratio(
              total(sums, (a) => a[j + 1]),
              n,
            ),
            bootstrap95: ci?.[k] ?? null,
            closer: total(rows, (r) => r[j ? k + "Better" : "better"]),
            further: total(rows, (r) => r[j ? k + "Worse" : "worse"]),
          },
        ];
      }),
    ),
  };
}
function report(input, battles, source) {
  const runs = sorted(input),
    old = sorted(battles);
  const revision = match(runs, old);
  const G = (k) => grouped(runs, k);
  const nights = runs.flatMap((r) => r.nights.map((d) => ({ seed: r.seed, ...d })));
  const target = G("target");
  const byTower = Object.fromEntries(
    targets.map((k) => [
      k,
      summary(target.map((a) => a.filter((r) => r[k]).map((r) => ({ n: r[k], changed: r[k + "Swaps"] })))),
    ]),
  );
  const leads = (k) =>
    summary(G(k), ["half", "five", "overTile"], ["distance", ...(k === "lead" ? ["angle"] : [])]);
  const examples = {};
  for (const k of [
    "target",
    "step",
    "cord",
    "call",
    "bell",
    "turn",
    "blocked",
    "lead",
    "shot",
    "shell",
    "sight60",
  ]) {
    const d = nights.find((n) => n[k]?.example);
    if (d) examples[k] = { seed: d.seed, night: d.night, site: d.site, ...d[k].example };
  }
  return {
    source,
    revision,
    bundleSha256: bundle,
    protocolSha256: protocol,
    sortedJsonlSha256: hash(runs),
    routingJsonlSha256: hash(old),
    firstSeed: runs[0].seed,
    lastSeed: runs.at(-1).seed,
    campaigns: runs.length,
    openings: nights.length,
    diff: runs[0].diff,
    profile: runs[0].profile,
    route: runs[0].route,
    reads: Object.fromEntries(selection.map((k) => [k, total(nights, (n) => n.reads[k])])),
    paired:
      "Match every reached night with the live arm of the independent combat trial. Check all six inference totals, survival, wounds, thefts, final and minimum HP, time, shots, hits, swaps and turns.",
    comparison:
      "Each eligible live decision vs its equal particle mixture on the same input, retaining context and decoder. Only the shipped decision advances play. Errors compare predictions with the observed future.",
    units:
      "World pixels and degrees. Changed means a different choice, a shift of at least 8 px for points or half a degree for steering. One tile is 40 px. Rates are fractions. Pointwise 95% intervals resample whole campaigns 2,000 times.",
    notes:
      "Decisions include only consultations. A candidate set may require several reads. Call answers compare the anticipated reply. Step vsBase compares the unmodified utility winner. The Double supplies movement, never human input.",
    aiming:
      "Blocked counts disagreements on using a fallback. Lead includes all mutually clear predictions including side shots. Shot and shell compare central launches to the ordinary velocity fallback instead of a fixed code. A shell also favors crowds.",
    errors:
      "Compare with targets still present at the original distance / speed, rounded to ticks. Missing targets and hits make this a selected sample. Pursuit uses still-running battles 30, 60 or 90 ticks after the enemy observation. Positive reduction means closer with the live model.",
    routing: {
      target: summary(target),
      byTower,
      step: summary(G("step"), ["dash", "vsBase"]),
      call: summary(G("call"), ["answers"]),
      cord: summary(G("cord")),
      bell: summary(G("bell")),
      blocked: summary(G("blocked")),
      lead: leads("lead"),
      turn: summary(G("turn"), ["overTwo"], ["angle"]),
      ...Object.fromEntries(
        bins.map((t) => ["sight" + t, summary(G("sight" + t), ["overTile"], ["distance"])]),
      ),
    },
    againstVelocity: { shot: leads("shot"), shell: leads("shell") },
    errorsByTarget: {
      shot: accuracy(G("shotError"), ["simple"]),
      shell: accuracy(G("shellError"), ["simple"]),
      ...Object.fromEntries(bins.map((t) => ["knight" + t, accuracy(G("error" + t), ["inertia", "still"])])),
    },
    examples,
  };
}
function main() {
  const { values, positionals } = parseArgs({
    options: { source: { type: "string" }, out: { type: "string" } },
    allowPositionals: true,
  });
  assert.equal(positionals.length, 2, "Expected paired-moves.jsonl and routing.jsonl");
  const read = (p) => fs.readFileSync(p, "utf8").trim().split("\n").map(JSON.parse);
  const r = report(...positionals.map(read), values.source);
  if (values.out) fs.writeFileSync(values.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, r.openings, r.reads);
  for (const [k, v] of Object.entries({ ...r.routing, ...r.againstVelocity }))
    if (v.n) console.log(k, v.changed, v.n, v.rate, v.bootstrap95);
  for (const [k, v] of Object.entries(r.errorsByTarget))
    console.log(
      k,
      v.n,
      v.meanError,
      ...Object.entries(v.comparisons).map(([k, x]) => [k, x.meanReduction, x.bootstrap95]),
    );
}
if (require.main === module) main();
module.exports = { match, report, summary, accuracy };
