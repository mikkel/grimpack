"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { gap, move, degrees, observe, fallback, protocol } = require("../tools/road/paired-moves.js");
const { summary, accuracy, match } = require("../tools/road/moves-report.js");
const { bundle, selection } = require("../tools/road/routing-trials.js");

test("paired aim uses world distance, the smallest angle and the engine's unobstructed fallback", () => {
  const from = { x: 0, y: 0 },
    target = { x: 3, y: 4, vx: 120, vy: -30 };
  const s = { map: { blocked: () => true } };
  assert.equal(gap(from, target), 5);
  assert.equal(degrees({ x: -10, y: 0 }, { x: 0, y: 1 }), 90);
  assert.ok(degrees({ x: -10, y: -0.1 }, { x: -10, y: 0.1 }) < 1.15);
  assert.deepEqual(fallback(from, target, s, {}, 1), { x: 3, y: 4 });
  assert.deepEqual(fallback(from, target, s, { high: true }, 1), {
    x: 3 + 120 * (0.32 * 0.72),
    y: 4 - 30 * (0.32 * 0.72),
  });
  s.map.blocked = () => false;
  assert.deepEqual(fallback(from, target, s, {}, 0.1), { x: 3 + 120 * (0.1 * 0.72), y: 4 - 30 * (0.1 * 0.72) });
  assert.deepEqual(move({ x: -1, dash: true }), [-1, 0, 1, 0]);
});
test("retain a decision denominator, including exact ties, and resample whole campaigns", () => {
  const s = { tick: 6 },
    origin = { x: 0, y: 0 },
    b = { x: 0, y: 8 };
  const seen = {};
  observe(seen, "one", s, b, b, b, origin, origin);
  observe(seen, "one", s, b, b, b, b, origin);
  observe(seen, "one", s, b, b, origin, b, origin);
  observe(seen, "two", s, b, b, b, origin, origin);
  assert.deepEqual(seen.one.example, { tick: 6, from: [0, 0], live: [0, 8], fixed: [0, 0] });
  const groups = [[seen.one, seen.two], [], [seen.one, seen.two]];
  const m = summary(groups);
  assert.equal(m.changed, 6);
  assert.equal(m.n, 8);
  assert.equal(m.rate, 0.75);
  assert.deepEqual(m.bootstrap95, [0.75, 0.75]);
  assert.equal(m.nightsChanged, 4);
  assert.equal(m.campaignsChanged, 2);
  const a = accuracy(groups, []);
  assert.equal(a.meanError, 2);
  assert.deepEqual(a.comparisons.fixed, {
    meanError: 4,
    meanReduction: 2,
    bootstrap95: [2, 2],
    closer: 4,
    further: 2,
  });
  assert.equal(accuracy([[], []], []).meanError, null);
  assert.equal(summary([[], []]).rate, null);
});
test("reject a comparison that changed the underlying play, code, model or call counts", () => {
  const setup = {
    seed: 2,
    won: false,
    profile: "double",
    route: "counsel",
    diff: "torment",
    bundle,
    revision: { simulationSha256: "game", modelsSha256: bundle },
  };
  const reads = Object.fromEntries(selection.map((k) => [k, 0]));
  const day = { night: 1, site: "1.0" };
  const fight = {
    done: 0,
    loss: 100,
    stolen: 0,
    hpOut: 0,
    min: 0,
    sec: 28,
    shots: 7,
    landed: 5,
    reassigned: 0,
    turned: 0,
  };
  const old = [{ ...setup, id: "routing", nights: [{ ...day, cases: [{ ...fight, reads }] }] }];
  const fresh = [
    {
      ...setup,
      id: "paired-moves",
      protocol,
      nights: [{ ...day, outcome: Object.values(fight), reads: { ...reads } }],
    },
  ];
  assert.deepEqual(match(fresh, old), setup.revision);
  for (const alter of [
    (r) => (r.protocol = "mixed"),
    (r) => r.seed++,
    (r) => (r.bundle = "other"),
    (r) => (r.revision.simulationSha256 = "stale"),
    (r) => r.nights[0].outcome[7]++,
    (r) => r.nights[0].reads.stride++,
    (r) => (r.nights[0].cord = { n: 1, changed: 1 }),
    (r) => (r.nights[0].step = { n: 1, changed: 1 }),
    (r) => (r.nights[0].error30 = { n: 1, changed: 1 }),
  ]) {
    const fail = structuredClone(fresh);
    alter(fail[0]);
    assert.throws(() => match(fail, old));
  }
});
