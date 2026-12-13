/* Check the examples a player can open against the independent study.
   Begin from the public URL alone, through the spectator's own controller.
   Recheck all four rows, including the two predictions made before play. */
"use strict";
const assert = require("node:assert/strict");
const W = require("../../road/witness.js");
const path = require("node:path");
function verify(row) {
  const u = new URL(row.href, "https://example.org/");
  const params = u.searchParams;
  assert.equal(u.pathname, "/road/");
  assert.equal(params.get("compare"), "roads");
  assert.equal(params.get("tick"), "0");
  const options = { ...Object.fromEntries(params), seed: +params.get("seed") };
  assert.equal(options.seed, row.seed);
  assert.equal(options.mode, row.mode);
  assert.equal(+options.night, row.night);
  const w = W.create(options);
  while (w.game.wave < row.night) {
    if (w.ended()) throw Error("Viewer never reached " + row.href);
    if (!w.next()) w.step();
  }
  assert.equal(w.game.tick, 0);
  assert.equal(w.view.tonight, row.tonight);
  assert.equal(w.view.auto, row.climb);
  assert.equal(w.view.pick, row.climb);
  assert.equal(row.rows.length, 4);
  for (const [index, want] of row.rows.entries()) {
    const sim = W.trial(w.dawn, w.options, "way", index);
    let t;
    do t = sim.next();
    while (!t.done);
    const v = t.value;
    assert.equal(v.picked, index);
    assert.deepEqual(
      { site: v.site, early: !!v.called, damage: v.first.hurt, fires: v.first.loss, cleared: v.cleared },
      want,
      row.href + " row " + index,
    );
  }
}
function replay(report) {
  const links = new Set();
  for (const row of Object.values(report.guidance.examples)) {
    if (!row || links.has(row.href)) continue;
    verify(row);
    links.add(row.href);
    console.log("Replayed", row.href);
  }
  return links.size;
}
if (require.main === module)
  replay(require(process.argv[2] ? path.resolve(process.argv[2]) : "../../docs/run-reports/v24-forks.json"));
module.exports = { verify, replay };
