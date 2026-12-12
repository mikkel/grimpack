/* Count different ways to cut across the thief's first flight. Compare
   tile centres so every candidate is available via tap or keyboard. This
   measures the setup at dawn. A broken wall can still spoil an ambush. */
"use strict";
const assert = require("node:assert/strict");
const G = require("../balance.js");
const E = require("../engine.js");
const C = require("../cards.js");
const M = require("../procession.js");
const { names } = require("../cathedral.js");
const { seed, count } = require("../docs/run-reports/v22-balance.json");
const tiles = Array.from({ length: G.COLS * G.ROWS }, (_, i) => {
  const c = i % G.COLS,
    r = Math.floor(i / G.COLS);
  return { c, r, ...M.foot(c, r) };
});

function inspect(seed) {
  const s = E.create({ seed, difficulty: "torment" });
  assert.ok(s.openPack());
  assert.ok(s.takeCard(0));
  const t = s.hand[0],
    watch = s.forecast.watch;
  const out = { map: s.map.name, seed, sites: 0, ring: 0, perch: 0, pairs: 0 };
  for (const o of tiles) {
    if (s.towerError(t, o.x, o.y)) continue;
    // A tower more than one chain plus a thief's width from the entire
    // route cannot make a crossing, even with clear sight.
    if (!watch.path.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < G.TERRAIN.chainRange + G.TILE * 2)) continue;
    assert.ok(s.place(t, o.x, o.y));
    let pairs = 0;
    for (const stake of tiles) {
      if (Math.hypot(stake.x - o.x, stake.y - o.y) > G.TERRAIN.chainRange) continue;
      if (s.barrierError(stake.c, stake.r)) continue;
      if (M.intercept(M.link(s.map, [t], stake), watch)) pairs++;
    }
    if (!pairs) continue;
    out.sites++;
    out.pairs += pairs;
    if (C.inside(s, t)) out.ring++;
    if (C.high(s, t)) out.perch++;
  }
  return out;
}
if (require.main === module) {
  const results = Array.from({ length: count }, (_, i) => inspect(seed + i));
  const median = (a) => {
    a.sort((x, y) => x - y);
    return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
  };
  console.table(
    names.map((name) => {
      const rows = results.filter((r) => r.map === name);
      return {
        name,
        maps: rows.length,
        withRing: rows.filter((r) => r.ring).length,
        withPerch: rows.filter((r) => r.perch).length,
        minSites: Math.min(...rows.map((r) => r.sites)),
        medianSites: median(rows.map((r) => r.sites)),
        medianPairs: median(rows.map((r) => r.pairs)),
      };
    }),
  );
  assert.ok(
    results.every((r) => r.pairs > 0),
    "No legal first chain on a test map",
  );
}
module.exports = { inspect };
