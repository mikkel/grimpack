/* Prospective test on fresh seeds. Keeping zero differences in the
   denominator is essential. Otherwise rare changes look too effective. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { mean, by, intervals } = require("./statistics.js");
const { identify } = require("./revision.js");
const metrics = [
  "costOfStaying",
  "utility",
  "cleanSwing",
  "possible",
  "trade",
  "safest",
  "defeat",
  "fire",
  "spread",
  "regret",
  "damage",
  "adapt",
  "carry",
  "volley",
  "guard",
];

function contrasts(seed, group, from, to) {
  const effects = Object.fromEntries(
    metrics.map((k) => [
      k,
      (row) => {
        if (row[to] === row[from]) return 0;
        return row.outcomes[row[to]][k] - row.outcomes[row[from]][k];
      },
    ]),
  );
  const split = Map.groupBy(group, (r) => r.seed);
  return {
    switched: group.filter((r) => r[to] !== r[from]).length,
    mean: Object.fromEntries(Object.entries(effects).map(([k, f]) => [k, mean(group, f)])),
    bootstrap95: intervals(
      seed.map((k) => split.get(k) || []),
      effects,
    ),
  };
}
function report(data, source) {
  const ordered = data.slice().sort((a, b) => a.seed - b.seed);
  assert.ok(ordered.length);
  const seeds = ordered.map((c) => c.seed);
  const rows = [];
  for (const [i, game] of ordered.entries()) {
    assert.equal(game.seed, seeds[0] + i);
    assert.equal(game.id, "redeployment");
    const seen = new Set();
    for (const d of game.contests) {
      assert(game.nights.includes(d.night) && d.night >= 2 && !seen.has(d.night));
      seen.add(d.night);
      assert.equal(new Set(d.ids).size, 3);
      for (const index of [d.reference, d.moving]) {
        assert.ok([0, 1, 2].includes(index));
        assert(d.scores[0] - d.scores[index] <= 0.48);
      }
      if (d.reference || d.moving) {
        assert.equal(d.outcomes.length, 3);
        for (const v of d.outcomes)
          for (const k of metrics)
            assert.ok(Number.isFinite(v[k]) || (k === "trade" && typeof v[k] === "boolean"));
      } else assert.equal(d.outcomes, null);
      rows.push({ ...d, first: 0, diff: game.diff, profile: game.profile, seed: game.seed });
    }
  }
  const breakdown = (items) => ({
    boards: items.length,
    changed: items.filter((d) => d.outcomes).length,
    movingRanks: [0, 1, 2].map((n) => items.filter((d) => d.moving === n).length),
    referenceRanks: [0, 1, 2].map((n) => items.filter((d) => d.reference === n).length),
    referenceMinusFirst: contrasts(seeds, items, "first", "reference"),
    movingMinusFirst: contrasts(seeds, items, "first", "moving"),
    movingMinusReference: contrasts(seeds, items, "reference", "moving"),
  });
  return {
    source,
    revision: identify(ordered),
    sha256: createHash("sha256")
      .update(ordered.map((t) => JSON.stringify(t) + "\n").join(""))
      .digest("hex"),
    campaigns: ordered.length,
    firstSeed: seeds[0],
    lastSeed: seeds.at(-1),
    reached: ordered.filter((t) => t.contests.length).length,
    fights: rows.filter((r) => r.outcomes).length * 12,
    planned: ordered.reduce((a, c) => a + c.nights.length, 0),
    comparison:
      "Re-rank the same three proposals before pairing with the other road. Compare predicted utility alone and with extra weight on repositioning, a living defense and a safe escape. Both are subject to the same structural penalty.",
    primary:
      "Cost of staying in formation minus the best of three other deployments. Higher means repositioning mattered more.",
    denominator:
      "Reached dawns on nights 2 to 10. Agreements count as zero even when no extra fights were necessary. Resample entire campaigns.",
    replicates: 2000,
    ...breakdown(rows),
    mode: by(rows, (r) => r.diff, breakdown),
    stage: by(rows, (r) => (r.night % 5 === 0 ? "boss" : r.night < 5 ? "valley" : "ascent"), breakdown),
  };
}
function main() {
  const { values: v, positionals } = parseArgs({
    options: { out: { type: "string" }, source: { type: "string" } },
    allowPositionals: true,
  });
  const data = fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse);
  const r = report(data, v.source);
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, r.boards, r.changed, r.fights);
  for (const k of ["referenceMinusFirst", "movingMinusFirst", "movingMinusReference"])
    console.log(k, r[k].switched, r[k].mean.costOfStaying, r[k].bootstrap95?.costOfStaying);
}
if (require.main === module) main();
module.exports = { report };
