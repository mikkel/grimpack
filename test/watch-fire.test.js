"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { contrast, describe, checkDay } = require("../tools/road/watch-report.js");
function pair(a, b, c, d) {
  const outcome = (z) => ({
    cleared: z >= 0,
    hurt: z < 0 ? 90 : 42,
    loss: z === 0 ? 1 : 0,
    ticks: 780,
    hp: z < 0 ? null : 62,
    earned: z < 0 ? null : 16,
  });
  const skull = { x: 480, y: 160, held: true, watch: outcome(a), ignore: outcome(c) };
  const flame = { x: 120, y: 200, held: false, watch: outcome(b), ignore: outcome(d) };
  const marks = { type: "spire", level: 3, index: 1, choice: "skull", skull, flame };
  return { marks, clean: contrast(marks), clear: contrast(marks, (r) => r.cleared) };
}
test("count covering a missed warning separately from needing both defenses", () => {
  const either = pair(1, 1, 0, 1);
  const both = pair(0, 1, 0, 0);
  const reverse = pair(0, 1, 1, 0);
  assert.equal(either.clean.substitute, 1);
  assert.equal(either.clean.eitherEnough, 1);
  assert.equal(either.clear.changed, 0);
  assert.equal(both.clean.substitute, -1);
  assert.equal(both.clean.bothNeeded, 1);
  assert.equal(reverse.clean.strictReversal, 1);
  const group = [either, both, reverse];
  const r = describe([group, [], group]);
  assert.equal(r.clean.counts.changed, 6);
  assert.equal(r.clear.counts.changed, 0);
  assert.equal(r.clean.counts.eitherEnough, 2);
  assert.equal(r.clean.counts.strictReversal, 2);
  assert.equal(r.clean.effects.substitute, -0.66667);
  assert.deepEqual(r.clean.bootstrap95.substitute, [-0.66667, -0.66667]);
});
test("compare the same knight and the same two perches as the earlier experiment", () => {
  const day = { ...pair(-1, 1, 1, 0), night: 5, site: "Bridge", ticks: 1234, hp: 81 };
  const old = { ...structuredClone(day), cases: [{ ticks: day.ticks, hp: day.hp }] };
  checkDay(day, old);
  for (const change of [
    (d) => d.marks.flame.x++,
    (d) => (d.marks.skull.held = false),
    (d) => d.marks.index++,
    (d) => (d.site = "Other"),
    (d) => d.hp--,
    (d) => (d.marks.skull.watch.cleared = true),
  ]) {
    const invalid = structuredClone(day);
    change(invalid);
    assert.throws(() => checkDay(invalid, old));
  }
});
