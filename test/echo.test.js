"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");
const P = require("../tools/road/player.js");
const Echo = require("../road/echo.js");

function build(r, pilot) {
  if (r.phase === "road") {
    const dest = pilot.choose(r);
    assert.ok(r.travel(dest.site.id, r.wave === 1));
  }
  pilot.build(r, (cmd, ...args) => {
    if (cmd !== "begin") assert.ok(r[cmd](...args));
  });
  const saved = r.checkpoint();
  assert.ok(r.begin());
  return Echo.remember(saved, r);
}
const state = (s) => [
  s.phase,
  s.tick,
  s.player.x,
  s.player.y,
  s.player.hp,
  s.kills,
  s.ashes,
  s.knell.charge,
  s.stats.stolen,
  s.stats.dashes,
  s.volley.cut,
];
test("Replay the same battle command for command, then give the knight to the player", () => {
  const r = E.create({ campaign: true, difficulty: "torment", seed: 74 });
  const pilot = P.create("reader");
  for (let round = 1; round <= 3; round++) {
    const m = build(r, pilot);
    assert.equal(m.night, round);
    const actual = [{ x: r.player.x, y: r.player.y }],
      orders = [],
      aims = new Map();
    const trial = m.tryAgain(P.create("reader"));
    assert.ok(trial.watching);
    assert.equal(m.first, undefined);
    let cmd = {};
    while (r.phase === "wave") {
      if (r.tick % pilot.interval === 0) cmd = pilot.steer(r);
      m.step(cmd);
      actual.push({ x: r.player.x, y: r.player.y });
      if (r.hunt?.call?.at === r.tick - 1) orders.push(r.hunt.call.name);
      if (r.hunt?.forecast) aims.set(r.tick - 1, { x: r.hunt.forecast.x, y: r.hunt.forecast.y });
      if (r.tick === 399) assert.ok(trial.takeOver());
      trial.step(cmd);
      cmd.knell = cmd.dash = false;
      assert.deepEqual(state(trial.game), state(r));
    }
    assert.ok(m.first.won);
    assert.equal(m.previous.pilot, "both");
    assert.equal(m.previous.handoff, 398);
    assert.equal(m.previous.damage, m.first.damage);
    assert.equal(m.previous.cut, m.first.cut);
    assert.deepEqual(m.previous.points, m.first.points);
    assert.deepEqual(m.previous.eyes, m.first.eyes);
    const eyes = m.first.eyes;
    assert.ok(eyes.some((o) => o.actual));
    assert.deepEqual(
      eyes.filter((o) => o.order).map((o) => o.order),
      orders,
    );
    for (const f of eyes) {
      assert.deepEqual(f.start, actual[f.sighting]);
      assert.deepEqual(f.aim, aims.get(f.t));
      assert.equal(f.t - f.sighting, 10);
      assert.deepEqual(f.actual, actual[f.sighting + E.HZ]);
      assert.ok(f.until > f.t);
      for (let i = f.t; i < f.until && i < r.tick; i++) assert.deepEqual(aims.get(i), f.aim);
    }
    assert.equal(m.first.points[0].t, 0);
    assert.equal(m.first.points.at(-1).t, r.tick);
    assert.ok(!trial.takeOver());
    assert.equal(m.scene().phase, "build");
  }
});
test("Rewind to a chosen instant including dash, aim, stake purchases and a fall", () => {
  const r = E.create({ campaign: true, difficulty: "torment", seed: 75 });
  const pilot = P.create("bare");
  const m = build(r, pilot);
  const pos = [],
    aim = { x: 0, y: 50 };
  let bought = false;
  while (r.phase === "wave" && r.tick < 6500) {
    if (r.tick === 102) {
      for (let j = 0; j < 360 && !bought; j++) bought = m.raise(j % 24, Math.floor(j / 24));
    }
    aim.x = r.tick % 935;
    m.step({ aim, dash: r.tick === 25 || r.tick === 237, knell: r.tick === 433 });
    pos.push(state(r));
  }
  assert.ok(bought);
  assert.equal(r.phase, "dying");
  const loss = JSON.stringify(m.first);
  assert.equal(
    m.first.damage,
    Object.values(r.stats.received).reduce((a, b) => a + b, 0),
  );
  assert.equal(m.first.points.filter((p) => p.hit).length, r.stats.hits);
  assert.ok(m.first.points.at(-1).event.includes(m.first.cause));
  for (let i = 0; i < 300 && r.phase === "dying"; i++) {
    r.step();
    r.skipDeath();
  }
  assert.equal(r.phase, "over");
  const source = state(r);
  const tick = m.first.ticks - 18;
  const events = [];
  const practice = m.tryAgain(null, (...args) => events.push(args), tick);
  assert.equal(practice.ready, false);
  assert.equal(practice.seek(50), false);
  assert.deepEqual(state(practice.game), pos[49]);
  while (!practice.seek(57)) {}
  assert.deepEqual(state(practice.game), pos[tick - 1]);
  assert.equal(events.length, 0);
  assert.equal(m.previous, undefined);
  while (practice.game.phase === "wave") practice.step();
  assert.ok(events.length > 0);
  assert.equal(m.previous.pilot, "self");
  assert.equal(m.previous.from, tick);
  assert.equal(JSON.stringify(m.first), loss);
  assert.deepEqual(state(r), source);
  assert.throws(() => m.tryAgain(null, null, m.first.ticks));
});
test("Practice cannot be entered with a build in progress or a legacy run", () => {
  const r = E.create({ campaign: true, seed: 7 });
  assert.throws(() => Echo.remember(r.checkpoint(), r));
  const s = E.create();
  P.create().build(s, (cmd, ...args) => s[cmd](...args));
  assert.throws(() => Echo.remember("x", s));
});

test("one moved tower faces the original inputs through the same instant, with every later stake rechecked", () => {
  const r = E.create({ campaign: true, seed: 75, difficulty: "torment" });
  const m = build(r, P.create("bare"));
  const setup = m.scene(),
    t = setup.towers[0];
  assert.throws(() => m.changePost(0, t.x + 1, t.y));
  let alternative;
  for (let i = 50; i < 330; i++) {
    const c = i % 24,
      row = Math.floor(i / 24),
      x = c * 40 + 20,
      y = row * 40 + 20;
    if (setup.towerError(t, x, y) || !m.raise(c, row)) continue;
    alternative = { x, y };
    break;
  }
  assert.ok(alternative);
  const { x, y } = alternative;
  assert.ok(setup.place(t, x, y));
  const expected = E.create({ checkpoint: setup.checkpoint() });
  expected.begin();
  const frames = [];
  while (r.phase === "wave" && r.tick < 6000) {
    const input = {
      x: r.tick < 52 ? -0.6 : 0,
      y: 0,
      dash: r.tick === 108,
      knell: r.tick === 335,
      aim: { x: r.tick % 820, y: 172 },
    };
    m.step(input);
    if (expected.phase === "wave") {
      expected.step(input);
      frames.push(state(expected));
    }
  }
  assert.equal(m.movable, true);
  const first = JSON.stringify(m.first),
    after = state(r);
  assert.throws(() => m.changePost(0, NaN, y));
  assert.throws(() => m.changePost(0, 0, 0));
  assert.throws(() => m.changePost(3, x, y));
  const old = m.scene().towers[0];
  assert.throws(() => m.changePost(0, old.x, old.y));
  const test = m.changePost(0, x, y);
  assert.equal(test.recording, null);
  assert.throws(() => test.advance(0));
  assert.equal(test.advance(3), false);
  assert.equal(test.missed, 1);
  while (!test.advance(71)) {}
  const q = test.recording;
  assert.equal(q.movable, false);
  assert.equal(test.tick, frames.length);
  assert.equal(q.first.ticks, expected.tick);
  assert.equal(q.first.hp, Math.ceil(expected.player.hp));
  assert.equal(q.first.standing, expected.phase === "wave");
  assert.equal(q.first.won, ["win", "road"].includes(expected.phase));
  assert.equal(q.first.points.at(-1).t, q.first.ticks);
  assert.equal(q.first.points.filter((p) => p.t === q.first.ticks).length, 1);
  assert.equal(q.rewind, expected.tick - (q.first.standing ? 0 : 1));
  const handoff = q.tryAgain(null, null, q.rewind);
  while (!handoff.seek(42)) {}
  assert.deepEqual(state(handoff.game), frames[q.rewind - 1]);
  assert.equal(handoff.game.towers[0].x, x);
  assert.equal(handoff.game.towers[0].y, y);
  assert.equal(m.previous, undefined);
  assert.equal(JSON.stringify(m.first), first);
  assert.deepEqual(state(r), after);
  assert.deepEqual([m.scene().towers[0].x, m.scene().towers[0].y], [old.x, old.y]);
});
