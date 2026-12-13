"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const Engine = require("../engine.js");
const Player = require("../tools/road/player.js");
const Forecast = require("../road/prospect.js");

test("the map maker can try visible defenses without opening a pack or spending a move", () => {
  const s = Engine.create({ seed: 100, campaign: true });
  function rehearse(plan) {
    const save = s.checkpoint();
    const publicState = { ...s };
    for (const key of ["pack", "pending", "hand", "enemies", "stats", "seed", "random"]) {
      Object.defineProperty(publicState, key, {
        get() {
          throw Error("Private " + key);
        },
      });
    }
    const layouts = {};
    const data = Forecast.rehearse(publicState, plan, Engine.planTowers, (view, approach) => {
      const towers = view.towers;
      assert.equal(towers.length, s.towers.length || 1);
      assert.equal(view.map, plan.map);
      assert.equal(view.forecast, plan.forecast);
      for (const t of towers) {
        assert.ok(!s.towers.includes(t));
        assert.equal(view.towerError(t, t.x, t.y), "");
      }
      layouts[approach] = towers.map(({ x, y }) => [x, y]);
    });
    assert.deepEqual(Object.keys(layouts), ["carry", "volley", "guard"]);
    if (s.towers.length) assert.deepEqual(layouts.carry, Engine.planTowers(s, plan).normal);
    assert.equal(data.length, 159);
    assert.ok(data.every(Number.isFinite));
    assert.deepEqual(data, Forecast.rehearse(s, plan, Engine.planTowers));
    assert.equal(s.checkpoint(), save);
    return data;
  }
  rehearse(s.road.current);
  assert.equal(s.towers.length, 0);
  const pilot = Player.create("reader");
  pilot.build(s);
  let command;
  while (s.phase === "wave" && s.tick < 10000) {
    if (s.tick % pilot.interval === 0) command = pilot.steer(s);
    s.step(command);
    command.dash = command.knell = false;
  }
  assert.equal(s.phase, "road");
  const opportunities = s.road.offers.map(rehearse);
  assert.notDeepEqual(opportunities[0], opportunities[1]);
});

test("The guard and crowd share a rehearsal up to the first change, then rescore the remaining towers", () => {
  const Council = require("../road/council.js");
  const Team = require("../road/garrison.js");
  const { advise } = Council,
    { positions } = Team;
  const towers = [10, 20, 30, 40].map((x) => ({ x, y: 10 }));
  const lay = () => {
    const view = { towers: towers.map((t) => ({ ...t })) };
    return { view, reset: () => view.towers.forEach((t, i) => Object.assign(t, towers[i])) };
  };
  const calls = [];
  try {
    Team.positions = (s) => s.towers.map((t) => t.x);
    for (const first of [0, 1, 2, 3, 4]) {
      calls.length = 0;
      Council.advise = (s, t) => {
        const i = s.towers.indexOf(t);
        calls.push(i);
        // The next legal position depends on the tower placed before it.
        const x = i ? s.towers[i - 1].x + 1 : 1;
        const row = [{ x, y: 1 }];
        if (i === first) row.push({ x: x + 6, y: 1 });
        return row;
      };
      const boards = Forecast.rehearse({ map: { circle: { x: 0, y: 0 } }, towers }, {}, lay);
      assert.deepEqual(calls, [0, 1, 2, 3, ...[0, 1, 2, 3].filter((i) => i > first)]);
      assert.deepEqual(boards, [
        10,
        20,
        30,
        40,
        1,
        2,
        3,
        4,
        ...[1, 2, 3, 4].map((x, i) => (i >= first ? x + 6 : x)),
      ]);
    }
  } finally {
    Council.advise = advise;
    Team.positions = positions;
  }
});
