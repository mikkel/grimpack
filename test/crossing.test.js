"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js"),
  C = require("../cards.js"),
  M = require("../procession.js");
const Engine = require("../engine.js"),
  Floor = require("../cathedral.js");
const { Body } = require("../assets/matter.min.js");
const ticks = (s, n) => {
  for (let i = 0; i < n; i++) s.step();
};
function base(seed = 100, difficulty = "vigil") {
  const s = Engine.create({ seed, difficulty });
  s.openPack();
  s.takeCard(0);
  assert.ok(s.place(s.hand[0], 480, 260));
  return s;
}
function dummy(s, type, spot, opts = {}) {
  s.pending.push({ x: spot.x, y: spot.y, type, t: 0.01, delay: 0.01, ...opts });
  s.step();
  return s.enemies.at(-1);
}

test("all three of Vesper’s enraged summons have a real door when she is on top of the knight", () => {
  const s = base();
  s.wave = 9;
  s.begin();
  s.towers[0].cd = s.player.fireCd = 100;
  const boss = dummy(s, "vesper", { x: s.player.x, y: s.player.y }, { boss: true });
  Body.setPosition(boss.body, s.player);
  boss.x = s.player.x;
  boss.y = s.player.y;
  boss.enraged = true;
  boss.summonCd = 0;
  boss.attackCd = 10;
  // Every point in the summon annulus is inside the safety distance.
  s.step();
  assert.equal(s.pending.length, 3);
  for (const g of s.pending) {
    assert.ok(s.map.open(g.x, g.y, 20));
    assert.ok(s.map.entrance(g.x, g.y));
    assert.ok(g.arrive - s.tick >= 63);
  }
});

test("gate counts, including a single surviving brazier, agree with every score", () => {
  for (let seed = 0; seed < 24; seed++) {
    const s = Engine.create({ seed, difficulty: seed % 2 ? "torment" : "vigil" });
    for (let night = 1; night <= 10; night++) {
      s.omen = G.OMENS[(seed + night) % G.OMENS.length];
      s.lights = [0, 1, 2, 3].map((i) => i === seed % 4);
      const f = M.score(s, night),
        spec = G.waveSpec(night);
      assert.equal(f.tickets.length, spec.count + Number(!!spec.boss));
      assert.equal(f.busy.reduce((a, g) => a + g.total, 0) + f.breaches, f.tickets.length);
      assert.ok(f.tickets.every((t) => G.ENEMIES[t.type] && t.arrive % 15 === 0 && t.arrive - t.start >= 46));
      assert.equal(f.tickets.filter((t) => t.boss).length, +!!spec.boss);
      if (spec.boss) assert.equal(f.doors[f.first].boss, spec.boss);
      else assert.equal(f.watch.id, seed % 4);
      for (const g of f.doors) {
        assert.equal(g.total, f.tickets.filter((t) => !t.ring && t.edge === g.side).length);
      }
    }
  }
});

test("a ghost reroutes the east column exactly like a paid stake and either price can be reclaimed", () => {
  const s = base(),
    lanes = () => s.map.approaches()[1].map(({ x, y }) => [x, y]);
  const before = lanes();
  assert.ok(s.raise(11, 4));
  assert.equal(s.freeBarriers, 0);
  s.ashes = G.TERRAIN.barrierCost;
  const ghost = s.map.approaches({ c: 18, r: 8 })[1].map(({ x, y }) => [x, y]);
  assert.deepEqual(lanes(), before);
  assert.notDeepEqual(ghost, before);
  assert.ok(s.raise(18, 8));
  assert.equal(s.ashes, 0);
  assert.deepEqual(lanes(), ghost);
  assert.ok(s.reclaim(11, 4));
  assert.equal(s.freeBarriers, 1);
  assert.equal(s.reclaim(11, 4), false);
  const b = s.map.barriers[0];
  assert.ok(s.reclaim(18, 8));
  assert.equal(b.body, null);
  assert.equal(s.ashes, G.TERRAIN.barrierCost);
  assert.equal(s.reclaim(18, 8), false);
  assert.deepEqual(lanes(), before);
  assert.ok(s.raise(11, 4));
  s.begin();
  assert.equal(s.reclaim(11, 4), false);
  assert.equal(s.freeBarriers, 0);
});

test("only a visible, close tower strings a chain and moving one reconnects it", () => {
  const s = base(),
    t = s.towers[0];
  assert.ok(s.raise(11, 4));
  assert.equal(s.wires.length, 1);
  const tip = M.foot(11, 4);
  assert.equal(s.wires[0].source, t);
  assert.equal(M.distance(s.wires[0], tip), 0);
  assert.ok(s.place(t, 830, 300));
  assert.equal(s.wires.length, 0);
  assert.ok(s.place(t, 480, 260));
  assert.equal(s.wires.length, 1);
  const blocked = { x: 340, y: 180 };
  const wall = { c: 11, r: 7 };
  assert.equal(M.link(s.map, [blocked], wall), null);
  const closer = { x: 400, y: 300 };
  assert.equal(M.link(s.map, [t, closer], wall).source, t);
  assert.equal(M.link(s.map, [{ x: 350, y: 295 }, closer], wall).source, closer);
});

test("a chain catches each body once, slows it, wears down and breaks", () => {
  const s = base();
  assert.ok(s.raise(11, 4));
  const b = s.map.barriers[0];
  s.begin();
  s.player.fireCd = s.towers[0].cd = 100;
  const foe = dummy(s, "husk", { x: 470, y: 220 });
  assert.equal(s.stats.snares, 1);
  assert.equal(foe.maxHp - foe.hp, M.damage(1, s.towers[0]));
  assert.equal(foe.slowF, G.TERRAIN.chainSlow);
  ticks(s, 6);
  assert.equal(s.stats.snares, 1);
  assert.equal(b.hp, b.max - G.TERRAIN.chainWear);
  const count = Math.ceil(b.max / G.TERRAIN.chainWear);
  for (let i = 1; i <= count; i++) dummy(s, "husk", { x: 470, y: 220 });
  assert.equal(s.stats.snares, count);
  assert.equal(s.wires.length, 0);
  assert.equal(s.map.barriers.length, 0);
  assert.equal(b.body, null);
});

test("the high perch shoots over real cover, while the floor has to see its target", () => {
  const s = base(),
    t = s.towers[0],
    seat = s.map.seats[0];
  t.type = "spire";
  const target = { x: 450, y: 280 };
  assert.ok(s.map.blocked(seat.x, seat.y, target.x, target.y));
  assert.ok(s.place(t, seat.x, seat.y));
  assert.equal(C.towerLive(s, t).range, G.TOWERS.spire.range * G.TERRAIN.perchRange);
  assert.equal(C.towerLive(s, t).dmg, G.TOWERS.spire.dmg);
  s.begin();
  s.player.fireCd = 100;
  const e = dummy(s, "brute", target);
  assert.equal(s.bolts[0].stats.high, true);
  ticks(s, 22);
  assert.ok(e.hp < e.maxHp);
  assert.ok(s.stats.damage[G.CARD.spire.name] > 0);
  const low = base(),
    gun = low.towers[0];
  gun.type = "spire";
  assert.ok(low.place(gun, 330, 144));
  assert.equal(C.high(low, gun), false);
  assert.ok(low.map.blocked(gun.x, gun.y, target.x, target.y));
  low.begin();
  low.player.fireCd = 100;
  dummy(low, "brute", target);
  assert.equal(low.bolts.length, 0);
});

test("the flight preview, interception and real thief agree before interference", () => {
  const s = base(100, "torment");
  s.wave = 2;
  s.begin();
  s.player.fireCd = s.towers[0].cd = 100;
  s.player.invuln = 30;
  const watch = s.forecast.watch;
  const { path } = watch;
  assert.deepEqual(path.at(-1), G.WORLD.braziers[watch.id]);
  assert.equal(M.intercept({ x: path[5].x, y: path[5].y, dx: 1, dy: 0, length: 5 }, watch), true);
  const thief = dummy(s, "thief", path[0]);
  assert.ok(thief.armor);
  for (let i = 0; !thief.stealAt && i < 360; i++) {
    assert.ok(Math.min(...path.map((pt) => Math.hypot(pt.x - thief.x, pt.y - thief.y))) < 39);
    s.step();
  }
  assert.ok(thief.stealAt);
  assert.equal(thief.armor, false);
  assert.equal(thief.stealAt % G.BEAT, 0);
  assert.ok(thief.stealAt - s.tick >= G.BEAT * 4);
});

test("one chain cracks the lantern. A second snare cannot repeat the bonus", () => {
  const s = base(100, "torment");
  s.freeBarriers = 2;
  assert.ok(s.raise(11, 4));
  assert.ok(s.raise(12, 4));
  s.wave = 2;
  s.begin();
  s.player.fireCd = s.towers[0].cd = 100;
  const e = dummy(s, "thief", { x: 480, y: 220 });
  assert.equal(s.stats.snares, 2);
  assert.equal(e.armor, false);
  assert.equal(e.maxHp - e.hp, 2 * M.damage(3, s.towers[0]) + Math.round(e.maxHp / 3));
});

test("an armored thief shrugs off half a hit until a dash breaks the iron", () => {
  const s = base(100, "torment"),
    p = s.player;
  s.wave = 2;
  s.begin();
  p.fireCd = s.towers[0].cd = 100;
  const e = dummy(s, "thief", { x: p.x - 10, y: p.y });
  function hit() {
    s.bolts.push({ x: e.x, y: e.y, vx: 0, vy: 0, age: 0, hits: new Set(), type: "spire", stats: { dmg: 30 } });
    const before = e.hp;
    s.step();
    return before - e.hp;
  }
  assert.equal(hit(), 15);
  s.step({ dash: true, x: -1 });
  assert.equal(e.armor, false);
  assert.equal(hit(), 30);
});

test("the last fire ends a night even at full health, without handing out a dawn", () => {
  const s = base();
  s.lights = [true, false, false, false];
  s.begin();
  s.player.fireCd = s.towers[0].cd = 100;
  const e = dummy(s, "thief", s.forecast.watch);
  assert.ok(e.stealAt);
  e.stealAt = s.tick + 1;
  s.unspawned = 0;
  s.step();
  assert.equal(s.phase, "dying");
  assert.equal(s.player.hp, s.player.maxHp);
  assert.equal(s.stats.cause, "Last light");
  assert.equal(s.stats.nights.length, 0);
  assert.equal(s.stats.saves, 0);
  assert.equal(s.stats.stolen, 1);
  ticks(s, 260);
  assert.equal(s.phase, "over");
});

test("a stolen fire spoils a flawless night. Vigil rekindles one on the Abbot’s dawn", () => {
  for (const difficulty of ["vigil", "torment"]) {
    const s = base(100, difficulty);
    s.begin();
    s.player.fireCd = s.towers[0].cd = 100;
    const e = dummy(s, "thief", s.forecast.watch);
    e.stealAt = s.tick + 1;
    s.unspawned = 0;
    s.step();
    assert.equal(s.phase, "build");
    assert.equal(s.result.perfect, false);
    assert.ok(s.result.stolen);
    assert.equal(s.lights.filter(Boolean).length, 3);
    s.wave = 4;
    s.freePacks = 0;
    s.choices = [];
    s.begin();
    s.unspawned = 0;
    s.step();
    assert.equal(s.lights.filter(Boolean).length, difficulty === "vigil" ? 4 : 3);
    assert.equal(s.freeBarriers, 1);
  }
});

const Ritual = require("../ritual.js");
function peal() {
  const s = base();
  s.wave = 4;
  s.begin();
  s.towers[0].cd = s.player.fireCd = 100;
  const boss = dummy(s, "abbot", { x: 500, y: 145 }, { boss: true });
  boss.castCd = 0;
  s.step();
  assert.equal(s.peal.due % G.BEAT, 0);
  assert.ok(s.peal.due - s.tick >= 87);
  assert.equal(Ritual.sheltered(s), false);
  assert.equal(s.peal.passed, false);
  return s;
}
test("the funeral wave leaves a fixed origin and passes the knight exactly once", () => {
  const s = peal(),
    { x, y } = s.peal;
  const before = Ritual.arrival(s);
  ticks(s, 15);
  assert.deepEqual([s.peal.x, s.peal.y], [x, y]);
  assert.ok(Math.abs(Ritual.arrival(s) - before + 0.25) < 0.01);
  const toGo = Math.ceil(Ritual.arrival(s) * 60);
  ticks(s, toGo - 1);
  assert.equal(s.stats.hits, 0);
  s.step();
  assert.equal(s.stats.received["Funeral wave"], 18);
  assert.ok(s.peal.passed);
  assert.equal(Ritual.arrival(s), Infinity);
  ticks(s, 45);
  assert.equal(s.stats.received["Funeral wave"], 18);
});
test("the warning shadow tracks a barricade built during the wind-up", () => {
  const s = peal();
  const lit = s.map.exposed(s.peal);
  assert.ok(s.raise(12, 7));
  assert.equal(Ritual.sheltered(s), true);
  assert.notDeepEqual(s.map.exposed(s.peal), lit);
  ticks(s, Math.ceil(Ritual.arrival(s) * 60) + 1);
  assert.equal(s.stats.shelters, 1);
  assert.equal(s.stats.hits, 0);
  assert.ok(s.peal.passed);
});
test("a dash into an approaching wave counters it once", () => {
  const s = peal();
  ticks(s, Math.floor(Ritual.arrival(s) * 60) - 6);
  s.step({ dash: true, y: -1 });
  ticks(s, 9);
  assert.equal(s.stats.counters, 1);
  assert.equal(s.stats.hits, 0);
  assert.ok(s.peal.passed);
});
test("killing the caster cancels an ongoing funeral wave", () => {
  const s = peal();
  const { x, y } = s.boss;
  s.blasts.push({ x, y, kind: "ember", duration: 0.01, t: 0.01, r: 40, dmg: 1, splash: 1e6 });
  s.step();
  assert.equal(s.boss, null);
  assert.equal(s.peal, null);
});

test("the aiming readout tells a central lane from the thief’s flank and a Font aura", () => {
  const s = base(100, "torment");
  const read = (type, space) => {
    const t = { type, rarityIdx: 0, level: 1, ...space };
    return M.survey(s, t, C.towerLive(s, t));
  };
  const right = read("pyre", s.map.seats[1]),
    left = read("pyre", s.map.seats[3]);
  assert.ok(right.thief);
  assert.deepEqual(
    right.lanes.map((g) => g.name),
    ["East", "South"],
  );
  assert.equal(left.thief, false);
  assert.deepEqual(
    left.lanes.map((g) => g.name),
    ["South"],
  );
  assert.equal(read("font", { x: 480, y: 320 }).haste, 1);
  assert.equal(read("font", { x: 240, y: 410 }).haste, 0);
});

test("Raise the Ramparts repairs standing barricades and grants two additional placements", () => {
  const s = base();
  assert.ok(s.raise(11, 4));
  const b = s.map.barriers[0];
  b.hp = 6;
  s.freeBarriers = 1;
  s.choices = ["stones"];
  assert.ok(s.takeReward("stones"));
  assert.equal(b.hp, b.max);
  assert.equal(s.freeBarriers, 3);
  assert.equal(s.takeReward("stones"), false);
  assert.equal(s.freeBarriers, 3);
});

test("a tactical builder and fighter can play using only public orders and the visible forecast", () => {
  const T = require("../tools/tactician.js");
  const s = Engine.create({ seed: 100, difficulty: "torment" });
  const ctl = T.create(),
    orders = [];
  const act = (cmd, ...args) => {
    orders.push(cmd);
    assert.ok(s[cmd](...args));
  };
  Object.defineProperty(s.forecast, "tickets", {
    get() {
      throw Error("Peeked at the schedule");
    },
  });
  ctl.build(s, act);
  assert.deepEqual(orders, ["openPack", "takeCard", "place", "raise", "begin"]);
  assert.equal(s.wires.length, 1);
  Object.defineProperty(s.forecast, "tickets", {
    get() {
      throw Error("Peeked at the schedule");
    },
  });
  let input;
  for (let i = 0; i < 1300 && s.phase === "wave"; i++) {
    if (i % ctl.interval === 0) {
      input = ctl.steer(s);
      assert.ok([-1, 0, 1].includes(input.x) && [-1, 0, 1].includes(input.y));
      if (input.aim) assert.ok(s.enemies.some((e) => !e.hiddenNow && e.x === input.aim.x && e.y === input.aim.y));
    }
    s.step(input);
    input.dash = input.knell = false;
  }
  assert.ok(s.stats.snares > 0);
  assert.ok(s.stats.dashes > 0);
  assert.ok(s.stats.knells > 0);
  assert.throws(() => T.create({ weights: [1, 1] }), /16/);
  assert.throws(() => T.create({ weights: Array(16).fill(NaN) }), /16/);
});
