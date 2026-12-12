"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const E = require("../engine.js");
const Grounds = require("../road/grounds.js");
const Chapter = require("../road/chapter.js");
const Player = require("../tools/road/player.js");

const mock = (x) => {
  assert.equal(x.length, 169);
  assert.ok(x.every(Number.isFinite));
  const j = x[11];
  const v = Array(24).fill(0);
  v[0] = 0.15;
  v[4] = 0.1;
  v[8] = j;
  v[9] = j / 2;
  v[20] = j;
  v[21] = j / 2;
  return v;
};
function menu(xs = [0, 0.3, 0.1]) {
  return xs.map((z, i) => {
    const x = Array(109).fill(0);
    x[0] = 0.8;
    x[11] = z;
    return { x, score: 2.5 - i * 0.01 };
  });
}
test("The three plans share a contrast, never the order of the blueprints", () => {
  const options = menu();
  const inputs = [];
  const out = Grounds.choose(options, (x) => {
    inputs.push(x);
    return mock(x);
  });
  assert.equal(out.index, 1);
  assert.equal(inputs.length, 3);
  for (let i = 109; i < 169; i++) assert.ok(Math.abs(inputs.reduce((n, x) => n + x[i], 0)) < 1e-8);
  assert.ok(Math.abs(inputs[1][109] - 2 * (0.3 - 0.4 / 3)) < 1e-8);
  assert.deepEqual(Grounds.comparison(options.slice().reverse(), mock).reverse(), out.estimates);
  assert.equal(Grounds.choose(menu([0, 0, 0]), mock).index, 0);
  options[1].score -= 1;
  assert.equal(Grounds.choose(options, mock).index, 2);
  assert.equal(Grounds.choose(options.slice(0, 2), mock).index, 0);
});
test("A layout with an answer outranks the same layout where every defense loses the fire", () => {
  const safe = Grounds.comparison(menu(), mock)[1],
    hopeless = safe.slice();
  hopeless[12] = 1;
  for (const hard of [true, false]) {
    assert.ok(Grounds.utility(safe, 6, hard) > Grounds.utility(hopeless, 6, hard));
  }
});
test("Give two equally good roads different approaches and a reason to take either one", () => {
  const plan = (i) => ({ forecast: { first: i, watch: { id: i, edge: i } }, raid: { form: i } });
  const a = plan(1),
    b = plan(2),
    c = plan(1);
  const left = [{ plan: a, score: 0.2 }],
    right = [
      { plan: c, score: 0.2 },
      { plan: b, score: 0.199 },
    ];
  assert.deepEqual(Grounds.comparePairs(left, right), [a, b]);
  right[1].score = 0.16;
  assert.deepEqual(Grounds.comparePairs(left, right), [a, c]);
  const rows = [0, 0, 1, 1].map((i) => ({ tonight: i, theft: i, cost: i }));
  assert.equal(Grounds.tension(rows), 0);
  rows[2].cost = -1;
  assert.ok(Grounds.tension(rows) > 0);
});
test("All three battlefields are measured before choosing a draft, and paired advice locks the actual offers", () => {
  const saved = { ready: Grounds.ready, choose: Grounds.choose };
  const offered = [];
  try {
    Grounds.ready = true;
    Grounds.choose = (menu) => {
      offered.push(menu);
      return { index: 1, scores: [-0.1, 0.25, 0.1] };
    };
    const s = E.create({ campaign: true, seed: 3718006, difficulty: "vigil" });
    assert.equal(offered.length, 1);
    const pilot = Player.create("reader");
    pilot.build(s);
    let move;
    while (s.phase === "wave" && s.tick < 10000) {
      if (s.tick % pilot.interval === 0) move = pilot.steer(s);
      s.step(move);
      move.dash = move.knell = false;
    }
    assert.equal(s.phase, "road");
    assert.equal(offered.length, 3);
    for (const row of offered) {
      assert.equal(row.length, 3);
      const y = Grounds.comparison(row, mock);
      assert.equal(y.length, 3);
    }
    const menu = s.road.offers;
    for (const [i, o] of menu.entries()) {
      assert.deepEqual(Grounds.features(s, o), offered[i + 1][1].x);
      assert.strictEqual(o.early.map, o.map);
      assert.deepEqual(o.early.forecast.watch, o.forecast.watch);
    }
    const check = s.checkpoint();
    Chapter.build(s, { grounds: false });
    assert.equal(offered.length, 3);
    assert.equal(s.checkpoint(), check);
  } finally {
    Object.assign(Grounds, saved);
  }
});
