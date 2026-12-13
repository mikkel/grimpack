"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const S = require("../road/steps.js");
const P = require("../tools/road/player.js");
const W = require("../road/witness.js");
const Nets = require("../road/nets.js");
const weights = require("../road/trained.js");

test("one suggestion per decision, none during a dash, in a menu or in the old cathedral", () => {
  let calls = 0;
  const pilot = {
    interval: 12,
    steer(s) {
      calls++;
      return { x: 1, y: 0, dash: true, knell: false, aim: { x: 30, y: 70 } };
    },
  };
  const guide = S.create(pilot);
  const s = { phase: "wave", player: { dashT: 0, dashCd: 0 }, road: {}, wave: 4, tick: 384 };
  assert.equal(guide.read(s, false), null);
  assert.equal(calls, 0);
  const choice = guide.read(s, true);
  assert.deepEqual(choice, { x: 1, y: 0, dash: true, knell: false });
  s.tick += 11;
  assert.equal(guide.read(s, true), choice);
  assert.equal(calls, 1);
  s.tick++;
  assert.notEqual(guide.read(s, true), choice);
  s.player.dashCd = 2;
  assert.equal(guide.read(s, true), null);
  s.player.dashT = 0.1;
  assert.equal(guide.read(s, true), null);
  s.player.dashT = 0;
  s.player.dashCd = 0;
  assert.equal(guide.read({ ...s, phase: "build" }, true), null);
  assert.equal(guide.read({ ...s, road: null }, true), null);
  assert.equal(calls, 2);
  assert.ok(guide.read(s, true));
  assert.equal(calls, 3);
  s.tick = 38;
  assert.ok(guide.read(s, true));
  assert.equal(calls, 4);
});
test("the movement cue is the Double’s actual decision and never alters the fight", () => {
  const a = W.create({ seed: 100, mode: "vigil" }),
    b = W.create({ seed: 100, mode: "vigil" });
  const s = a.game,
    guide = S.create(),
    control = P.create("double");
  let calls = 0,
    observing = false,
    steps = 0,
    dashes = 0,
    tolls = 0;
  Nets.observe((m) => {
    if (observing && m === weights.footwork) calls++;
  });
  try {
    while (s.phase === "wave") {
      observing = true;
      const order = guide.read(s, true);
      observing = false;
      if (order && s.tick % control.interval === 0) {
        const { x, y, dash, knell } = control.steer(s);
        assert.deepEqual(order, { x, y, dash: !!dash, knell: !!knell });
        steps++;
        if (dash) dashes++;
        if (knell) tolls++;
      }
      a.step();
      b.step();
      assert.equal(s.tick, b.game.tick);
      assert.equal(s.player.hp, b.game.player.hp);
    }
  } finally {
    Nets.observe(null);
  }
  assert.ok(steps > 20 && calls > 0 && tolls >= 1 && dashes >= 1);
  assert.equal(s.phase, "road");
  assert.equal(s.checkpoint(), b.game.checkpoint());
});
