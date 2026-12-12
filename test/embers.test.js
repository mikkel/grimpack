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
  JSON.stringify([s.packsOpened, s.ashes, s.pack, s.packsThisBuild, s.owned, s.hand, s.player, s.collection],
    (k, v) => k === "body" ? undefined : v);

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
