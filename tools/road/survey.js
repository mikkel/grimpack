/* Geometric ablation. Compare the learned proposals to a matched random
   prior, both before and after the same eight-way survey. Test the old
   cathedral separately. All evaluations use unseen seeds. */
"use strict";
const { writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const G = require("../../balance.js");
const Floor = require("../../cathedral.js");
const World = require("../../road/pilgrimage.js");
const Survey = require("../../road/survey.js");
const Ground = require("../../road/masonry.js");
const Nets = require("../../road/nets.js");
const Models = require("../../road/trained.js");
const draw = Nets.draw(Models.masonry);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const metrics = [
  "merit",
  "gain",
  "mobile",
  "fixed",
  "core",
  "high",
  "choices",
  "worst",
  "focus",
  "value",
  "duality",
  "pressurePeak",
  "dead",
  "jams",
  "walls",
  "longWalk",
  "longest",
  "detour",
  "bent",
];
const round = (n) => +n.toFixed(5);
function inspect(map) {
  const view = Survey.read(map);
  assert.ok(Floor.connected(map.grid, map.circle));
  if (map.site) {
    for (const p of map.fires) {
      assert.ok(map.open(p.x, p.y, 33));
      assert.ok(map.gates.some((g) => gap(g, p) >= 138 && gap(g, p) <= 470));
    }
    for (const p of map.seats) assert.ok(map.open(p.x, p.y, 19) && !map.fog(p.x, p.y) && !map.entrance(p.x, p.y));
  }
  view.duality = view.upper - view.lower;
  view.bent = view.bends.filter((x) => x > 1.1).length;
  const layout = map.grid.map((row) => row.join("").replace(/[fr]/g, ".")).join("");
  view.layout = createHash("sha256").update(layout).digest("hex").slice(0, 24);
  return view;
}
function report(rows) {
  const sum = (fn) => round(rows.reduce((acc, row) => acc + fn(row), 0) / rows.length);
  return {
    n: rows.length,
    distinctStone: new Set(rows.map((r) => r.layout)).size,
    ...Object.fromEntries(metrics.map((k) => [k, sum((r) => r[k])])),
    allFour: sum((r) => +(r.choices === 4)),
    longWalks: sum((r) => +(r.longWalk > 675)),
    badDetours: sum((r) => +(r.longest > 720)),
  };
}
function collect(start, count) {
  const rows = { cathedral: [], uniform: [], masonry: [], selectedUniform: [], selectedMasonry: [] };
  const communities = World.graph(0).flat();
  for (let seed = start; seed < start + count; seed++) {
    const site = communities[seed % communities.length];
    rows.cathedral.push(inspect(Floor.create(G.rng(seed))));
    for (const learned of [false, true]) {
      const r = G.rng(seed ^ 0x31e16734);
      const group = [];
      for (let i = 0; i < 8; i++) {
        const params = learned ? Ground.controls(draw(r)) : Array.from({ length: Ground.size }, () => r() * 2 - 1);
        const layout = (seed ^ Math.imul(i + 7, 0x61e42391)) >>> 0;
        group.push(inspect(Ground.create(site, params, layout)));
      }
      rows[learned ? "masonry" : "uniform"].push(...group);
      rows[learned ? "selectedMasonry" : "selectedUniform"].push(
        group.reduce((a, b) => (a.merit >= b.merit ? a : b)),
      );
    }
  }
  return {
    start,
    count,
    objective: "Survey merit only, before director or variation bonuses",
    ...Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, report(v)])),
  };
}
if (require.main === module) {
  const stats = collect(+(process.argv[2] || 867300), +(process.argv[3] || 2100));
  const out = JSON.stringify(stats, null, 2) + "\n";
  if (process.argv[4]) writeFileSync(process.argv[4], out);
  console.log(out);
}
module.exports = { collect, report, inspect };
