"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../road/witness.js");
const J = require("../road/pilgrimage.js");
const { play } = require("../tools/road/study.js");

function end(w) {
  while (w.game.phase === "wave" || w.game.phase === "dying") w.step();
  return w.game;
}
function result(gen) {
  let r;
  do r = gen.next();
  while (!r.done);
  return r.value;
}
function summary(s) {
  return JSON.parse(
    JSON.stringify([s.wave, s.phase, s.tick, s.kills, s.stats, s.lights, J.trace(s.road), s.collection]),
  );
}

test("links encode only legal fork and placement choices", () => {
  const o = W.settings({ seed: 0, mode: "torment", way: "..1..", posts: "03100" });
  assert.deepEqual(o, { seed: 0, mode: "torment", way: "..1", posts: "031" });
  assert.deepEqual(W.settings({ seed: 2 ** 32, mode: "hunt", way: "0<a", posts: "0234000" }), W.settings());
  assert.deepEqual(W.change(o, 7, "way", 2).way, "..1.2");
  assert.equal(W.change(o, 10, "posts", 3).posts, "0310000003");
  assert.throws(() => W.change(o, 5, "way", 0));
  assert.throws(() => W.change(o, 7, "way", 4));
  const sites = J.graph(100);
  const walk = (track) => {
    if (track.length === 10) return [J.trace({ track, sites })];
    const from = sites[track.length - 1].find((v) => v.id === track.at(-1).id);
    return from.exits.flatMap((i) =>
      (from.exits.length === 2 ? [false, true] : [false]).flatMap((called) =>
        walk([...track, { id: sites[track.length][i].id, called }]),
      ),
    );
  };
  assert.equal(new Set(walk([{ id: "1.0" }])).size, 4 ** 7);
});
test("a spectator replay matches the study and can retake the same dawn", () => {
  const w = W.create({ seed: 100 });
  const states = [];
  do {
    const s = end(w);
    states.push(summary(s));
  } while (w.next());
  assert.ok(w.ended());
  assert.equal(w.game.phase, "win");
  const observed = w.game;
  const a = play({ seed: 100, profile: "double", route: "counsel", diff: "vigil" });
  assert.deepEqual(
    [a.kills, a.lost, a.hits, a.cards],
    [observed.kills, observed.stats.stolen, observed.stats.hits, observed.collection.map((c) => c.id)],
  );
  assert.equal(w.jump(9), 9);
  const original = w.dawn,
    placement = w.view.post,
    path = w.view.pick;
  assert.equal(w.view.night, 9);
  const options = w.options;
  assert.deepEqual(summary(end(w)), states[8]);
  const compare = result(W.trial(original, options, "way", path));
  assert.equal(compare.end, 10);
  assert.equal(compare.cleared, true);
  assert.equal(compare.kills, observed.kills - states[7][3]);
  assert.equal(compare.track, J.trace(observed.road));
  const other = (path + 1) % 4;
  w.revise("way", other);
  assert.equal(w.view.pick, other);
  assert.equal(w.jump(10), 9);
  const committed = w.view.plan.forecast;
  w.revise("posts", 3);
  assert.equal(w.view.post, 3);
  assert.deepEqual(w.view.plan.forecast, committed);
  assert.equal(w.dawn, original);
  w.revise("posts", placement);
  w.revise("way", path);
  assert.deepEqual(summary(end(w)), states[8]);
  assert.ok(w.next());
  assert.deepEqual(summary(end(w)), states[9]);
});

test("travellers see equipment, companies and the map, never the cards they might draw", () => {
  const Fates = require("../road/fates.js");
  const w = W.create({ seed: 100, mode: "torment" });
  const s = end(w);
  const menu = s.road.offers.flatMap((o) => [o, o.early]);
  assert.equal(menu.length, 4);
  const values = menu.map((o) => Fates.features(s, o));
  const before = s.checkpoint();
  assert.equal(
    Fates.compare(s, [menu[0]], () => []),
    null,
  );
  const see = [];
  const scratch = new Float64Array(11);
  const comparison = Fates.compare(s, s.road.offers, (x) => {
    see.push(x);
    scratch[0] = [0.3, 0.15, 0.48, 0.1][see.length - 1];
    scratch[4] = [0.31, 0.13, 0, 0.2][see.length - 1];
    return scratch;
  });
  assert.equal(see.length, 4);
  assert.equal(comparison.best, menu[3]);
  assert.equal(comparison.tonight, menu[2]);
  assert.ok(see.every((x) => x.length === 166 && x.every(Number.isFinite)));
  for (let j = 38; j < 166; j++) assert.ok(Math.abs(see.reduce((v, x) => v + x[j], 0)) < 1e-10);
  assert.ok(Math.abs(comparison.rows.reduce((v, r) => v + r.cost, 0)) < 1e-10);
  assert.equal(s.checkpoint(), before);
  assert.equal(new Set(values.map((r) => r.join(","))).size, 4);
  const fog = { ...s, seed: 293, hunt: null, step: null, pack: [{ id: "seal" }], input: { x: 3 }, enemies: [] };
  for (const [i, o] of menu.entries()) {
    assert.ok(values[i].every(Number.isFinite));
    const board = { ...o, score: 15, proposal: 3, strategy: {}, features: null, prediction: null };
    assert.deepEqual(values[i], Fates.features(fog, board));
    assert.deepEqual(Fates.prepare(s, o), Fates.prepare(fog, { ...board, prediction: o.prediction }));
    assert.deepEqual(see[i].slice(0, 38), values[i].slice(0, 38));
    // Company, terrain, follow-on destinations and the extra values
    // are all measured against this fork. Only the first 38 are shared.
    const offset = (j) => values[i][j] - values.reduce((a, row) => a + row[j] / 4, 0);
    for (let j = 38; j < 137; j++) assert.ok(Math.abs(see[i][j] - offset(j)) < 1e-10);
    const price = menu.map((p) => Number(Fates.cost(s, p, 2).toFixed(4)));
    assert.ok(Math.abs(see[i][137] + 0.72 * (price[i] - price.reduce((a, b) => a + b / 4, 0))) < 1e-10);
    assert.ok(Math.abs(see[i][141] - 1.45 * offset(38)) < 1e-10);
  }
});
test("paired analysis attributes either kind of choice and preserves ties", () => {
  const { report } = require("../tools/road/fork-report.js");
  const make = (seed, win) => ({
    seed,
    diff: "vigil",
    route: "counsel",
    profile: "reader",
    won: win[0],
    forks: [
      {
        night: 2,
        hp: 58 + seed,
        chosen: 0,
        menu: [0, 1, 2, 3].map((j) => ({
          site: { id: "2." + (j >> 1) },
          index: j >> 1,
          tile: j >> 1,
          gift: j % 2 ? null : "coin",
          called: !!(j % 2),
        })),
        cases: win.map((cleared, i) => ({
          cleared,
          first: true,
          boss: 10 - i,
          fires: +!cleared,
          blows: i * 10,
        })),
      },
    ],
  });
  const result = report([make(1, [false, true, true, false]), make(2, [true, true, true, true])]);
  assert.equal(result.site.forks, 2);
  assert.equal(result.site.mix, 1);
  assert.equal(result.site.strictReversals, 1);
  assert.equal(result.site.onlyOneClear, 0);
  assert.deepEqual(result.site.survivalPatterns, { "0110": 1, 1111: 1 });
  assert.equal(result.site.clearsWithTonightHealth, 0);
  assert.equal(result.guidance, undefined);
  const tracked = make(57, [false, true, true, false]);
  tracked.profile = "double";
  tracked.forks[0].advice = { tonight: 1, climb: 0 };
  tracked.forks[0].cases.forEach((t, i) => Object.assign(t, { min: 20, hp: 30, stolen: i === 0 ? 1 : 0 }));
  const g = report([tracked]).guidance;
  assert.equal(g.different, 1);
  assert.equal(g.tonightOnly, 1);
  assert.equal(g.differences.damageVsUniform, -5);
  assert.equal(g.differences.bossClearVsTonight, -1);
  assert.equal(g.examples.crossover.tonight, 2);
  assert.equal(g.examples.crossover.climb, 0);
  assert.deepEqual(
    g.examples.missed.rows.map((r) => r.damage),
    [0, 20, 10, 30],
  );
  assert.deepEqual(
    g.examples.crossover.rows.map((r) => r.early),
    [false, false, true, true],
  );
  const pivot = make(1, [true, true, false, false]);
  pivot.forks[0].cases.forEach((t, i) =>
    Object.assign(t, { firstOut: [70, 75, 45, 85][i], hp: [50, 60, 0, 0][i], fires: i % 2 }),
  );
  const market = report([pivot]).site;
  assert.equal(market.clearCostsTenHealthTonight, 1);
  assert.equal(market.fewestTheftsCostsTenHealth, 1);
  pivot.forks[0].cases[0].hp = 60;
  pivot.forks[0].cases[0].firstOut = 85;
  const ties = report([pivot]).site;
  assert.equal(ties.clearCostsTenHealthTonight, 0);
  assert.equal(ties.fewestTheftsCostsTenHealth, 0);
  assert.equal(result.site.bellChanges, 1);
  assert.equal(result.site.siteChanges, 1);
  assert.equal(result.site.chosen, 1);
  assert.equal(result.site.uniform, 1.5);
  assert.equal(result.bell.pairs, 4);
  assert.equal(result.bell.onlyRing, 1);
  assert.equal(result.bell.onlyGift, 1);
  assert.equal(result.bell.ringMinusGiftBlows, 10);
  assert.equal(result.bell.ringMinusGiftBossDamage, -1);
  assert.equal(result.byHealth.below60.site.mix, 1);
  assert.equal(result.byHealth.atLeast60.site.mix, 0);
  assert.equal(result.byTiming.nights2to3.bell.ringMinusGift.throughBoss, 0);
  assert.equal(result.byGift.coin.sampledCampaigns, 2);
  // The two opposite flips are on one seed. No resampling of whole
  // campaigns can ever separate them, even in the gift breakdown.
  assert.deepEqual(result.byGift.coin.bootstrap95.throughBoss, [0, 0]);
  assert.deepEqual(result.byGift.coin.bootstrap95.bossDamageIfBothReach, [-1, -1]);
});

test("a fork inherits the player's actual costs and admits a separate human takeover", () => {
  const w = W.create({ seed: 102, mode: "vigil" });
  const s = end(w);
  assert.equal(s.phase, "road");
  // A measured expense on this run. The fork must preserve it.
  s.player.hp = Math.max(1, s.player.hp - 14);
  s.ashes += 6;
  const stored = s.checkpoint();
  const saved = W.remember(s, s.road.offers[1].early);
  assert.equal(saved.night, 2);
  assert.equal(saved.index, 3);
  assert.equal(saved.dawn, stored);
  assert.equal(W.remember(s, {}), undefined);
  const a = W.rehearse(saved.dawn, saved.index);
  assert.equal(a.game.wave, 2);
  assert.ok(a.watching);
  assert.equal(a.game.player.hp, s.player.hp);
  assert.equal(a.game.map.name, saved.site);
  assert.equal(a.game.road.current.gift, null);
  assert.equal(a.game.road.current.band.length, 2);
  const other = W.rehearse(saved.dawn, 0);
  assert.notEqual(other.game.map.name, saved.site);
  assert.ok(other.game.road.current.gift);
  assert.equal(other.game.road.shadows.length, 1);
  assert.equal(other.result, undefined);
  assert.ok(other.takeOver());
  assert.equal(other.takeOver(), false);
  const x = other.game.player.x;
  for (let i = 0; i < 7; i++) other.step({ x: 1, y: 0 });
  assert.ok(other.game.player.x > x);
  while (a.game.phase === "wave") a.step();
  const roll = W.trial(saved.dawn, {}, "way", saved.index);
  let first;
  while (!first) {
    const { value, done } = roll.next();
    assert.ok(!done);
    first = value.first;
  }
  assert.ok(a.result.watching);
  assert.equal(a.result.cleared, first.cleared);
  assert.equal(a.result.hurt, first.hurt);
  assert.equal(a.result.loss, first.loss);
  assert.equal(a.takeOver(), false);
  assert.equal(s.checkpoint(), stored);
});

test("Hold position keeps all returning towers on their actual arrival posts", () => {
  const Engine = require("../engine.js");
  const w = W.create({ seed: 100, posts: "111" });
  end(w);
  assert.ok(w.next());
  const sites = (s) => s.towers.map(({ type, x, y }) => ({ type, x, y }));
  const transit = Engine.create({ checkpoint: w.dawn });
  assert.equal(transit.phase, "road");
  const chosen = w.view.plan;
  assert.ok(transit.travel(chosen.site.id, !!chosen.called));
  const here = sites(transit);
  assert.ok(here.length);
  const draft = w.view.draft;
  const home = new Map(here.map((t) => [t.type, t]));
  // Restoring the same dawn also checks that the other three
  // priorities leave drafting and the locked doors alone.
  for (const post of [1, 2, 3, 0, 1]) {
    w.revise("posts", post);
    assert.equal(w.view.post, post);
    assert.equal(w.view.plan.site.id, chosen.site.id);
    assert.ok(w.view.plan.forecast.tickets.length);
    assert.deepEqual(w.view.plan.forecast.tickets, chosen.forecast.tickets);
    assert.deepEqual(w.view.draft, draft);
    const returned = sites(w.game).filter((t) => home.has(t.type));
    const moved = returned.filter(({ type, x, y }) => {
      const start = home.get(type);
      return start.x !== x || start.y !== y;
    });
    if (post === 1) assert.deepEqual(returned, here);
    assert.deepEqual(w.view.moved.map(({ type }) => type).sort(), moved.map(({ type }) => type).sort());
  }
});

test("a playable spectator link reproduces live bodies and shots without an imported save", () => {
  const E = require("../road/echo.js");
  const options = { seed: 100, mode: "vigil", way: "3", posts: "31" };
  const reach = (night) => [...W.batch({ key: "reach", indices: [night], options })];
  assert.throws(() => reach(0));
  assert.throws(() => reach(11));
  const w = W.create(options);
  const s = end(w);
  assert.ok(w.next());
  const path = reach(2);
  assert.equal(path[0].progress.night, 1);
  const { dawn } = path.at(-1).result;
  assert.equal(w.dawn, dawn);
  const memory = result(W.recording(dawn, options, E.remember));
  const position = (game) => ({
    journal: summary(game),
    actor: [game.player.x, game.player.y, game.player.hp],
    towers: game.towers.map((t) => [t.type, t.level, t.x, t.y]),
    foes: game.enemies.map((e) => [e.x, e.y, e.hp]),
    threats: game.ebolts.map((b) => [b.x, b.y]),
  });
  let sounds = 0;
  for (const t of [0, 405, memory.rewind]) {
    const attempt = memory.tryAgain(null, () => sounds++, t);
    while (!attempt.ready) attempt.seek(19);
    while (s.tick < t && s.phase === "wave") w.step();
    assert.equal(attempt.game.tick, t);
    assert.deepEqual(position(attempt.game), position(s));
  }
  assert.equal(sounds, 0);
  assert.equal(memory.previous, undefined);
  end(w);
  assert.equal(memory.first.ticks, s.tick);
  assert.equal(memory.first.hp, Math.ceil(s.player.hp));
});
