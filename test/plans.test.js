"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const W = require("../road/witness.js");
const Plans = require("../road/plans.js");
const Nets = require("../road/nets.js");
const Models = require("../road/trained.js");
const Ledger = require("../road/ledger.js");
const E = require("../engine.js");

test("Eight draws are the actual V17 rows and only the finalists can run a new defense", () => {
  const draws = [];
  const w = Nets.withObserver(
    (m, i) => {
      if (m === Models.masonry) draws.push(i);
    },
    () => W.create({ seed: 100 }),
  );
  const q = Plans.inspect(w.dawn, w.view.plan);
  assert.equal(q.plates.length, 8);
  assert.deepEqual(
    q.plates
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((t) => t.atom),
    draws,
  );
  assert.equal(q.plates.filter((x) => x.built).length, 1);
  assert.equal(q.plates.filter((x) => x.index >= 0).length, 3);
  assert.equal(q.built, w.view.plan.proposal);
  for (const t of q.plates) {
    if (t.index < 0) {
      assert.throws(() => q.prepare(t.id), /finalist/);
      continue;
    }
    const s = E.create({ checkpoint: q.prepare(t.id) });
    assert.deepEqual(s.forecast.tickets, t.plan.forecast.tickets);
    assert.equal(s.road.current.proposal, t.id);
  }
  assert.equal(w.game.tick, 0);
});
test("A private inspection restores the listener even after an exception", () => {
  let live = 0,
    shadow = 0;
  const draw = Nets.draw(Models.masonry);
  Nets.withObserver(
    () => live++,
    () => {
      draw(() => 0.5);
      assert.throws(
        () =>
          Nets.withObserver(
            () => shadow++,
            () => {
              draw(() => 0.4);
              throw Error("cancel");
            },
          ),
        /cancel/,
      );
      draw(() => 0.55);
    },
  );
  assert.deepEqual([live, shadow], [2, 1]);
});
test("A different floor on a summoned road keeps the toll and changes only the proposed ground and its attack", () => {
  const w = W.create({ seed: 100, way: "2" });
  while (w.game.phase === "wave") w.step();
  assert(w.next());
  assert.equal(w.game.wave, 2);
  const saved = w.dawn,
    at = w.game.tick;
  let reads = 0;
  const q = Nets.withObserver(
    () => reads++,
    () => Plans.inspect(saved, w.view.plan),
  );
  assert.equal(q.called, true);
  const ready = q.plates
    .filter((x) => x.index >= 0)
    .map((t) =>
      Nets.withObserver(
        () => reads++,
        () => q.prepare(t.id),
      ),
    );
  assert.equal(reads, 0);
  assert.equal(at, w.game.tick);
  assert.equal(saved, w.dawn);
  const records = ready.map(Ledger.parse);
  assert.equal(new Set(records.map((o) => o.current.proposal)).size, 3);
  for (const sample of records) {
    assert.deepEqual(sample.track, w.game.road.track);
    assert.deepEqual(sample.lights, q.lights);
    assert.equal(sample.draws, records[0].draws);
    assert.equal(sample.figures.ashes, records[0].figures.ashes);
    assert.ok(sample.track.at(-1).called);
  }
  // Compare the entire first fight, not just the chosen layout.
  const dawn = q.prepare(q.built);
  const rows = [...W.batch({ dawn, options: w.options, key: "posts", indices: [w.view.post], single: true })];
  const opening = rows[0].progress.opening;
  assert.deepEqual(
    opening.paths,
    w.game.map.approaches().map((line) => line.map(({ x, y }) => ({ x, y }))),
  );
  assert.deepEqual(structuredClone(opening), opening);
  assert.deepEqual(
    opening.cards,
    w.view.draft.map((c) => c.id),
  );
  assert.deepEqual(
    opening.towers,
    w.game.towers.map(({ type, x, y, level }) => ({ type, x, y, level })),
  );
  while (w.game.phase === "wave" || w.game.phase === "dying") w.step();
  const result = rows.at(-1).result;
  assert.equal(result.end, 2);
  assert.equal(result.first.ticks, w.game.tick);
  assert.equal(result.hp, Math.ceil(w.game.player.hp));
  assert.equal(result.lost, w.game.stats.stolen - records[0].stats.stolen);
  assert.deepEqual(result.first.opening, opening);
});
