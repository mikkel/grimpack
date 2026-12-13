"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm");
const Engine = require("../engine.js");
const Echo = require("../road/echo.js");
const Escape = require("../road/escape.js");
const Player = require("../tools/road/player.js");
const Last = require("../tools/road/last.js");
const { end, night, prove, evaluate, protocol } = require("../tools/road/escapes.js");
const { revision } = require("../tools/road/revision.js");

function examples() {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../road/last.js"), "utf8"), { window });
  return JSON.parse(JSON.stringify(window.RoadLast));
}
function original(spec) {
  const s = Engine.create({ checkpoint: spec.opening });
  assert.ok(s.begin());
  const m = Echo.remember(spec.opening, s),
    p = Player.create(spec.profile);
  let cmd;
  while (s.phase === "wave" && s.tick < spec.ticks) {
    if (s.tick % p.interval === 0) cmd = p.steer(s);
    m.step(cmd);
    cmd.knell = cmd.dash = false;
  }
  assert.deepEqual([m.first.won, m.first.lost, m.first.ticks], [spec.won, spec.lost, spec.ticks]);
  return m;
}
test("only suggest a handoff on a complete fall or a theft, newest attempt first", () => {
  assert.ok(!Escape.eligible({ standing: true, won: false, lost: 1 }));
  assert.ok(!Escape.eligible({ won: true, lost: 0 }));
  assert.ok(Escape.eligible({ won: true, lost: 1 }));
  assert.ok(Escape.eligible({ won: false, lost: 0 }));
  assert.deepEqual(Escape.moments(10), [0]);
  assert.deepEqual(Escape.moments(49), [0]);
  assert.deepEqual(Escape.moments(900), [852, 780, 660, 420]);
  assert.deepEqual(Escape.moments(1635), [1584, 1512, 1392, 1152]);
});
test("a wound on the thief's tick cannot hide the handoff", () => {
  const first = { won: true, lost: 1, ticks: 500, points: [{ event: "Husk −10", t: 295 }] };
  const memory = {
    first,
    rewind: 499,
    tryAgain() {
      const game = { stats: { stolen: 2 }, tick: 0 };
      return {
        game,
        get ready() {
          return game.tick === 499;
        },
        seek(n) {
          game.tick += n;
          if (game.tick >= 295) game.stats.stolen = 3;
        },
      };
    },
  };
  assert.equal(end(Escape.locate(memory)), 295);
  if (process.env.VERIFY_RELEASE) {
    const s = Engine.create({ seed: 6910112, difficulty: "vigil", campaign: true });
    const p = Player.create("walker");
    let m;
    for (let n = 0; n < 8; n++) m = night(s, p);
    assert.ok(m.first.won && m.first.lost);
    assert.equal(
      m.first.points.some((p) => p.event === "Fire stolen"),
      false,
    );
    const r = evaluate(m);
    assert.ok(r.key > 0 && r.key < m.first.ticks && r.tried);
    assert.ok(m.first.points.some((p) => p.t === r.key && p.hit));
  }
});
test("both playable handoffs use public starts and match freshly simulated nights", () => {
  const cache = examples();
  assert.deepEqual(cache.revision, revision());
  assert.equal(cache.protocol, protocol());
  assert.deepEqual(
    cache.cases.map((c) => c.slug),
    ["bridge", "parish"],
  );
  if (process.env.VERIFY_RELEASE) assert.deepEqual(cache, Last.collect());
});
for (const sample of examples().cases)
  test(sample.slug + " has a demonstrated escape and an independent human input solution", () => {
    const m = original(sample);
    const first = JSON.stringify(m.first);
    const { tried, answer } = end(Escape.find(m));
    assert.equal(answer.from, sample.from);
    assert.equal(answer.lost, 0);
    assert.equal(answer.won, true);
    assert.equal(tried, sample.slug === "bridge" ? 1 : 4);
    assert.equal(m.previous, undefined);
    assert.equal(JSON.stringify(m.first), first);
    const { hp, lost, won, ticks } = answer;
    assert.deepEqual(prove(m, answer.from), { hp, lost, won, ticks });
    const previous = m.previous;
    const { answer: again } = end(Escape.find(m));
    assert.deepEqual(answer, again);
    assert.equal(m.previous, previous);
    const player = m.tryAgain(null, undefined, sample.from);
    while (!player.ready) player.seek(24);
    const s = player.game;
    while (s.phase === "wave" && s.tick < 4000) {
      player.step(sample.slug === "bridge" ? { x: 1, y: 0 } : { x: -1, y: 0, dash: s.tick === sample.from });
    }
    assert.ok(m.previous.won && !m.previous.lost);
    assert.equal(m.previous.pilot, "self");
    assert.equal(m.previous.from, sample.from);
    assert.equal(JSON.stringify(m.first), first);
  });
