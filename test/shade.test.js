"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");
const P = require("../tools/road/player.js");
const Echo = require("../road/echo.js");
const W = require("../road/witness.js");
const Shade = require("../road/shade.js");

function fall() {
  const game = E.create({ campaign: true, seed: 75, difficulty: "torment" });
  P.create("bare").build(game, (k, ...args) => {
    if (k !== "begin") assert.ok(game[k](...args));
  });
  const build = game.checkpoint();
  assert.ok(game.begin());
  const echo = Echo.remember(build, game);
  while (game.phase === "wave" && game.tick < 6000) echo.step();
  assert.equal(game.phase, "dying");
  return { game, echo };
}

const slot = "grimpack-shade-torment";
function store() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}
test("a shade carries the old floor and towers into practice and never into a fresh deal", () => {
  const { game, echo } = fall();
  const db = store();
  const s = Shade.keep(() => db);
  s.arrive(game);
  assert.equal(s.fall(game, echo), true);
  const other = E.create({ seed: 456, difficulty: "torment", campaign: true });
  const sealed = other.checkpoint();
  const a = Shade.keep(() => db);
  a.arrive(E.create({ seed: 75, difficulty: "vigil", campaign: true }));
  assert.ok(!a.shade);
  a.arrive(other);
  assert.equal(a.shade.id, game.road.current.site.id);
  assert.equal(a.shade.cause, game.stats.cause);
  assert.deepEqual(
    a.shade.trail,
    echo.first.points.filter((p) => game.tick - p.t <= Shade.span).map((p) => [p.t, p.x, p.y, p.hit]),
  );
  assert.deepEqual(Object.keys(JSON.parse(db.getItem(slot))).sort(), [
    "cause",
    "opening",
    "ticks",
    "trail",
    "version",
  ]);
  const same = W.revisit(a.shade.opening, false);
  assert.equal(same.watching, false);
  assert.equal(same.game.seed, 75);
  assert.equal(same.game.road.current.proposal, game.road.current.proposal);
  while (same.game.phase === "wave" && same.game.tick < 6000) same.step();
  assert.equal(same.result.cleared, false);
  assert.equal(same.game.tick, game.tick);
  assert.equal(same.game.stats.cause, game.stats.cause);
  assert.equal(same.game.player.x, game.player.x);
  assert.equal(same.game.player.y, game.player.y);
  const trial = W.revisit(a.shade.opening, true);
  for (let j = 0; j < 160; j++) trial.step();
  assert.ok(trial.takeOver());
  assert.ok(!a.fall(same.game, echo));
  assert.ok(!a.clear(trial.game));
  assert.equal(other.checkpoint(), sealed);
  const reader = P.create("reader");
  reader.build(other);
  let play;
  while (other.phase === "wave" && other.tick < 6000) {
    if (other.tick % reader.interval === 0) play = reader.steer(other);
    other.step(play);
    play.knell = play.dash = false;
  }
  assert.equal(other.phase, "road");
  assert.equal(a.clear(other), true);
  assert.equal(a.released, "1.0");
  assert.equal(db.getItem(slot), null);
  assert.ok(!a.shade);
});
test("damaged or stale shades, blocked storage and a newer tab leave the road alone", () => {
  const db = store(),
    shelf = Shade.keep(() => db);
  const { game, echo } = fall();
  shelf.arrive(game);
  assert.ok(shelf.fall(game, echo));
  const raw = db.getItem(slot);
  assert.ok(Shade.read(raw, "torment"));
  for (const cause of ["The Abbot · slam", "Vesper, Mother of Bells · slam", "Elite’s echo", "Last light"]) {
    assert.equal(Shade.read(JSON.stringify({ ...JSON.parse(raw), cause }), "torment").cause, cause);
  }
  assert.ok(!Shade.read(raw, "vigil"));
  const malformed = [
    { ticks: 0 },
    { trail: [] },
    { trail: [[game.tick, 0, Infinity, false]] },
    { opening: "{}" },
    { version: 2 },
    { cause: "<b>Husk</b>" },
  ];
  for (const bad of malformed)
    assert.ok(!Shade.read(JSON.stringify({ ...JSON.parse(raw), ...bad }), "torment"));
  const visit = E.create({ campaign: true, seed: 90, difficulty: "torment" });
  shelf.arrive(visit);
  visit.phase = "road";
  db.setItem(slot, "another tab");
  assert.ok(!shelf.clear(visit));
  assert.equal(db.getItem(slot), "another tab");
  const denied = Shade.keep(() => {
    throw Error("denied");
  });
  denied.arrive(game);
  assert.ok(denied.fall(game, echo));
  denied.arrive(visit);
  assert.equal(denied.shade.seed, 75);
  assert.ok(denied.clear(visit));
  denied.arrive(visit);
  assert.ok(!denied.shade);
});
