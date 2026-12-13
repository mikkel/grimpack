"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { instrument, sides, selection, order } = require("../tools/road/routing-trials.js");
const { contrast, changed } = require("../tools/road/routing-report.js");
const Nets = require("../road/nets.js");
const models = require("../road/trained.js");
const reports = require("../docs/run-reports/v24-models.json");

test("each intervention changes only the selected combatants, then restores their live code", () => {
  const compare = instrument();
  for (const key of [...selection, "pitch"]) {
    const model = models[key];
    if (!model && !process.env.VERIFY_RELEASE) continue;
    const { input } = reports[key].probe;
    const f = compare.routed(model);
    const exact = Nets.routed(model, true).inspect(input, true);
    const bit = sides.knight.includes(key) ? 1 : sides.pack.includes(key) ? 2 : 0;
    assert.deepEqual(Array.from(f(input)), exact.output);
    for (let i = 0; i < order.length; i++) {
      compare.start(i);
      const got = Array.from(f(input));
      const tally = compare.stop();
      if (i & bit) {
        got.forEach((n, j) => assert.ok(Math.abs(n - exact.uniform[j]) < 1e-10));
        assert.notDeepEqual(got, exact.output);
      } else assert.deepEqual(got, exact.output);
      assert.equal(
        Object.values(tally).reduce((s, n) => s + n, 0),
        bit ? 1 : 0,
      );
      if (bit) assert.equal(tally[key], 1);
      assert.deepEqual(Array.from(f(input)), exact.output);
    }
  }
});

test("factorial effects keep opposite swings and both replies together within each campaign", () => {
  const row = (scores) => ({
    cases: scores.map((loss) => ({
      loss,
      done: +(loss < 10),
      stolen: 0,
      hits: 1,
      near: 0,
      sec: 4,
      leads: 1,
      turned: 1,
      reassigned: 1,
      binds: 0,
    })),
  });
  const groups = [[row([4, 9, 0, 2]), row([10, 9, 6, 10])], [row([4, 6, 2, 5])]];
  const knight = contrast(groups, [0.5, -0.5, 0.5, -0.5]);
  assert.equal(knight.difference.loss, -2.5);
  assert.deepEqual(knight.bootstrap95.loss, [-2.5, -2.5]);
  assert.equal(contrast(groups, [1, -1, -1, 1]).difference.loss, 1);
  assert.equal(changed(groups.flat(), 1).fixedSurvivesAlone, 1);
  assert.equal(changed(groups.flat(), 3).differentWounds, 2);
});
