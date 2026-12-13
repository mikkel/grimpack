/* Count only full demonstrations that can also be played back through
   RoadEcho. Compare the usual single four-second rewind on the same loss. */
"use strict";
const { parseArgs } = require("node:util");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { protocol, pair } = require("./escapes.js");
const { identify } = require("./revision.js");
const { total, by, mean, intervals } = require("./statistics.js");

const order = (a, b) => a.diff.localeCompare(b.diff, "en") || a.id.localeCompare(b.id, "en") || a.seed - b.seed;
const digest = (rows) => {
  const h = createHash("sha256");
  for (const row of rows) h.update(JSON.stringify(row) + "\n");
  return h.digest("hex");
};
function same(a, b) {
  assert.equal(a.seed, b.seed);
  assert.equal(a.diff, b.diff);
  assert.equal(a.profile, b.id);
  assert.equal(b.profile, b.id);
  assert.equal(a.won, b.won);
  assert.equal(a.days.length, b.nights.length);
  assert.equal(
    total(a.days, (d) => d.kills),
    b.kills,
  );
  return a.days
    .map(({ site, ticks, hp, lost, won, damage, search: s }, i) => {
      const n = b.nights[i];
      assert.deepEqual(
        [site, +(ticks / 60).toFixed(1), hp, lost, won, damage],
        [n.sign, n.sec, n.hpOut, n.stolen, n.done, n.loss],
      );
      assert.equal(!!s, !won || lost > 0);
      if (!s) return;
      const { key, four, tried, total: attempts, result: r } = s;
      assert.ok(tried <= attempts && attempts <= 4);
      if (key) {
        assert.ok(key > 0 && key <= ticks);
        if (!won) assert.equal(key, ticks);
        if (four) assert.ok(r);
      } else assert.ok(won && !attempts);
      if (r) {
        assert.ok(r.at >= 0 && r.at < key && r.at % 12 === 0);
        assert.ok(r.end > r.at && r.hp > 0);
        if (won) assert.ok(r.lost < lost);
      } else assert.equal(tried, attempts);
      return {
        seed: a.seed,
        n: i + 1,
        site,
        won,
        found: !!r,
        earlier: !!r && !four,
        four,
        missing: !key,
        tried,
        at: r?.at,
        rewound: r && (key - r.at) / 60,
        remaining: r && (r.end - r.at) / 60,
        action:
          r &&
          (r.dashing
            ? "continue dash"
            : r.order.dash
              ? "dash"
              : r.order.knell
                ? "knell"
                : r.order.x || r.order.y
                  ? "move"
                  : "hold"),
      };
    })
    .filter(Boolean);
}
const describe = (groups, pick) => {
  const kept = groups.map((g) => g.filter(pick)),
    rows = kept.flat(),
    found = rows.filter((r) => r.found);
  const stats = { demonstrated: (r) => r.found, single: (r) => r.four, additional: (r) => +r.found - +r.four };
  return {
    nights: rows.length,
    missing: total(rows, (r) => r.missing),
    tries: total(rows, (r) => r.tried),
    demonstrated: found.length,
    fourSeconds: total(rows, (r) => r.four),
    recovered: total(rows, (r) => r.earlier),
    byStart: by(
      found,
      (r) => r.tried,
      (g) => g.length,
    ),
    meanSecondsBack: mean(found, (r) => r.rewound),
    meanSecondsPlayed: mean(found, (r) => r.remaining),
    firstMove: by(
      found,
      (r) => r.action,
      (g) => g.length,
    ),
    rates: Object.fromEntries(Object.entries(stats).map(([k, f]) => [k, mean(rows, f)])),
    bootstrap95: intervals(kept, stats),
    examples: [found[0], found.find((r) => r.earlier), rows.find((r) => !r.found)].filter(Boolean),
  };
};
function report(records, players, source) {
  const runs = records.slice().sort(order),
    roster = players.slice().sort(order);
  const count = runs.length / pair.length;
  assert.ok(Number.isInteger(count) && count > 0);
  const firstSeed = runs[0].seed;
  const fingerprint = protocol();
  const revision = identify(runs.concat(roster));
  const groups = [];
  const difficulty = {};
  for (const [id, diff] of pair) {
    const samples = runs.filter((r) => r.diff === diff && r.profile === id);
    const expected = roster.filter(
      (r) => r.diff === diff && r.id === id && firstSeed <= r.seed && r.seed < firstSeed + count,
    );
    assert.equal(samples.length, count);
    assert.equal(expected.length, count);
    const set = samples.map((r, i) => {
      assert.equal(r.protocol, fingerprint);
      assert.equal(r.id, "escapes");
      assert.equal(r.seed, firstSeed + i);
      return same(r, expected[i]);
    });
    groups.push(set);
    difficulty[diff] = {
      id,
      seeds: count,
      played: total(samples, (r) => r.days.length),
      fell: describe(set, (r) => !r.won),
      robbedOnClear: describe(set, (r) => r.won),
    };
  }
  const all = groups[0].map((_, i) => groups.flatMap((g) => g[i]));
  return {
    source,
    revision,
    protocolSha256: fingerprint,
    sortedJsonlSha256: digest(runs),
    playersJsonlSha256: digest(roster),
    campaigns: runs.length,
    firstSeed,
    lastSeed: firstSeed + count - 1,
    method:
      "Match all original nights with the player study. Search the last 0.8, 2, 4 and 8 seconds before a fall or stolen fire, rounding down to a Double decision tick. Require a complete clear and, for theft on a clear, fewer thefts. Verify each success in ordinary Practice. Also replay a single four-second rewind with the same Double.",
    limits:
      "Retrospective search. Nothing carries over. Rates use all qualifying nights. Pointwise intervals resample seeds 2,000 times with every eligible outcome on that seed. The single four-second attempt belongs to the larger set.",
    difficulty,
    fell: describe(all, (r) => !r.won),
    robbedOnClear: describe(all, (r) => r.won),
  };
}
if (require.main === module) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { source: { type: "string" }, out: { type: "string" } },
  });
  assert.equal(positionals.length, 2, "Expected escapes.jsonl and players.jsonl");
  const get = (p) => fs.readFileSync(p, "utf8").trim().split("\n").map(JSON.parse);
  const r = report(...positionals.map(get), values.source);
  if (values.out) fs.writeFileSync(values.out, JSON.stringify(r, null, 2) + "\n");
  for (const k of ["fell", "robbedOnClear"]) {
    const { nights, demonstrated, fourSeconds, rates } = r[k];
    console.log(k, nights, demonstrated, fourSeconds, rates);
  }
}
module.exports = { same, describe, report };
