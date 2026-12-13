"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const { marksSummary, compare, report } = require("../tools/road/posts-report.js");
const { end, twoMarks, protocol } = require("../tools/road/posts.js");
const W = require("../road/witness.js");
const E = require("../engine.js");
const example = () =>
  Array.from({ length: 4 }, (_, index) => ({
    index,
    ticks: 960,
    hp: 48,
    cleared: true,
    loss: 0,
    hurt: 52,
    given: 0,
    draft: 0,
    wall: 0,
    position: index,
  }));
test("the four decisions can have a different cost even with every purchase held fixed", () => {
  const cases = example();
  cases[1].loss = 1;
  cases[1].hurt = 42;
  cases[1].practice = { tried: [] };
  let d = compare({ cases });
  assert.ok(d.matched && d.changed && d.light && d.trade && d.better && !d.life);
  cases[1].hurt++;
  assert.ok(!compare({ cases }).trade);
  cases[2].wall = 1;
  assert.equal(compare({ cases }).matched, false);
  cases[1].cleared = false;
  cases[1].practice.tried.push({
    key: "ward",
    success: true,
    standing: true,
    hp: 7,
    ticks: 960,
    won: false,
    lost: 1,
  });
  assert.ok(compare({ cases }).life);
  cases[1].cleared = true;
  assert.throws(() => compare({ cases }));
});
test("paired skull and flame results retain lethal outcomes and condition ash on two clears", () => {
  const left = { x: 60, y: 120, ticks: 900, hp: 52, hurt: 50, loss: 0, earned: 53, cleared: true };
  const right = { ...left, x: 230, earned: 65, hurt: 28 };
  const pair = (skull, flame) => ({ night: 4, marks: { skull, flame, choice: "flame" } });
  const dead = { ...right, hp: null, earned: null, cleared: false, loss: 0, hurt: 100 };
  const s = marksSummary([[pair(left, dead)], [pair({ ...left, loss: 1 }, right)]]);
  assert.deepEqual([s.pairs, s.bothCleared, s.flameOnly, s.skullOnly, s.fights], [2, 1, 1, 1, 4]);
  assert.equal(s.whenBothCleared.ash, 12);
  assert.equal(s.whenBothCleared.saferFire, 1);
  assert.equal(s.variedLife, 0.5);
  assert.equal(s.variedLight, 1);
  assert.deepEqual(s.bootstrap95.flameMinusSkullClean, [-1, 1]);
  assert.equal(marksSummary([[]]).variedLife, null);
  assert.throws(() => marksSummary([[pair(left, left)]]));
});
test("the measured post trial starts at the Double’s exact build on a reached dawn", () => {
  const movie = W.create({ seed: 100, mode: "vigil" });
  const s = movie.game;
  while (s.phase === "wave") movie.step();
  assert.ok(movie.next());
  const dawn = movie.dawn;
  let checkpoint;
  const { first } = end(W.trial(dawn, movie.options, "posts", 0, true, (build) => (checkpoint = build)));
  const sealed = E.create({ checkpoint });
  assert.equal(sealed.phase, "build");
  assert.deepEqual(
    sealed.towers.map((t) => [t.x, t.y, t.level, t.type]),
    first.opening.towers.map((t) => [t.x, t.y, t.level, t.type]),
  );
  const duel = twoMarks(checkpoint, first);
  if (duel) {
    assert.ok(duel.skull.ticks > 0 && duel.flame.ticks > 0);
    assert.ok(["skull", "flame"].includes(duel.choice));
  }
  assert.equal(s.tick, 0);
  assert.equal(movie.dawn, dawn);
});
test("the report rejects mixed protocols and keeps a failed read in the denominator", () => {
  const cases = example();
  Object.assign(cases[0], { cleared: false, hp: 0, practice: { tried: [] } });
  const row = {
    id: "posts",
    seed: 100,
    diff: "torment",
    protocol: protocol(),
    days: [{ night: 1, cases }],
    won: false,
  };
  const table = report([row], "local");
  assert.equal(table.practice.defeats.eligible, 1);
  assert.equal(table.practice.defeats.rate, 0);
  assert.equal(table.all.rates.readMinusHoldClear, -1);
  assert.equal(table.singleTower.pairs, 0);
  assert.throws(() => report([row, { ...row, seed: 101, protocol: "older" }]));
  assert.throws(() => report([row, row]));
});
