"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const Engine = require("../engine.js");
const Garrison = require("../road/garrison.js");
const Scout = require("../road/measure.js");
const Player = require("../tools/road/player.js");
const Cards = require("../cards.js");
const March = require("../procession.js");
const game = () => Engine.create({ seed: 100, campaign: true });
function arranged() {
  const s = game();
  assert(s.openPack());
  assert(s.takeCard(0));
  const shot = s.hand[0];
  const group = Scout.scan(s, shot);
  assert(group.apply());
  const font = { type: "font", level: 1, rarityIdx: 0 };
  s.hand.push(font);
  const healer = Scout.scan(s, font);
  assert(healer.apply());
  return { s, shot, font };
}
test("a formation is a view of this dawn, even with unseen foes and an unfamiliar controller", () => {
  const { s } = arranged();
  const x = Garrison.features(s);
  assert.equal(x.length, 89);
  assert(x.every(Number.isFinite));
  const blind = { ...s };
  for (const key of ["seed", "random", "bolts", "enemies", "stats", "pending", "aim"])
    Object.defineProperty(blind, key, {
      get: () => {
        throw Error("private " + key);
      },
    });
  assert.deepEqual(Garrison.features(blind), x);
  assert.equal(
    Garrison.compare(s, {}, [], () => []),
    null,
  );
});
test("a fountain can change a neighbor's firing rate. A comparison never moves the live tower", () => {
  const { s, shot, font } = arranged();
  const start = [shot.x, shot.y, font.x, font.y, Cards.towerLive(s, shot).rate];
  const board = Scout.scan(s, font);
  const best = board.rows.find((r) => r.values[0] === 1);
  const far = board.rows.find((r) => r.values[0] === 0);
  assert(best && far);
  const xs = [];
  const mock = (x) => {
    xs.push(x);
    return [-x[39], 0, 0, 0, 0, 0, 0, 0];
  };
  const result = Garrison.compare(s, font, [far, best], mock);
  assert.strictEqual(result.best.site, best);
  assert.equal(result.best.light, 1);
  assert.deepEqual(xs[0].slice(0, 36), xs[1].slice(0, 36));
  assert(xs[1][39] > xs[0][39]);
  assert.deepEqual([shot.x, shot.y, font.x, font.y, Cards.towerLive(s, shot).rate], start);
  const team = Scout.scan(s, font, (p) => p, mock);
  assert(team.company);
  assert(team.company.light.size <= 18);
  assert.equal(team.best.length, 4);
  assert.equal(team.company.best.values[0], 1);
  assert.equal(team.ratio(team.best[3], 3), 1);
  for (const r of team.rows) {
    const light = team.ratio(r, 3);
    assert(light >= 0 && light <= 1);
  }
  assert(team.select(team.best[3]));
  assert(team.apply());
  assert.equal(Cards.towerLive(s, shot).rate, Cards.towerLive(team.view, team.view.towers[0]).rate);
});
test("simulated posts use the same stakes and thief path as the committed defense", () => {
  const s = game();
  let checked = 0;
  Player.create("reader").build(s, (key, ...args) => {
    if (key === "begin") {
      const x = Garrison.features(s);
      const chains = March.links(s.map, s.towers);
      assert.equal(4 * x[80], chains.length);
      assert.equal(x[82], +chains.some((o) => March.intercept(o, s.forecast.watch)));
      const stamp = s.checkpoint();
      assert.equal(
        Garrison.reconsider(s, () => new Float32Array(14), 0),
        undefined,
      );
      assert.equal(s.checkpoint(), stamp);
      checked++;
    }
    assert.ok(s[key](...args));
  });
  assert.equal(checked, 1);
  assert.equal(
    Garrison.reconsider(s, () => []),
    undefined,
  );
});
test("the Double must pay for and physically place its last move before combat", () => {
  const s = game();
  const calls = [];
  const reconsider = (state) => {
    const tower = state.towers[0];
    const board = Scout.scan(state, tower);
    const site = board.rows.find((p) => Math.hypot(p.x - tower.x, p.y - tower.y) > 100);
    assert.equal(state.towerError(tower, site.x, site.y), "");
    return { tower, site };
  };
  Player.create("reader", "read", { reconsider }).build(s, (key, ...args) => {
    calls.push([key, ...args]);
    assert(s[key](...args));
  });
  assert.equal(calls.at(-1)[0], "begin");
  const [kind, t, x, y] = calls.at(-2);
  assert.equal(kind, "place");
  assert.equal(t, s.towers[0]);
  assert.equal(t.x, x);
  assert.equal(t.y, y);
  assert.equal(s.phase, "wave");
});

test("Team shows what the whole line gains and passes over positions worse on every reading", () => {
  const { s, shot } = arranged();
  const before = s.checkpoint();
  const count = March.links(s.map, s.towers).length;
  // Deliberately favor the least productive position. The visible
  // readings still rule out a strictly dominated recommendation.
  const preferLess = (x) => [x[40], 0, 0, 0, 0, 0, 0, 0];
  const board = Scout.scan(s, shot, (p) => p, preferLess);
  const result = Garrison.compare(s, shot, board.rows, preferLess);
  const best = result.best;
  assert.equal(best.outclassed, false);
  assert.ok(result.rows.some((p) => p.outclassed));
  for (const p of result.rows) {
    if (p.outclassed) assert.equal(p.light, 0);
    assert.ok(p.stats.some((v, i) => v < best.stats[i]) || p.stats.every((v, i) => v === best.stats[i]));
  }
  const group = board.company;
  assert.equal(group.team(board.origin).chains, count);
  for (const p of [group.best, board.origin, board.rows.find((o) => !group.light.has(o))]) {
    assert.ok(board.select(p));
    const team = group.team(p);
    const values = Garrison.features(board.view);
    assert.equal(team.damage, 4 * 52 * values[40]);
    assert.equal(team.reach, 100 * values[70]);
    assert.equal(team.lanes, 100 * values[56]);
    assert.equal(team.catches, 3 * values[81]);
    assert.strictEqual(team, group.team(p));
  }
  assert.equal(s.checkpoint(), before);
});

test("A stationary order disallows a final redeployment", () => {
  const s = game();
  Player.create("reader", "read", {
    stationary: true,
    reconsider() {
      assert.fail("A locked deployment reached the team adjustment");
    },
  }).build(s);
  assert.equal(s.phase, "wave");
});
