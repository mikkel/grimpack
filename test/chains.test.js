"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../engine.js");
const M = require("../procession.js");
const T = require("../tools/tactician.js");
const Chains = require("../road/chains.js");

function prepare(seed = 3316116, difficulty = "vigil") {
  const s = Engine.create({ campaign: true, seed, difficulty });
  T.create({ noWalls: true }).build(s, (act, ...args) => {
    if (act !== "begin") assert.ok(s[act](...args), act);
  });
  assert.equal(s.phase, "build");
  return s;
}

test("The chains read the public doors and gold line, including in Vigil, without a peek at the next foe", () => {
  for (const difficulty of ["vigil", "torment"]) {
    const s = prepare(3316116, difficulty);
    const before = s.checkpoint();
    const usual = T.chooseWall(s);
    Object.defineProperty(s.forecast, "tickets", {
      get() {
        throw Error("private spawn list");
      },
    });
    const board = Chains.world(s);
    const lines = Chains.options(board, usual);
    assert.deepEqual(lines[0].wall, { c: usual.c, r: usual.r });
    assert.equal(new Set(lines.map((a) => a.wall.r * 24 + a.wall.c)).size, lines.length);
    assert.ok(lines.length > 1 && lines.length <= 5);
    for (const line of lines) {
      const input = Chains.features(board, line);
      assert.equal(input.length, 69);
      assert.equal(input[0], Number(difficulty === "torment"));
      assert.ok(input.every(Number.isFinite));
      assert.equal(!!input[33], M.intercept(line, s.forecast.watch));
      assert.equal(input[63] > 0, !!input[33]);
      assert.equal(s.barrierError(line.wall.c, line.wall.r), "");
    }
    assert.equal(s.checkpoint(), before);
  }
});

test("The diverted lanes under an unbuilt barricade match the lanes after raising it", () => {
  const s = prepare();
  let divert = 0;
  const paths = (routes) => routes.map((p) => p.map(({ x, y }) => [x, y]));
  const original = JSON.stringify(paths(s.map.approaches()));
  const board = Chains.world(s);
  for (const {
    wall: { c, r },
  } of Chains.options(board, T.chooseWall(s))) {
    const expected = paths(s.map.approaches({ c, r }));
    if (JSON.stringify(expected) !== original) divert++;
    assert.ok(s.raise(c, r));
    assert.deepEqual(paths(s.map.approaches()), expected);
    assert.ok(s.reclaim(c, r));
    assert.equal(JSON.stringify(paths(s.map.approaches())), original);
  }
  assert.ok(divert > 0);
});

test("The approach reading agrees with the farthest point a gold stud can mark", () => {
  for (const [i, difficulty] of ["vigil", "torment"].entries()) {
    const s = prepare(68379 + i, difficulty),
      watch = s.forecast.watch;
    let crossed = 0,
      missed = 0;
    // A carried post can stand too far away to reach the gold lane.
    // Sample the actual legal perches as well as its original location.
    for (const seat of [null, ...s.map.seats]) {
      if (seat && !s.place(s.towers[0], seat.x, seat.y)) continue;
      for (let r = 0; r < 16; r++) {
        for (let c = 0; c < 24; c++) {
          if (s.barrierError(c, r)) continue;
          const link = M.link(s.map, s.towers, { c, r });
          if (!link) continue;
          const [lead, angle, length] = Chains.passage(link, watch);
          assert.ok(lead >= 0 && lead <= 1 && angle >= 0 && angle <= 1.00001 && length >= 0);
          assert.equal(lead > 0, M.intercept(link, watch));
          if (lead) crossed++;
          else missed++;
        }
      }
    }
    // Check a perpendicular wire through a point on the open part of
    // the flight even when all rolled perches face another quadrant.
    const at = watch.path[4],
      p = watch.path[3],
      dx = at.x - p.x,
      dy = at.y - p.y,
      len = Math.hypot(dx, dy);
    const wire = {
      x: at.x - (60 * dy) / len,
      y: at.y + (60 * dx) / len,
      dx: dy / len,
      dy: -dx / len,
      length: 120,
    };
    assert.ok(M.intercept(wire, watch));
    assert.ok(Chains.passage(wire, watch)[0] > 0);
    assert.ok(crossed + missed > 0 && missed > 0);
  }
});

const infer = (x) => [x[15], 0, 0.82, 0.52, 0.31, 1, x[39], x[39], 0, 0.55];
test("A full survey reads a legal stake once, changes no routes, and spends only on confirmation", () => {
  const s = prepare(3316110, "torment");
  const before = s.checkpoint();
  let reads = 0;
  const board = Chains.scan(s, (x) => {
    reads++;
    return infer(x);
  });
  assert.equal(reads, board.rows.length);
  assert.ok(reads > 4);
  assert.equal(s.checkpoint(), before);
  assert.ok(!board.at({ x: 960, y: 100 }));
  for (const row of board.rows) assert.equal(board.at(row), row);
  const t = board.best[0];
  assert.equal(t.catches, Math.max(...board.rows.map((v) => v.catches)));
  assert.equal(t.stock, 0.52);
  assert.ok(board.select(t));
  assert.equal(board.current, t);
  assert.equal(board.select({ ...t }), false);
  if (board.best[1]) {
    assert.ok(board.best[1].intercept);
    assert.equal(board.best[1].guard, Math.max(...board.rows.filter((r) => r.intercept).map((v) => v.guard)));
  }
  if (board.best[2]) assert.ok(board.best[2].turns.length && board.best[2].extra > 0);
  board.reset();
  assert.equal(board.current, board.first);
  assert.equal(s.checkpoint(), before);
  const cost = s.freeBarriers,
    money = s.ashes;
  assert.ok(board.apply());
  assert.equal(s.freeBarriers, cost - 1);
  assert.equal(s.ashes, money);
  assert.equal(s.map.barriers.length, 1);
  assert.equal(board.apply(), false);
  assert.equal(reads, board.rows.length);
});
test("The Double gets the same choices as the simulation and can only pay for its own walls", () => {
  const s = prepare(3316120),
    usual = T.chooseWall(s),
    w = Chains.world(s);
  const before = s.checkpoint();
  let reads = 0;
  const pick = Chains.advise(s, usual, (x) => {
    reads++;
    return infer(x);
  });
  const list = Chains.options(w, usual);
  assert.equal(reads, list.length);
  assert.ok(list.some((v) => v.wall.c === pick.c && v.wall.r === pick.r));
  if (list.some((o) => M.intercept(o, s.forecast.watch)))
    assert.ok(M.intercept(M.link(s.map, s.towers, pick), s.forecast.watch));
  assert.equal(Chains.advise(s, usual, null), usual);
  assert.equal(s.checkpoint(), before);
  const board = Chains.scan(s, infer);
  assert.ok(s.raise(pick.c, pick.r));
  assert.equal(board.apply(), false);
  assert.equal(s.map.barriers.length, 1);
});

test("A hover, a drag and Scout use the same forecast without running a network on every frame", () => {
  const s = prepare();
  let reads = 0;
  const at = Chains.preview(s, (x) => {
    reads++;
    return infer(x);
  });
  const best = Chains.scan(s, infer).first;
  const { c, r } = best.line.wall;
  for (let j = 0; j < 60; ++j) assert.equal(at(c, r).catches, best.catches);
  assert.equal(reads, 1);
  assert.equal(at(0, 0), null);
  assert.equal(reads, 1);
  assert.ok(s.raise(c, r));
  assert.equal(at(c, r), null);
  assert.ok(s.reclaim(c, r));
  assert.equal(at(c, r), null);
  assert.equal(Chains.preview(s, infer)(c, r).catches, best.catches);
});
