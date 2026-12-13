"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Race = require("../road/race.js");
const W = require("../road/witness.js");
const round = (stolen, hurt, sec, clear = true) => Race.round("1.0", false, clear, stolen, hurt, sec);
const good = round(0, 0, 20),
  fast = round(0, 0, 19.82),
  dead = round(1, 5, 2, false);
const ten = (r) => Array(10).fill(r);
test("compare clears by fires first, then actual wounds, then the fight clock in tenths", () => {
  assert.deepEqual(Race.night(round(1, 0, 10), round(0, 124, 30)), { winner: -1, by: "stolen", margin: 1 });
  assert.deepEqual(Race.night(round(0, 0, 30), round(0, 1, 14)), { winner: 1, by: "hurt", margin: 1 });
  assert.deepEqual(Race.night(good, fast), { winner: -1, by: "time", margin: 2 });
  assert.deepEqual(Race.night(good, round(0, 0, 20.04)), { winner: 0, by: "tie" });
  assert.deepEqual(Race.night(round(1, 88, 45), dead), { winner: 1, by: "survival" });
  assert.equal(Race.night(dead, dead).winner, 0);
});
test("never score an unseen night or a night after the opponent dies", () => {
  const a = ten(good),
    b = ten(fast);
  const pending = Race.tally(a, b.slice(0, 3));
  assert.equal(pending.verdict, "open");
  assert.ok(pending.waiting);
  assert.equal(pending.blue, 3);
  const premature = Race.tally(a.slice(0, 3), b);
  assert.equal(premature.rows.length, 3);
  assert.equal(premature.waiting, false);
  assert.equal(Race.tally(b, a).verdict, "won");
  assert.equal(Race.tally(a, b).verdict, "behind");
  assert.equal(Race.tally(b, b).verdict, "tie");
  b[6] = dead;
  b.length = 7;
  assert.equal(Race.tally(a.slice(0, 8), b).verdict, "open");
  const r = Race.tally(a, b);
  assert.equal(r.verdict, "won");
  assert.equal(r.gold, 1);
  assert.equal(r.blue, 6);
  assert.equal(r.rows.length, 7);
  assert.equal(Race.tally(b, a).verdict, "lost");
  a[9] = dead;
  assert.equal(Race.tally(a, b).verdict, "lost");
});
test("reloading a dawn keeps pre-heal wounds, lost fires and early bells", () => {
  const s = {
    phase: "build",
    road: { track: [{ id: "1.0" }, { id: "2.0", called: "2.1" }, { id: "3.0" }] },
    stats: {
      nights: [
        { site: "1.0", hpLost: 3, sec: 16.37 },
        { site: "2.0", hpLost: 9, stolen: true, sec: 20.311 },
      ],
      stolen: 1,
      received: { x: 19, y: 2 },
    },
  };
  assert.deepEqual(Race.history(s), [round(0, 3, 16.37), Race.round("2.0", true, true, 1, 9, 20.311)]);
  s.phase = "over";
  s.waveTime = 10;
  assert.deepEqual(Race.history(s).at(-1), Race.round("3.0", false, false, 0, 9, 10));
});
const seeds = {
  6910010: [
    ["1.0", 0, 1, 0, 0, 165],
    ["2.1", 1, 1, 0, 0, 198],
    ["3.2", 1, 1, 0, 18, 228],
    ["4.0", 0, 1, 0, 0, 254],
    ["5.0", 0, 1, 0, 12, 319],
    ["6.1", 0, 1, 0, 11, 295],
    ["7.2", 0, 1, 0, 48, 299],
    ["8.2", 0, 1, 0, 33, 345],
    ["9.1", 0, 1, 0, 42, 382],
    ["10.0", 0, 1, 0, 45, 513],
  ],
  6910036: [
    ["1.0", 0, 1, 0, 0, 158],
    ["2.0", 0, 1, 0, 0, 207],
    ["3.0", 1, 1, 0, 0, 215],
    ["4.0", 0, 1, 0, 0, 254],
    ["5.0", 0, 1, 0, 102, 304],
    ["6.0", 0, 1, 0, 43, 305],
    ["7.0", 0, 0, 0, 64, 219],
  ],
};
for (const [seed, expected] of Object.entries(seeds)) {
  test("the actual Double reproduces the independent Torment run " + seed, () => {
    let n = 0;
    for (const step of Race.ride(W, +seed, "torment")) {
      if (!step) continue;
      const { row: r, night, done } = step;
      assert.equal(night, n + 1);
      assert.deepEqual([r.site, +r.early, +r.clear, r.stolen, r.hurt, r.time], expected[n++]);
      assert.equal(done, n === expected.length);
      if (!process.env.VERIFY_RELEASE) break;
    }
    assert.equal(n, process.env.VERIFY_RELEASE ? expected.length : 1);
  });
}
