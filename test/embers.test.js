"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../engine.js");
const Ember = require("../road/embers.js");
const G = require("../balance.js");
const T = require("../tools/tactician.js");
const create = () => Engine.create({ campaign: true, seed: 690315, difficulty: "torment" });
const close = (v, w) => assert.ok(Math.abs(v - w) < 1e-10, v + " vs " + w);
const snapshot = (s) =>
  JSON.stringify(
    [s.packsOpened, s.ashes, s.pack, s.packsThisBuild, s.owned, s.hand, s.player, s.collection],
    (k, v) => (k === "body" ? undefined : v),
  );

test("The Double sees only the open hand and can neither take a card nor change the next deal", () => {
  const a = create(),
    b = create();
  const infer = () => [0.1, 0.2, 0.3, 0.4, 0.4, 0.5, 0.5, 0.6];
  assert.equal(Ember.compare(a, infer), null);
  const legacy = Engine.create({ seed: 690315 });
  legacy.openPack();
  assert.equal(Ember.compare(legacy, infer), null);
  for (let turn = 0; turn < 4; turn++) {
    if (turn === 1) a.bonusCards = b.bonusCards = 1;
    if (turn === 2) a.ashes = b.ashes = 1000;
    if (turn === 1) a.freePacks = b.freePacks = 1;
    const pack = a.openPack();
    assert.deepEqual(pack, b.openPack());
    assert.equal(pack.length, turn === 1 ? 4 : 3);
    const before = snapshot(a);
    const forecasts = Ember.compare(a, infer);
    assert.equal(forecasts.index, 0);
    close(forecasts.gap, 0);
    const real = Ember.compare(a);
    if (Ember.ready) {
      assert.equal(real.ranked.length, pack.length);
      for (const k of real.ranked) assert.ok(Number.isFinite(k.loss));
      assert.deepEqual(real, Ember.compare(a));
    }
    const both = Ember.advice(a);
    if (Ember.ready) assert.deepEqual(both.now, real);
    if (Ember.through) {
      assert.equal(both.late.ranked.length, pack.length);
      assert.ok(both.late.ranked.every((r) => Number.isFinite(r.loss)));
      assert.deepEqual(both, Ember.advice(a));
    }
    assert.equal(before, snapshot(a));
    const j = pack.findIndex((c) => c.id !== "seal");
    assert.deepEqual(a.takeCard(j), b.takeCard(j));
    assert.equal(Ember.compare(a, infer), null);
    assert.equal(snapshot(a), snapshot(b));
  }
});
test("One forward per option, no preference for a card's place in the pack", () => {
  const s = create();
  const hand = s.openPack();
  const favorite = G.CARDS.findIndex((c) => c.id === hand[1].id);
  const inputs = [];
  // Deliberately reuse the same scratch buffer on every forward.
  const buffer = new Float64Array(8);
  const guess = (x) => {
    inputs.push(x);
    buffer[1] = -x[55 + favorite] * 0.2;
    return buffer;
  };
  assert.equal(Ember.situation(s).length, 55);
  assert.equal(Ember.effect(s, hand[0]).length, 60);
  const reading = Ember.compare(s, guess);
  assert.equal(inputs.length, hand.length);
  assert.ok(inputs.every((x) => x.length === 115 && x.every(Number.isFinite)));
  for (let i = 55; i < 115; i++)
    close(
      inputs.reduce((v, x) => v + x[i], 0),
      0,
    );
  assert.equal(reading.index, 1);
  assert.equal(reading.focus, 1);
  close(reading.gap, 0.21 * 0.4);
  s.pack = [hand[1], hand[0], hand[2]];
  const other = Ember.compare(s, guess);
  assert.equal(other.index, 0);
  close(reading.gap, other.gap);
});
test("Two horizons can disagree about the same draft, with no long forecast on Vesper’s night", () => {
  const s = create();
  const hand = s.openPack();
  const before = snapshot(s);
  const index = (i) => 55 + G.CARDS.findIndex((o) => o.id === hand[i].id);
  const prior = [],
    future = [];
  function now(x) {
    prior.push(x);
    const v = new Float64Array(8);
    v[0] = -x[index(0)] * 0.08;
    return v;
  }
  function late(x) {
    future.push(x);
    const v = new Float64Array(16);
    // A strong immediate outcome is still only auxiliary in this model.
    v[0] = -x[index(0)] * 0.5;
    v[8] = -x[index(1)] * 0.05;
    return v;
  }
  const picks = Ember.advice(s, now, late);
  assert.equal(picks.now.index, 0);
  assert.equal(picks.late.index, 1);
  assert.equal(picks.late.focus, 8);
  close(picks.late.gap, 0.062);
  assert.equal(future.length, hand.length);
  assert.deepEqual(prior, future);
  const final = Ember.advice({ ...s, wave: 9 }, now, late);
  assert.equal(final.now.index, 0);
  assert.equal(final.late, null);
  assert.equal(future.length, hand.length);
  assert.equal(snapshot(s), before);
});
test("An optional preference is applied only to ordinary legal pack picks", () => {
  const s = create();
  let count = 0;
  const t = T.create({
    prefer(game, usual) {
      assert.equal(game.phase, "pack");
      assert.equal(game, s);
      assert.ok(game.pack[usual]);
      ++count;
      return game.pack.length - 1;
    },
  });
  t.build(s, (cmd, ...args) => {
    if (cmd === "takeCard") assert.equal(args[0], s.pack.length - 1);
    assert.ok(s[cmd](...args));
  });
  assert.equal(count, 1);
  assert.equal(s.phase, "wave");
});

test("The Double leaves a close early call to the build and can trade off the two horizons", () => {
  const { commitment } = require("../tools/road/player.js");
  function advice(a, b) {
    function order(v) {
      const ranked = v.map((loss, index) => ({ loss, index })).sort((a, b) => a.loss - b.loss);
      return { ranked, index: ranked[0].index };
    }
    return { now: order(a), late: order(b) };
  }
  const campaign = advice([0.03, 0.04, 0], [0.039, 0, 0.1]);
  assert.equal(commitment(campaign, 1, 0), 1);
  assert.equal(commitment(campaign, 4, 0), 2);
  assert.equal(commitment(campaign, 10, 0), 2);
  assert.equal(commitment(advice([0.03, 0.04, 0], [0.01, 0, 0.1]), 1, 0), 0);
  assert.equal(commitment(advice([0.03, 0.08, 0], [0.1, 0, 0.03]), 1, 0), 0);
  assert.equal(commitment(null, 2, 0), 0);
});
test("The paired draft report hides every outcome and original pick from the networks", () => {
  const { read, report } = require("../tools/road/draft-report.js");
  const s = create();
  const pulls = s.openPack();
  const context = Ember.situation(s),
    effects = pulls.map((p) => Ember.effect(s, p));
  function trial(seed, winner) {
    const values = pulls.flatMap(({ id, rarityIdx }, j) => [
      ...context,
      ...effects[j],
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      +(j !== winner),
      +(j !== winner),
      0,
      0,
      0,
      0,
      0,
      0,
      seed,
      0,
      1,
      3,
      j,
      G.CARDS.findIndex((t) => t.id === id),
      rarityIdx,
      winner,
      0,
      70,
      15,
      70,
      41,
      0,
      3,
    ]);
    const data = Buffer.concat([
      Buffer.from(new Uint32Array([115, 16, 31]).buffer),
      Buffer.from(new Float32Array(values).buffer),
    ]);
    return read(data, seed, (hand, night) => {
      assert.equal(night, 1);
      assert.deepEqual(hand, {
        context: context.map(Math.fround),
        effects: effects.map((row) => row.map(Math.fround)),
      });
      const make = (key) => ({
        index: key,
        ranked: [key, (key + 1) % 3, (key + 2) % 3].map((index, loss) => ({ index, loss })),
      });
      return { now: make(1), late: make(2) };
    });
  }
  const r = report([trial(64, 2), [], trial(78, 0)]);
  assert.equal(r.overall.hands, 2);
  assert.equal(r.overall.trials, 6);
  assert.equal(r.overall.winnerChanges, 2);
  assert.equal(r.overall.averages.usual.lost, 0);
  assert.equal(r.overall.averages.now.lost, 1);
  assert.equal(r.overall.averages.late.lost, 0.5);
  assert.equal(r.whenReadingsDiffer.contrast.gained, 1);
  assert.equal(r.whenReadingsDiffer.contrast.mean.lost, -0.5);
});
