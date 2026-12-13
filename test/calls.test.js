"use strict";
const assert = require("node:assert/strict"),
  test = require("node:test");
const Calls = require("../road/calls.js"),
  Hunt = require("../hunt.js");
const G = require("../balance.js"),
  Vision = require("../tracking.js");
const seen = {
  map: { blocked: () => false, field: { kind: "mire" }, fog: () => false },
  towers: [],
  forecast: { watch: { arrive: 670 } },
  cords: [],
  wave: 4,
  diff: G.DIFFS.torment,
  enemies: [
    { x: 261, y: 356, vx: 30, vy: 63, type: "husk", id: 4 },
    { x: 368, y: 201, vx: 20, vy: -82, type: "wraith", id: 12 },
  ],
};
const sample = () => ({
  x: 288,
  y: 313,
  tick: 200,
  path: [1, 4, 14, 2, 0, 0],
  features: [1, 2, 3],
  vx: 82,
  vy: 0,
});
test("A call reads the delayed sighting, commits for a fixed period and ends on loss of sight", () => {
  const a = sample(),
    s = { ...seen },
    enemies = seen.enemies;
  Object.defineProperty(s, "player", {
    get() {
      throw Error("private");
    },
  });
  const trial = { row: 2, column: 1, from: 180 };
  const dir = Calls.create(s, { duel: trial });
  dir.sample(a);
  const expected = Calls.vector(a);
  assert.ok(expected.every(Number.isFinite));
  const changed = { ...s, enemies: [enemies[0], { ...enemies[1], hiddenNow: true }] };
  assert.equal(Calls.read(changed, a), null);
  trial.observe = (x) => assert.deepEqual(x, expected);
  s.enemies = [];
  const order = dir.signal(210, a);
  assert.equal(order.card.name, "Feint");
  assert.equal(order.card.hint, Calls.advice(2, order.card.reply));
  assert.equal(order.card.until, 210 + Calls.length);
  assert.equal(dir.signal(219, sample()), order);
  dir.hide();
  assert.equal(dir.signal(237, sample()), null);
  assert.equal(Calls.create(s, { calls: false, duel: trial }), null);
});
test("The formation ignores private controls and respects Vigil's extra sighting lag", () => {
  const sample = { ...seen.map, open: () => true };
  for (const [key, wait] of [
    ["vigil", 2],
    ["torment", 1],
  ]) {
    const s = { ...seen, map: sample, diff: G.DIFFS[key] };
    const calls = Calls.create(s, { duel: { from: 0, row: 1, column: 2 } });
    const h = Hunt.create(sample, key, undefined, true, {
      calls,
      sample(o) {
        calls.sample(o);
        return [];
      },
      forecast(x, base) {
        return base;
      },
    });
    h.begin(4);
    for (let j = 0; j <= wait; j++) {
      h.observe(
        j * Vision.interval,
        288,
        313,
        s.enemies.map((e, i) => ({ ...e, born: 0, flank: i ? 1 : -1 })),
        null,
        false,
      );
      if (j < wait) assert.equal(h.call, null);
    }
    assert.equal(h.call.name, "Rush");
    assert.equal(h.counts.rushes, 1);
    assert.match(h.call.hint, /wide/);
    assert.equal(h.call.at, wait * Vision.interval);
    h.observe((wait + 1) * Vision.interval, 411, 303, [], null, false);
    assert.equal(h.call, null);
  }
});
test("The pack expects a response to its visible formation", () => {
  assert.deepEqual(Calls.choose([0.9, 0, 0.2, 0.5, 0.41, 0.45, 0.3, 0.31, 0.33]), { row: 1, column: 1 });
  assert.deepEqual(Calls.choose([0.22, 0.21, 0.14, 0.28, 0.18, 0.12, 0.44, 0.37, 0.35]), { row: 2, column: 2 });
});
test("A formation sounds once at commitment, never while the pack is still waiting", () => {
  const engine = require("../engine.js");
  const pilot = require("../tools/road/player.js").create("reader");
  const heard = [];
  const s = engine.create({
    campaign: true,
    seed: 100,
    rules: { duel: { row: 2, column: 0, from: 145 } },
    emit(kind, data) {
      if (kind === "cue" && data.name === "packCall") heard.push([s.wave, data.type, data.tick]);
    },
  });
  for (const night of [1, 2]) {
    if (night > 1) assert.ok(s.travel(pilot.choose(s).site.id));
    pilot.build(s);
    let input;
    while (s.phase === "wave" && s.tick < 9000) {
      if (s.tick % pilot.interval === 0) input = pilot.steer(s);
      s.step(input);
      input.dash = input.knell = false;
      if (s.hunt.call) assert.deepEqual(heard, [[2, "Feint", s.hunt.call.at]]);
    }
    assert.equal(heard.length, night - 1);
  }
  assert.ok(heard[0][2] >= 145 + 2 * Vision.interval);
});

test("The value of a screen comes from the old sighting", () => {
  const x = new Float32Array(112);
  x[26] = 3;
  x[27] = -4;
  x[67] = -12;
  x[68] = 5;
  const price = () => Calls.formation(x).at(-1);
  assert.deepEqual(Calls.formation(x).slice(-3), [5, 13, 0.08]);
  x[17] = 1;
  x[18] = 1;
  assert.equal(price(), 0.08);
  x[18] = 0.5;
  assert.equal(price(), 0.56);
  x[18] = -0.1;
  assert.equal(price(), 0.08);
  x[19] = 1;
  assert.equal(price(), 1);
  x[19] = 0;
  x[20] = 1;
  assert.equal(price(), 1);
  x[21] = 1;
  assert.equal(price(), 1.2);
});

test("One forward pass weighs all nine counters, including the cost of losing the screen", () => {
  const x = new Float32Array(112);
  const y = new Float32Array(21);
  // A rush forces the most pressure. A feint keeps more hunters alive.
  y[1] = 5;
  y[5] = 16;
  // Kiting beats this rush, breaking the line beats this feint.
  y[11] = -0.3;
  y[13] = -0.3;
  let reads = 0;
  function infer(z) {
    assert.deepEqual(z, Calls.formation(x));
    reads++;
    return y;
  }
  assert.deepEqual(Calls.weigh(x, infer), { row: 1, column: 2 });
  assert.equal(reads, 1);
  x[19] = 1;
  assert.deepEqual(Calls.weigh(x, infer), { row: 2, column: 1 });
  assert.equal(reads, 2);
  // Protecting a thief does not force a feint.
  y[5] = 0;
  assert.deepEqual(Calls.weigh(x, infer), { row: 1, column: 2 });
  y[17] = -1;
  assert.deepEqual(Calls.weigh(x, infer), { row: 1, column: 2 });
  y[16] = -2;
  assert.deepEqual(Calls.weigh(x, infer), { row: 1, column: 1 });
});
