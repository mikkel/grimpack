"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../compare/match.js");
const W = require("../road/witness.js");
const E = require("../engine.js");
const window = {};
vm.runInNewContext(fs.readFileSync(require.resolve("../road/duels.js"), "utf8"), { window });
const scenarios = JSON.parse(JSON.stringify(window.RoadDuels.cases));
const state = (g) => [
  g.phase,
  g.wave,
  g.tick,
  g.player.hp,
  g.player.x,
  g.player.y,
  g.kills,
  g.enemies.length,
  g.bolts.length,
  g.stats.stolen,
];
function checkExit(m, i) {
  const { dawn, query } = m.enter(i);
  const u = new URLSearchParams(query);
  const lane = m.last(i);
  assert.equal(+u.get("take"), lane.game.wave);
  assert.equal(+u.get("tick"), Math.max(0, lane.game.tick - (lane.done ? 4 * E.HZ : 0)));
  assert.equal(dawn, lane.start.dawn);
  const options = W.settings({ ...Object.fromEntries(u), seed: +u.get("seed") });
  assert.deepEqual(options, lane.start.options);
  let check;
  const it = W.recording(dawn, options, (text) => {
    check = text;
  });
  it.next();
  it.return();
  assert.equal(check, lane.start.seal);
}
test("a tower comparison is two real, synchronized fights with independent rewind and takeover", () => {
  const m = M.create(scenarios[2]);
  assert.equal(m.post, 2);
  assert.equal(m.round.number, 9);
  assert.equal(m.next(), false);
  const [a, b] = m.round.lanes;
  assert.equal(a.start.dawn, b.start.dawn);
  assert.notEqual(a.start.seal, b.start.seal);
  assert.equal(a.view.phase, "build");
  assert.notEqual(a.game.map, b.game.map);
  assert.deepEqual(a.game.map.name, b.game.map.name);
  assert.deepEqual(a.game.road.track, b.game.road.track);
  const posts = m.formation();
  assert.equal(posts.length, 5);
  assert.equal(posts.filter((t) => t.moved).length, 5);
  const [left, right] = posts.find((t) => t.type === "gallows").pair;
  assert.deepEqual([left.range, right.range], [350, 455]);
  assert.deepEqual(
    [left, right].map((t) => Math.round(100 * t.coverage)),
    [28, 0],
  );
  assert.equal(posts.find((t) => t.type === "font").pair[0].coverage, null);
  const tick = () => {
    for (let t = 0; t < 420; t++) assert.ok(m.step());
  };
  tick();
  const snap = [state(a.game), state(b.game)];
  assert.equal(m.round.tick, 420);
  checkExit(m, 0);
  checkExit(m, 1);
  m.rewind();
  assert.equal(m.round.tick, 0);
  tick();
  assert.deepEqual([state(a.game), state(b.game)], snap);
  assert.throws(() => m.rewind(10));
});
for (const c of scenarios)
  test(c.title + " replays both outcomes through Vesper", () => {
    if (!process.env.VERIFY_RELEASE && c.slug !== "graves") return;
    const m = M.create(c);
    do {
      const starts = m.round.entries.map((p) => p?.towers.map((t) => [t.type, t.level, t.x, t.y]));
      if (c.slug === "graves" && m.round.number === 9) {
        for (let t = 0; t < 300; t++) assert.ok(m.step());
        const trees = m.formation().find((t) => t.type === "gallows").pair;
        assert.deepEqual(
          m.round.lanes.map((l, i) => l.dealt(trees[i])),
          [312, 208],
        );
      }
      while (m.step()) assert.ok(m.round.tick < 11000);
      for (const lane of m.round.lanes.filter(Boolean)) {
        if (lane.result.hurt > 0) assert.ok(lane.firstHit > 0 && lane.firstHit <= m.round.tick);
        if (lane.result.loss > 0) assert.ok(lane.firstTheft > 0 && lane.firstTheft <= m.round.tick);
      }
      assert.deepEqual(
        m.round.entries.map((p) => p?.towers.map((t) => [t.type, t.level, t.x, t.y])),
        starts,
      );
    } while (m.next());
    for (const [i, r] of [c.rows[c.pick], c.escape].entries()) {
      const result = m.stats(i);
      assert.equal(result.night, r.end);
      for (const k of ["cleared", "hurt", "opening", "lost", "hp"])
        assert.equal(result[k], r[k], c.slug + " " + i + " " + k);
      checkExit(m, i);
    }
    m.rewind(m.night);
    assert.equal(m.history.length, 1);
    assert.ok(m.round.lanes.every((l) => l.firstHit === null && l.firstTheft === null));
    assert.deepEqual(
      m.round.lanes.map((l) => l.game.tick),
      [0, 0],
    );
  });
