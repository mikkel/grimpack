"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Feet = require("../road/footwork.js");
const { play } = require("../tools/road/study.js");

test("the Double can sidestep a forecast hit while the thief still takes priority", () => {
  const choices = [0, -2, -3].map((value, i) => ({
    input: { x: i === 1 ? 0 : 1, y: i === 1 ? 1 : 0, dash: i === 2, knell: false },
    dest: { x: 400 + (i === 1 ? 0 : 45), y: 300 + (i === 1 ? 45 : 0) },
    value,
    travel: 45,
    danger: i ? 0 : 3,
    blocked: false,
    coverTime: 0,
  }));
  const view = {
    s: {
      diff: {},
      wave: 4,
      player: { x: 400, y: 300, r: 16, hp: 55, maxHp: 100, speed: 225, dashCd: 0, invuln: 0 },
      map: { fog: () => false, open: () => true, circle: { x: 400, y: 300 } },
      cords: [],
    },
    period: 0.2,
    defend: false,
    choices,
    winner: choices[0].input,
    threats: [],
    scene: { near: 1, closest: 80, enemies: [], shots: [{ x: 480, y: 300, vx: -220, vy: 0 }], blasts: [] },
  };
  let calls = 0;
  const read = (x) => {
    calls++;
    assert.equal(x.length, 45);
    assert.ok(x.every(Number.isFinite));
    return x[20] > 0 ? [0.8, 0.9, 0.9, 0.4, 0.1] : [0, 0, 0, 0, 0];
  };
  assert.equal(Feet.select(view, read), choices[1].input);
  assert.equal(calls, 2);
  assert.equal(Feet.select({ ...view, defend: true }, read), view.winner);
  assert.equal(Feet.select(view, null), view.winner);
  assert.equal(Feet.select(view, read, 0), view.winner);
  assert.equal(Feet.select({ ...view, scene: { ...view.scene, shots: [] } }, read), view.winner);
  assert.equal(calls, 2);
});

test("a passive step observer cannot steer into a hidden enemy or disturb the original knight", () => {
  const job = { seed: 100, profile: "double", diff: "vigil", stop: 1 };
  let count = 0;
  const footwork = (view) => {
    const c = view.choices[0];
    const x = Feet.features(view, c);
    assert.ok(x.every(Number.isFinite));
    const s = { ...view.s, enemies: [{ hiddenNow: true, x: c.dest.x, y: c.dest.y }] };
    assert.deepEqual(x, Feet.features({ ...view, s }, c));
    count++;
    return { x: -10, y: 10, knell: true, dash: true }; // Tactician rejects any newly fabricated move.
  };
  const observed = play({ ...job, config: { footwork } });
  const original = play({ ...job, config: { footwork: null } });
  assert.ok(count >= 30);
  assert.deepEqual(observed, original);
});
