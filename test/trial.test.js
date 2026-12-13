"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { create, better } = require("../road/trial.js");
const { revision } = require("../tools/road/revision.js");
const P = require("../tools/road/player.js");
const W = require("../road/witness.js");
const bridge = require("../tools/road/bridge.js");

const cache = (() => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../road/bridge.js"), "utf8"), { window });
  return JSON.parse(JSON.stringify(window.RoadBridge));
})();

function finish(drill, index, stand = false) {
  const s = drill.restart(),
    original = s.checkpoint();
  const pilot = P.create("double", "counsel");
  assert.ok(s.travel(drill.options[index].id, drill.options[index].early));
  while (true) {
    pilot.build(s);
    let input = {};
    while (s.phase === "wave") {
      if (!stand && s.tick % pilot.interval === 0) input = pilot.steer(s);
      s.step(input);
      input.dash = input.knell = false;
    }
    while (s.phase === "dying") s.step({});
    drill.record(s);
    if (drill.ended(s)) break;
    assert.equal(s.phase, "road");
    const next = pilot.choose(s);
    assert.ok(s.travel(next.site.id, !!next.called));
  }
  const result = drill.finish(s);
  assert.equal(drill.finish(s), result);
  return { result, s, original };
}
test("the guide starts at the verified public fork, before the blessing, draft or bell", () => {
  assert.deepEqual(cache.revision, revision());
  for (const mode of ["vigil", "torment"]) {
    const drill = create(cache[mode]);
    assert.equal(drill.night, 4);
    assert.equal(drill.stop, 5);
    assert.equal(drill.options.length, 4);
    assert.deepEqual(
      drill.options.map((o) => o.early),
      [false, true, false, true],
    );
    assert.deepEqual(
      drill.options.map((o) => !!o.waiting),
      [true, false, true, false],
    );
    const early = drill.restart();
    assert.equal(early.phase, "road");
    assert.throws(() => drill.finish(early));
    assert.ok(early.travel(drill.options[0].id, true));
    assert.equal(
      early.road.shadows.reduce((v, x) => v + x.count, 0),
      drill.elites,
    );
    const after = drill.restart();
    assert.ok(after.travel(drill.options[0].id, false));
    assert.equal(after.road.shadows.length, early.road.shadows.length + 1);
    assert.equal(early.road.current.gift, null);
    assert.deepEqual(drill.scores, [null, null, null, null]);
  }
  if (process.env.VERIFY_RELEASE) assert.deepEqual(bridge.collect(), cache);
});
test("the same Vigil can keep every light and still pay a different price at the bell", () => {
  const drill = create(cache.vigil);
  const one = finish(drill, 2);
  const two = finish(drill, 3);
  assert.equal(one.original, two.original);
  assert.equal(drill.ended(one.s), false);
  assert.throws(() => drill.finish(one.s));
  for (const [a, damage, index] of [
    [one, 50, 2],
    [two, 18, 3],
  ]) {
    assert.equal(a.s.phase, "road");
    assert.equal(a.result.won, true);
    assert.equal(a.result.wave, 5);
    assert.equal(a.result.damage, damage);
    assert.equal(a.result.lost, 0);
    assert.equal(a.result.index, index);
    assert.equal(drill.scores[index], a.result);
  }
  assert.equal(one.s.road.current.band.length, two.s.road.current.band.length + 1);
  assert.equal(two.result.opening, 0);
  let other;
  const replay = (job, notify) => {
    for (const r of W.batch(job)) notify(r);
  };
  // The index of the right blessing in the result table differs from
  // its index in the comparison worker.
  drill.compare(one.result, replay, (q) => (other = q));
  assert.deepEqual(other, { wave: 5, won: true, damage: 50, lost: 0, opening: 0 });
  drill.compare(
    one.result,
    () => assert.fail("replayed a finished duel"),
    (q) => assert.equal(q, other),
  );
  drill.release();
  assert.throws(() => drill.finish(two.s));
});
test("a fall is a result and can never displace a clear", () => {
  const drill = create(cache.torment);
  const defeat = finish(drill, 2, true);
  assert.equal(defeat.result.won, false);
  assert.equal(defeat.s.phase, "over");
  assert.equal(defeat.result.index, 2);
  assert.ok(better({ won: true }, defeat.result));
  assert.ok(!better(defeat.result, { won: true }));
  assert.ok(better({ won: true, wave: 5, lost: 0, damage: 86 }, { won: true, wave: 5, lost: 1, damage: 50 }));
  assert.equal(drill.restart().checkpoint(), defeat.original);
});
test("a practice crossing can start in the Ascent and ends with Vesper", () => {
  if (!process.env.VERIFY_RELEASE) return;
  const { dawn } = Array.from(
    W.batch({ key: "reach", options: { mode: "vigil", seed: 100 }, indices: [9] }),
  ).at(-1).result;
  const drill = create(dawn);
  assert.equal(drill.stop, 10);
  const finale = finish(drill, 0);
  assert.equal(finale.result.wave, 10);
  assert.equal(finale.s.phase, "win");
  assert.equal(finale.result.won, true);
});
