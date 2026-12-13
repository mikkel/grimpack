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
