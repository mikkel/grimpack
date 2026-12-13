"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../road/purse.js");
const Trial = require("../tools/road/purse.js");
const Player = require("../tools/road/player.js");
const Engine = require("../engine.js");
const G = require("../balance.js");
function ready() {
  const s = Engine.create({ campaign: true, seed: 690315, difficulty: "torment" });
  // Keep the actual opening draft and the actual legal tower placement.
  Player.create("reader").build(s, (cmd, ...args) => {
    if (cmd !== "begin") assert.ok(s[cmd](...args));
  });
  assert.equal(s.phase, "build");
  assert.equal(s.towers.length, 1);
  s.ashes = s.packCost;
  return s;
}
test("The last ash decision exists only when a pack and a level exclude one another", () => {
  const s = ready(),
    t = s.towers[0];
  assert.deepEqual(P.bids(s), [t]);
  for (const key of ["freePacks", "choices", "hand", "road", "phase", "ashes"]) {
    const alt = { freePacks: 1, choices: [1], hand: [t], road: null, phase: "pack", ashes: s.packCost - 1 };
    assert.equal(P.view({ ...s, [key]: alt[key] }), null, key);
  }
  s.ashes = s.packCost + P.price(t);
  assert.equal(P.bids(s), null);
  s.ashes--;
  assert.deepEqual(P.bids(s), [t]);
  t.level = G.PACK.towerLevelCap;
  assert.equal(P.bids(s), null);
});
test("Every upgrade sees the same sealed pack, regardless of tower order", () => {
  const s = ready(),
    copy = ready();
  const before = s.checkpoint();
  const hidden = () => {
    throw Error("Peeked at a sealed pack");
  };
  const view = P.view({ ...s, openPack: hidden, takeCard: hidden });
  assert.equal(view[0].x.length, Trial.width);
  assert.ok(view[0].x.every(Number.isFinite));
  assert.equal(s.checkpoint(), before);
  const towers = P.kinds.map((type, i) => ({ ...s.towers[0], type, level: 1 + (i % 4) }));
  const all = { ...s, towers, ashes: 112, packCost: 102 };
  const a = P.view(all),
    b = P.view({ ...all, towers: towers.slice().reverse() });
  assert.equal(a.length, G.PACK.maxFieldTowers);
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].tower.type, b[i].tower.type);
    assert.equal(a[i].x.length, Trial.width);
    a[i].x.forEach((v, j) => assert.ok(Math.abs(v - b[i].x[j]) < 1e-10));
  }
  assert.deepEqual(s.openPack(), copy.openPack());
});
test("The purchase comparison can intervene through an ordinary legal command", () => {
  for (const upgrade of [false, true]) {
    const s = ready(),
      tower = s.towers[0],
      actions = [];
    const start = s.ashes;
    let override = true;
    const player = Player.create("reader", "read", {
      purchase: (s, usual) => {
        if (!override || !P.bids(s)) return usual;
        override = false;
        return upgrade ? tower : null;
      },
    });
    player.build(s, (cmd, ...args) => {
      actions.push(cmd);
      assert.ok(s[cmd](...args));
      if (actions.length === 1)
        assert.equal(s.ashes, start - (upgrade ? G.PACK.upgradeCosts[0] : G.PACK.baseCost));
    });
    assert.equal(override, false);
    assert.equal(actions[0], upgrade ? "upgrade" : "openPack");
    assert.equal(s.phase, "wave");
  }
});
test("A short failed watch counts every remaining night missed", () => {
  const fight = (night, done) => ({
    night,
    done,
    near: 0.2,
    crowd: 0.1,
    hpOut: done ? 55 : 0,
    loss: 40,
    min: 5,
    sec: 25,
    stolen: 0,
  });
  const killed = Trial.outcome({ nights: [fight(6, true), fight(7, false)] }, 6);
  assert.equal(killed[0], 0);
  assert.equal(killed[8], 1);
  assert.equal(killed[9], 0.8);
  assert.throws(() => Trial.outcome({ nights: [fight(6, true)] }, 6), /Truncated/);
  const boss = Trial.outcome({ nights: [fight(5, true), fight(6, false)] }, 5);
  assert.equal(boss[8], 0);
  assert.equal(boss[9], 0);
});

test("Only the Double prefers a pack at a close budget, without looking through the seal", () => {
  const forge = require("../road/forge.js");
  const s = ready();
  const before = s.checkpoint();
  const t = s.towers[0];
  assert.equal(Player.profiles.reader.purchase, undefined);
  assert.equal(Player.profiles.double.purchase(s, t), null);
  assert.match(forge.show(s, true), /can’t afford both/);
  assert.equal(s.checkpoint(), before);
  for (const ashes of [s.packCost - 1, s.packCost + P.price(t)]) {
    s.ashes = ashes;
    assert.equal(Player.profiles.double.purchase(s, t), t);
    assert.doesNotMatch(forge.show(s, true), /can’t afford both/);
  }
  s.ashes = s.packCost;
  const moves = [];
  Player.create("double", "counsel").build(s, (key, ...args) => {
    moves.push(key);
    assert.ok(s[key](...args));
  });
  assert.equal(moves[0], "openPack");
  assert.equal(moves[1], "takeCard");
  assert.equal(s.phase, "wave");
});

test("the rejected purchase policy stays outside the bundle and is compared with buying a sealed pack", () => {
  const r = require("../docs/run-reports/v24-purse.json");
  assert.ok(!("purse" in require("../road/trained.js")));
  assert.deepEqual(r.seedIntervals.test, [[3800848, 3801280]]);
  assert.equal(r.test.all.choices, 1033);
  assert.equal(r.test.all.seeds, 429);
  assert.equal(r.rows.test, 3433);
  assert.equal(r.test.pack.packs, 1033);
  assert.equal(r.test.model.packs, 653);
  assert.match(r.test.pickSHA256, /^[a-f0-9]{64}$/);
  const paired = r.test.all.modelMinusPack;
  for (const [metric, key] of [
    ["harm", "harm"],
    ["defeatByBoss", "lostChapter"],
  ]) {
    const value = (arm) => (key === "harm" ? arm.harm : arm.outcomes[key]);
    assert.ok(Math.abs(paired[metric].difference - value(r.test.model) + value(r.test.pack)) < 1e-6);
    assert.ok(paired[metric].normal95[0] > 0);
  }
});
