"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../road/lessons.js");
const P = require("../tools/road/player.js");
const W = require("../road/witness.js");

test("The two marked perches really trade the knight's safety for the fourth fire", () => {
  const idle = [];
  for (const i of [0, 1]) {
    const { posts, game: s, start } = L.board();
    assert.equal(s.seed, 31);
    assert.equal(s.hand[0].type, "spire");
    const p = posts[i];
    assert.deepEqual([p.lanes, p.thief, p.range], [2 - i, !!i, 299]);
    const save = start(i);
    const a = W.revisit(save, false),
      b = a.game;
    assert.equal(s.tick, 0);
    assert.equal(b.towers[0].x, p.x);
    assert.deepEqual(s.collection, b.collection);
    assert.deepEqual(s.lights, b.lights);
    assert.equal(s.map.name, b.map.name);
    while (s.phase === "wave" && s.tick < 2000) s.step({});
    idle.push(L.result(s));
    // A different response can keep all four fires from either position.
    // The simulated knight must face the given tower and no extra walls.
    const pilot = P.create("touch");
    let cmd;
    while (b.phase === "wave" && b.tick < 2000) {
      if (b.tick % pilot.interval === 0) cmd = pilot.steer(b);
      a.step(cmd);
      cmd.knell = cmd.dash = false;
    }
    const outcome = L.result(b);
    assert.ok(outcome.safe && outcome.cleared && outcome.lit === 4);
    assert.equal(b.map.barriers.length, 0);
  }
  assert.deepEqual(
    idle.map(({ cleared, lit, safe }) => [cleared, lit, safe]),
    [
      [true, 3, false],
      [false, 4, true],
    ],
  );
});

test("Every combat lesson waits for a human input, scores the actual move and can fail", () => {
  const solve = [null, { x: 1 }, { knell: true }, { y: -1 }, { dash: true }];
  assert.equal(solve.length, L.lessons.length);
  for (let i = 1; i < solve.length; i++) {
    for (const win of [true, false]) {
      let heard = false;
      const it = L.prepare(i, () => {
        heard = true;
      });
      let row;
      do row = it.next();
      while (!row.done);
      assert.equal(heard, false);
      const a = row.value;
      assert.equal(a.game.wave, a.lesson.night);
      assert.equal(a.game.tick, a.lesson.tick);
      assert.equal(a.watching, false);
      // A single tap spends a skill. Movement can be held.
      let input = win ? solve[i] : {};
      for (let j = 0; j < 210 && !a.finished; j++) {
        a.step(input);
        if (input.knell || input.dash) input = {};
      }
      assert.equal(a.finished, true);
      assert.equal(a.won, win, a.lesson.name);
      const tick = a.game.tick;
      a.step({});
      assert.equal(a.game.tick, tick);
    }
  }
});
