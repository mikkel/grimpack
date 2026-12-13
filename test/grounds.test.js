"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const E = require("../engine.js");
const Grounds = require("../road/grounds.js");
const Chapter = require("../road/chapter.js");
const Player = require("../tools/road/player.js");

const mock = (x) => {
  assert.equal(x.length, 16);
  assert.ok(x.every(Number.isFinite));
  const v = Array(19).fill(0);
  v[8] = x[0] + x[10];
  v[13] = 0.2 + v[8] / 2;
  return v;
};
function menu(xs = [0, 0.3, 0.1]) {
  return xs.map((z, i) => {
    const x = Array(109).fill(0);
    x[0] = 0.8;
    x[97] = z / 20;
    const prospect = Array(159).fill(0);
    return { x, prospect, score: 2.5 - i * 0.01 };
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
  for (let i = 0; i < 16; i++) assert.ok(Math.abs(inputs.reduce((n, x) => n + x[i], 0)) < 1e-8);
  assert.ok(Math.abs(inputs[1][0] - (0.3 - 0.4 / 3)) < 1e-8);
  const reverse = Grounds.comparison(options.slice().reverse(), mock).reverse();
  assert.ok(Math.abs(reverse[1][13] - out.estimates[1][13]) < 1e-8);
  assert.ok(Math.abs(out.estimates[1][13] - (0.3 - 0.4 / 3) * 0.25) < 1e-8);
  assert.equal(Grounds.choose(menu([0, 0, 0]), mock).index, 0);
  options[1].score -= 1;
  assert.equal(Grounds.choose(options, mock).index, 2);
  assert.equal(Grounds.choose(options.slice(0, 2), mock).index, 0);
});
test("A difference among rehearsed posts can change a close choice of terrain", () => {
  const options = menu([0, 0, 0]);
  options[2].prospect[53 + 4] = 0.09;
  const out = Grounds.choose(options, mock);
  assert.equal(out.index, 2);
  options[2].prospect[4] = 0.09;
  options[2].prospect[53 + 4] = 0;
  assert.deepEqual(Grounds.choose(options, mock), out);
  options[2].prospect.fill(0.09);
  assert.equal(Grounds.choose(options, mock).index, 0);
  options[0].prospect.pop();
  assert.throws(() => Grounds.choose(options, mock), /rehearsal/);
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
      for (const o of row) {
        assert.equal(o.prospect.length, 159);
        assert.ok(o.prospect.every(Number.isFinite));
      }
      const y = Grounds.comparison(row, mock);
      assert.equal(y.length, 3);
    }
    const menu = s.road.offers;
    for (const [i, o] of menu.entries()) {
      assert.deepEqual(Grounds.features(s, o), offered[i + 1][1].x);
      assert.deepEqual(Grounds.offer(s, o).prospect, offered[i + 1][1].prospect);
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

test("A wager on moving can only tip a close contest after the first deal", () => {
  const m = menu(),
    v = m.map(() => Array(19).fill(0));
  v[1][10] = 0.15;
  const cost = (x) => Array.from({ length: 19 }, (_, i) => (i === 10 ? x[0] : 0));
  assert.equal(Grounds.choose(m, cost).index, 1);
  assert.equal(Grounds.rank(m, v, false).index, 0);
  assert.equal(Grounds.rank(m, v, true).index, 1);
  v[1][7] = 0.21;
  assert.equal(Grounds.rank(m, v, true).index, 0);
  v[1][14] = 0.22;
  assert.equal(Grounds.rank(m, v, true).index, 1);
  for (const q of m) q.x[0] = 0.1;
  assert.equal(Grounds.choose(m, cost).index, 0);
  assert.equal(Grounds.rank(m, v, true).index, 0);
  for (const q of m) q.x[0] = 0.2;
  m[1].score = m[0].score - 0.5;
  v[1][10] = 1;
  assert.equal(Grounds.rank(m, v, true).index, 0);
});

test("The cost of staying counts unchanged proposals, even with no repeated fights", () => {
  const { report } = require("../tools/road/redeployment-report.js");
  const { record } = require("../tools/road/redeployment.js");
  const job = { seed: 14, diff: "vigil", id: "redeployment", nights: [2, 6] };
  const q = {
    night: 2,
    site: "2.0",
    called: false,
    reference: 0,
    moving: 1,
    ids: [4, 3, 7],
    scores: [0.2, 0.1, 0.08],
  };
  const rows = [];
  for (const [i, proposal] of q.ids.entries())
    for (let j = 0; j < 4; j++) {
      const x = Array(109).fill(0);
      x[0] = 0.2;
      const loss = i === 1 && j === 1 ? 44 : 0;
      rows.push(
        ...x,
        loss / 88,
        0,
        0,
        0,
        0,
        0,
        job.seed,
        2,
        i,
        j,
        proposal,
        q.scores[i],
        0,
        0.1,
        loss,
        25,
        90,
        3,
        2,
      );
    }
  const outcomes = record(job, q, q, rows);
  const r = report([
    {
      ...job,
      contests: [
        { ...q, outcomes },
        { ...q, night: 6, site: "6.0", moving: 0, outcomes: null },
      ],
    },
    { ...job, seed: 15, contests: [] },
  ]);
  assert.equal(r.boards, 2);
  assert.equal(r.reached, 1);
  assert.equal(r.fights, 12);
  assert.equal(r.movingMinusReference.switched, 1);
  assert.equal(r.movingMinusReference.mean.costOfStaying, 0.105);
  assert.deepEqual(r.movingMinusReference.bootstrap95.costOfStaying, [0.105, 0.105]);
  rows[115]++;
  assert.throws(() => record(job, q, q, rows));
  assert.throws(() => report([{ ...job, contests: [{ ...q, outcomes: null }] }]));
});
