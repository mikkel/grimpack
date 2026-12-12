"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");
const M = require("../procession.js");
const G = require("../balance.js");
const T = require("../tracking.js");
const H = require("../hunt.js");
const D = require("../hunt/duel.js");
const model = require("../hunt-tracker.js");
const players = require("../docs/run-reports/v22-players.json");
const audit = require("../tools/hunt-study.js");
const floor = () => ({ open: () => true, blocked: () => false, fog: () => false, route: (_, b) => [b] });
const foe = (id, x, y, type = "husk") => ({ id, x, y, type, r: 16, born: 0, speed: 100, flank: id % 2 ? 1 : -1 });
const weights = (obj = {}) => H.names.map((k) => obj[k] ?? 0);
function pack(level = "torment", prefs = {}, map = floor(), predict = true) {
  const p = H.create(map, level, weights(prefs), predict);
  p.begin(7);
  return p;
}

test("new runs hunt by default, with explicit control games and no unknown policies", () => {
  assert.equal(E.create().horde, "hunt");
  assert.equal(E.create({ horde: "classic" }).hunt, null);
  assert.throws(() => E.create({ horde: "other" }), /Unknown horde/);
  assert.equal(H.names.length, new Set(H.names).size);
  for (const bad of [[], [0], weights({ lead: 2 }), weights({ lead: NaN }), weights({ lead: "1" })])
    assert.throws(() => E.create({ monsterWeights: bad }), /monster preferences/);
  assert.deepEqual(require("../hunt/knight.js"), players.finalists.particle);
  assert.equal(players.names.particle, "particle6");
  assert.notDeepEqual(players.finalists.uniform, players.finalists.particle);
});

test("doors, elite identities, warning durations and emergence slots survive changes in rank order", () => {
  let reordered = 0;
  for (const difficulty of ["vigil", "torment"])
    for (let seed = 1; seed <= 8; seed++) {
      const a = E.create({ seed, difficulty, horde: "classic" }),
        b = E.create({ seed, difficulty, monsterWeights: weights({ choir: 1, elite: 0.75 }) });
      for (let night = 1; night <= 10; night++) {
        const before = M.score(a, night),
          after = M.score(b, night);
        assert.deepEqual(after.watch, before.watch);
        assert.deepEqual(after.doors, before.doors);
        const troops = (group) => group.tickets.map((t) => [t.ring ? "inside" : t.edge, t.type, !!t.elite]).sort();
        const slots = (group) => group.tickets.map(({ type, elite, ...slot }) => slot);
        assert.deepEqual(troops(before), troops(after));
        assert.deepEqual(slots(before), slots(after));
        reordered += +after.tickets.some((t, i) => t.type !== before.tickets[i].type);
        assert.deepEqual(M.score(b, night), after);
      }
    }
  assert.ok(reordered > 0);
});

test("both forecasts use previous observations, and Vigil grants an extra reaction window", () => {
  for (const mode of ["torment", "vigil"]) {
    const a = pack(mode),
      b = pack(mode);
    const foes = [foe(2, 312, 294)];
    const lag = mode === "torment" ? 10 : 20;
    for (const p of [a, b]) {
      for (let i = 0; i < lag; i += 10) {
        p.observe(i, 435, 302, foes, null, false);
        assert.equal(p.forecast, null);
      }
    }
    a.observe(lag, 410, 308, foes, null, false);
    b.observe(lag, 460, 294, foes, null, false);
    assert.deepEqual(a.forecast, b.forecast);
    assert.equal(a.forecast.at, 0);
    assert.ok(Number.isFinite(a.forecast.x + a.forecast.y));
    assert.equal(a.counts.forecasts, 1);
  }
});

test("fog, broken sight and thieves alone prevent tracking, then reacquisition starts fresh", () => {
  const map = floor(),
    p = pack("torment", {}, map),
    foes = [foe(1, 290, 300)];
  for (const tick of [0, 10, 20]) p.observe(tick, 410 + tick, 295, foes);
  assert.ok(p.forecast && foes[0].order);
  map.fog = () => true;
  p.observe(21, 435, 300, foes);
  assert.equal(foes[0].order, null);
  assert.equal(p.forecast, null);
  map.fog = () => false;
  p.observe(30, 436, 300, foes);
  assert.equal(p.forecast, null);
  p.observe(40, 442, 302, foes);
  assert.equal(p.forecast.at, 30);
  map.blocked = () => true;
  p.observe(50, 442, 301, foes);
  assert.equal(p.forecast, null);
  map.blocked = () => false;
  for (const tick of [60, 70]) p.observe(tick, 441, 302, [foe(2, 455, 290, "thief")]);
  assert.equal(p.forecast, null);
  assert.equal(p.grasp(1), null);
  assert.equal(p.line(foes[0], 1.678, 0.5), 1.678);
});

test("the packed network produces finite displacements even without a velocity history", () => {
  const sensor = T.create(floor()),
    predict = T.predictor(model);
  const actor = foe(1, 319, 321);
  Object.defineProperty(actor, "target", {
    get() {
      throw Error("leaked target");
    },
  });
  const f = sensor.sample(0, 400, 334, [actor], null);
  const v = predict(f.features);
  assert.equal(f.features.length, 64);
  assert.ok(f.features.every(Number.isFinite));
  assert.equal(v.length, 6);
  assert.ok(v.every(Number.isFinite));
  assert.throws(() => predict(f.features.slice(1)), /shape/);
  const p = pack("torment", {}, floor(), false);
  for (const tick of [0, 10, 20]) p.observe(tick, 430 + tick, 300, [actor]);
  assert.equal(p.counts.forecasts, 0);
  assert.equal(p.forecast, null);
  assert.ok(actor.order, "ablation keeps the pack's other tactics");
});

test("a pack keeps a chaser, fans out in opposite directions and screens a threatened fire", () => {
  const members = [foe(1, 355, 310), foe(2, 325, 340), foe(3, 280, 260), foe(4, 260, 334)];
  const p = pack("torment", { flank: 1, screen: 1, width: 1, scatter: -1 });
  for (const t of [0, 10, 20]) p.observe(t, 445 + t, 300, members, null, false);
  assert.equal(members[0].order.role, "close");
  const wings = members.filter((e) => e.order.role === "cut");
  assert.equal(wings.length, 2);
  assert.equal(wings[0].order.sign, -wings[1].order.sign);
  p.observe(30, 480, 300, members, { x: 800, y: 300 }, false);
  assert.equal(members.filter((e) => e.order.role === "guard").length, 2);
  p.observe(40, 490, 300, members, null, true);
  for (const e of members) {
    assert.equal(e.order.role, "close");
    assert.equal(p.steer(e, 0.3, 140, true), 0.3);
  }
});

test("the second wind-up can wait only once and the committed angle never homes", () => {
  const p = pack("torment", { timing: 1, discipline: 1 });
  const a = foe(1, 255, 305, "brute"),
    b = foe(2, 300, 327, "cultist");
  for (const t of [0, 10, 20, 30]) p.observe(t, 410, 280 + t, [a, b]);
  assert.equal(p.wait(a), false);
  a.lane = p.line(a, 0, 0.7);
  a.windT = 0.7;
  const locked = a.lane;
  assert.equal(p.wait(b), true);
  const until = b.holdUntil;
  for (let t = 31; t <= until; t++) {
    p.observe(t, 430, 308 - t, [a, b]);
    assert.equal(p.wait(b), t < until);
    assert.equal(p.steer(a, locked, 170, false), locked);
  }
  assert.equal(p.counts.delayed, 1);
  assert.equal(a.lane, locked);
});

test("repeated visible sidesteps leave a fading bias at dawn but never coordinates or pending attacks", () => {
  const p = pack("torment", { memory: 1 }),
    e = foe(1, 260, 300, "brute");
  for (let t = 0; t <= 120; t += 10) {
    const y = (t >= 30 && t <= 50) || (t >= 90 && t <= 110) ? 390 : 300;
    p.observe(t, 430, y, [e]);
    if (t === 10 || t === 70) p.line(e, 0, 0.4);
  }
  assert.equal(p.memory.samples, 2);
  assert.ok(p.memory.side > 0.25);
  const old = p.memory.side;
  p.begin(8);
  assert.equal(p.memory.side, old * 0.85);
  assert.equal(p.forecast, null);
  assert.equal(p.trace, null);
  assert.equal(p.counts.forecasts, 0);
  assert.equal(p.line(e, 2, 0.6), 2);
  assert.equal(pack().memory.side, 0);
});

test("a breach can only move to an open warned position accepted by the ordinary safety check", () => {
  const p = pack("torment", { ambush: 1, trap: 1 });
  const e = foe(1, 260, 300);
  for (const t of [0, 10, 20, 30]) p.observe(t, 420 + t, 300, [e]);
  let attempts = 0;
  const rejected = p.ambush(
    "husk",
    240,
    300,
    () => {
      attempts++;
      return false;
    },
    [],
    [e],
    { x: 830, y: 300 },
  );
  assert.ok(attempts);
  assert.equal(rejected, null);
  const tested = new Set();
  const selected = p.ambush(
    "husk",
    240,
    300,
    (x, y, gap) => {
      assert.ok(gap >= 170);
      tested.add([x, y].join(","));
      return true;
    },
    [],
    [e],
    { x: 830, y: 300 },
  );
  assert.ok(selected && tested.has([selected.x, selected.y].join(",")));
  assert.ok(selected.x > 450);
});

test("the knight can slide out of a tight turn and stop on a near waypoint using ordinary controls", () => {
  const planner = require("../tools/tactician.js");
  const { Body } = require("../assets/matter.min.js");
  const weights = players.finalists.particle;
  const eight = planner.create({ weights });
  const analog = planner.create({ weights, recover: true });
  assert.equal(eight.interval, analog.interval);
  for (const [seed, x, y, exitX, exitY] of [
    [311979, 655.643, 255.643, 660, 300],
    [311979, 664.357, 255.643, 660, 300],
    [311972, 710.004355, 557.273591, 700, 540],
  ]) {
    const s = E.create({ seed, difficulty: "torment", horde: "classic" });
    analog.build(s);
    const p = s.player;
    assert.deepEqual(analog.steer(s), eight.steer(s));
    // Reproduce positions observed at the start of a night. The
    // existing movement code and collision response do the rest.
    Body.setPosition(p.body, { x, y });
    Object.assign(p, { x, y });
    const old = eight.steer(s);
    assert.equal(Math.hypot(old.x, old.y), 0);
    const cmd = analog.steer(s);
    assert.ok(Math.hypot(cmd.x, cmd.y) <= 1);
    assert.ok(!cmd.dash && !cmd.knell);
    for (let i = 0; i < analog.interval; i++) s.step(cmd);
    assert.ok(s.map.open(p.x, p.y, 16, true));
    assert.ok(Math.hypot(p.x - exitX, p.y - exitY) < 1);
    const next = analog.steer(s);
    assert.ok(Math.hypot(next.x, next.y) > 0);
  }
});

test("classic and hunt spectators draft independently with no writes to player records", () => {
  const race = D.create(72, "torment");
  const { classic, hunt } = race.games;
  assert.notEqual(classic.player, hunt.player);
  assert.deepEqual(classic.collection, hunt.collection);
  assert.equal(classic.hunt, null);
  const warned = new Map();
  for (let i = 0; i < 520; i++) {
    race.step();
    assert.equal(hunt.tick, classic.tick);
    for (const gate of hunt.pending) {
      if (!warned.has(gate)) warned.set(gate, [gate.x, gate.y, gate.arrive]);
      else assert.deepEqual([gate.x, gate.y, gate.arrive], warned.get(gate));
    }
  }
  assert.ok(warned.size >= 5 && hunt.hunt.counts.forecasts > 0);
  assert.equal(race.night, 1);
  assert.equal(race.over(), false);
});

test("the matched study never conflates health deaths, extinguished fires or survivors", () => {
  const jobs = audit.plan();
  assert.equal(jobs.length, 2880);
  const target = jobs.filter((t) => t.diff === "torment" && t.id.startsWith("particle/"));
  assert.equal(target.length, 960);
  assert.ok(target.every((t) => t.policy === players.finalists.particle));
  assert.ok(target.every((t) => !t.config));
  assert.deepEqual(
    audit.plan(false, true),
    target.map((t) => ({ ...t, config: { recover: true } })),
  );
  assert.equal(audit.plan(true, true).length, 24);
  assert.equal(new Set(target.map((t) => t.seed)).size, 320);
  const r = (i) => ({
    seed: i,
    done: 4,
    seconds: 130,
    nights: [{ moving: i + 3 }],
    hits: 11,
    loss: 100,
    stolen: 4,
    win: false,
    cause: "Last light",
  });
  const result = audit.stats([r(1), { ...r(2), cause: "Wraith" }, { ...r(3), win: true, cause: "", done: 10 }]);
  assert.equal(result.killed, 1);
  assert.equal(result.activeKills, 1);
  const partial = audit.stats([{ ...r(1), cause: "Wraith" }]);
  assert.equal(partial.killed, 1);
  assert.equal(partial.activeKills, 0);
  assert.equal(result.lights, 1);
  assert.equal(result.won, 1);
  assert.deepEqual(
    audit.paired([r(1)], [{ ...r(1), win: true }], (v) => !v.win),
    { huntOnly: 1, controlOnly: 0, both: 0, neither: 0, differencePoints: 100, exactP: 1 },
  );
});

test("the trial viewer jumps to a shared night, even if only one pack wins", () => {
  const run = (win, ...hits) => ({ seed: 92, win, nights: hits.map((n) => ({ hits: n })) });
  assert.equal(audit.spotlight(run(true, 0, 2, 3), run(true, 0, 3, 2)), 2);
  assert.equal(audit.spotlight(run(true, 6, 1, 3), run(false, 1, 2)), 2);
  assert.equal(audit.spotlight(run(false, 0), run(false, 0, 7)), 1);
});

test("paired intervals resample complete matched seeds and retain each cathedral's weight", () => {
  const row = (seed, map, hit, loss) => ({ seed, map, win: true, cause: "", hits: hit, loss, seconds: 60 });
  const a = [row(1, "one", 3, 20), row(2, "two", 1, 4)];
  const b = [row(1, "one", 1, 9), row(2, "two", 2, 7)];
  a[0].cause = "Wraith";
  a[0].win = false;
  assert.deepEqual(audit.intervals(a, b, 32), {
    draws: 32,
    killPoints: { delta: 50, lo: 50, hi: 50 },
    lossPoints: { delta: 50, lo: 50, hi: 50 },
    hitsPerMinute: { delta: 0.5, lo: 0.5, hi: 0.5 },
    damagePerMinute: { delta: 4, lo: 4, hi: 4 },
  });
  assert.throws(() => audit.intervals(a, b.slice().reverse(), 1));
  assert.throws(() => audit.intervals(a, [b[0], { ...b[1], map: "one" }], 1));
});

test("the controller cannot change the pack's forecast with an input from the current frame", () => {
  const a = E.create({ seed: 109, difficulty: "torment" }),
    b = E.create({ seed: 109, difficulty: "torment" });
  const ctl = require("../tools/tactician.js").create({ weights: players.finalists.particle });
  ctl.build(a);
  ctl.build(b);
  for (let t = 0; t < 480; t++) {
    a.step({});
    b.step({});
    if (a.hunt.forecast && a.tick % 10 === 0) {
      const old = a.hunt.forecast.at;
      a.step({ x: 1, dash: true });
      b.step({ x: -1, dash: false });
      assert.ok(a.hunt.forecast.at > old);
      assert.deepEqual(a.hunt.forecast, b.hunt.forecast);
      assert.notEqual(a.player.dashT, b.player.dashT);
      return;
    }
  }
  assert.fail("Expected a sighting and a steering decision");
});

test("a ground hunter can time one stride using its usual phases without adding any fast frames", () => {
  for (const [type, period, frames] of [
    ["husk", 4 * G.BEAT, [22, 16, 82]],
    ["brute", 8 * G.BEAT, [44, 31, 165]],
  ]) {
    for (let phase = 0; phase < 8; phase++) {
      for (const start of [0, 37, 800, 3205, 7201]) {
        const count = [0, 0, 0];
        for (let tick = start; tick < start + period; tick++) {
          const t = H.cycle(tick, period, phase);
          count[t < 1.15 ? 0 : t < 1.95 ? 1 : 2]++;
        }
        assert.deepEqual(count, frames);
      }
    }
    const p = pack("torment", { spring: 1, leap: 1 });
    const e = foe(2, 280, 235, type);
    assert.equal(p.gait(e, 6, period, false), 6);
    for (let t = 0; t <= 20; t += 10) p.observe(t, 370, 238, [e]);
    assert.equal(p.gait(e, 6, period, true), 6);
    for (const blocked of [
      { type: "wraith" },
      { windT: 0.2 },
      { aimAngle: 0 },
      { boss: true },
      { chargeT: 0.1 },
      { staggerT: 0.4 },
    ])
      assert.equal(p.gait({ ...e, ...blocked }, 6, period, false), 6);
    const phase = p.gait(e, 6, period, false);
    assert.ok(Number.isInteger(phase) && phase >= 0 && phase < 8);
    assert.notEqual(phase, 6);
    for (let t = 21; t <= 300; t++) {
      p.observe(t, 370, 238, [e]);
      assert.equal(p.gait(e, 6, period, t > 150), phase);
    }
    assert.equal(e.sprung.at, 20);
    assert.equal(p.counts.lunges, 1);
  }
});

test("casters can circle between casts but never while a shot is locked", () => {
  for (const mode of ["torment", "vigil"]) {
    const p = pack(mode, { advance: 1 }),
      e = foe(2, 280, 235, "cultist");
    for (let i = 0; i <= 30; i += 10) p.observe(i, 393, 238, [e]);
    assert.equal(p.creep(e, 113, false), mode === "torment");
    assert.equal(p.creep(e, 113, true), false);
    e.aimAngle = 0;
    assert.equal(p.creep(e, 113, false), false);
  }
});

test("interceptors use the printed thief approach before the warning and abandon it when sight breaks", () => {
  const a = [foe(1, 351, 301), foe(2, 320, 353), foe(3, 295, 256), foe(4, 265, 341)];
  const map = floor();
  let routes = 0;
  map.route = (from, to) => {
    routes++;
    assert.equal(to.x, 850);
    assert.ok(from.tick <= 20);
    return [{ x: 560, y: 365 }];
  };
  const p = pack("torment", { escort: 1, rally: 1, screen: -1 }, map);
  const next = { from: 160, x: 850, y: 300 };
  for (const t of [0, 10]) {
    p.observe(t, 446 + t, 300, a, null, false, { watch: next });
    assert.ok(!a.some((e) => e.order?.role === "guard"));
  }
  p.observe(20, 466, 300, a, null, false, { watch: next });
  assert.equal(routes, 1);
  assert.equal(a[0].order.role, "close");
  const guard = a.filter((e) => e.order?.role === "guard");
  assert.equal(guard.length, 2);
  for (const e of guard) assert.ok(Number.isFinite(e.order.angle));
  map.fog = () => true;
  p.observe(21, 467, 300, a, null, false, { watch: next });
  assert.equal(p.forecast, null);
  assert.ok(a.every((e) => e.order == null));
});

test("the second hunter covers the only open exit and keeps a chaser on the knight", () => {
  function trace(side, difficulty = "torment", enclose = 1) {
    const map = floor();
    // Restrict the runner to one direction. The hunters remain free to move.
    map.open = (x, y, r) => r !== 16 || (Math.abs(x - 450) < 8 && (y - 300) * side > 0);
    const squad = [foe(1, 365, 300), foe(2, 235, 300)];
    const p = pack(
      difficulty,
      { flank: 1, lead: 0, pursuer: 1, scatter: -1, enclose, horizon: -0.25 },
      map,
      false,
    );
    for (const t of [0, 10, 20]) p.observe(t, 450, 300, squad, null, false);
    const angle = p.steer(squad[1], 0, 215, false);
    const before = p.counts.seals;
    p.steer(squad[1], 0, 215, false);
    assert.equal(p.counts.seals, before);
    if (side && enclose === 1 && difficulty === "torment") {
      assert.equal(squad[0].order.role, "close");
      assert.equal(squad[1].order.role, "cut");
      assert.equal(p.counts.seals, 1);
      assert.deepEqual(p.trace, { key: "seals", tick: 20, id: 2 });
    } else assert.equal(p.counts.seals, 0);
    return angle;
  }
  assert.ok(trace(1) > 0.3);
  assert.ok(trace(-1) < -0.3);
  assert.equal(trace(0), trace(1, "torment", -1));
  trace(1, "vigil");
});

test("choosing a stride for an interception cannot splice a second lunge onto a fast frame", () => {
  const p = pack("torment", { catch: 1, spring: 1, leap: 1 });
  const e = foe(5, 280, 300);
  const period = G.BEAT * 4;
  for (const t of [0, 10, 20, 30]) p.observe(t, 370, 300, [e], null, false);
  assert.ok(H.cycle(30, period, 0) > 1.15 && H.cycle(30, period, 0) < 1.95);
  assert.equal(p.gait(e, 0, period, false), 0);
  assert.equal(e.sprung, undefined);
  p.observe(40, 370, 300, [e], null, false);
  const phase = p.gait(e, 0, period, false);
  assert.equal(e.sprung.at, 40);
  p.observe(50, 380, 300, [e], null, false);
  assert.equal(p.gait(e, 0, period, false), phase);
});

test("tracker results can weight campaigns equally even when the knight was seldom seen", () => {
  const { summaries } = require("../tools/check-tracker.js");
  const { byCampaign: m, bySeed: rows } = summaries([
    {
      record: [7],
      errors: [
        [5, 4, 2, 1],
        [5, 6, 2, 3],
        [2, 5, 3, 2],
      ],
    },
    { record: [8], errors: [[1, 6, 4, 6]] },
    { record: [9], errors: [] },
  ]);
  assert.equal(m.scored, 2);
  assert.deepEqual(m.still, { mean: 2.5, learnedCloser: 1 });
  assert.equal(m.learned.mean, 4);
  assert.equal(rows[2].learned, null);
});

test("a pinned forecast is scored at the exact target tick and can miss after a turn into fog", () => {
  const trail = D.trail();
  const s = { phase: "wave", wave: 2, tick: 0, player: { x: 100, y: 90 }, hunt: { forecast: null } };
  assert.equal(trail.pin(s), null);
  for (let t = 0; t < 113; t++) {
    s.tick = t;
    s.player.x = 100 + t;
    trail.record(s);
  }
  s.hunt.forecast = { x: 260, y: 90, at: 100 };
  const mark = trail.pin(s);
  assert.deepEqual(mark.path[0], { x: 200, y: 90 });
  assert.equal(mark.end, 160);
  s.hunt.forecast.x = 400;
  s.hunt.forecast = null;
  for (let t = 113; t <= 160; t++) {
    s.tick = t;
    s.player.x = 212;
    s.player.y = 90 + (t - 112) / 2;
    trail.record(s);
    assert.ok(trail.measure(mark, s));
    if (t < 160) assert.equal(mark.error, undefined);
  }
  assert.equal(mark.error, Math.round(Math.hypot(48, 24)));
  assert.equal(mark.travel, Math.round(Math.hypot(12, 24)));
  assert.equal(mark.path.length, 61);
  assert.equal(mark.path[0].x, 200);
  s.wave = 3;
  assert.equal(trail.measure(mark, s), false);
  s.hunt.forecast = { x: 230, y: 110, at: 140 };
  assert.equal(trail.pin(s), null);
});

// These fixed bytes come from the Node 24.22.1 simulation, including
// near-axis directions, quadrant changes and very small separations.
function geometryDigest(math) {
  const digest = require("node:crypto").createHash("sha256");
  const row = Buffer.alloc(32);
  const record = (a, b) => {
    row.writeDoubleLE(math.sin(a), 0);
    row.writeDoubleLE(math.cos(a), 8);
    row.writeDoubleLE(math.atan2(a, b), 16);
    row.writeDoubleLE(math.hypot(a, b), 24);
    digest.update(row);
  };
  const rng = G.rng(82126);
  for (let i = -512; i <= 512; i++) {
    record((i * Math.PI) / 4, i - 1);
    record(((i + 1e-9) * Math.PI) / 2, i - 12.5);
    record((rng() - 0.5) * 2048, (rng() - 0.5) * 1280);
    record(rng() * 1e-24, i);
  }
  for (const a of [0, -0, 1, -1, 2 ** -28, 2 ** -64]) for (const b of [-1, 1, -0, 0]) record(a, b);
  return digest.digest("hex");
}

test("the spectator reproduces the training engine's angles and distances", () => {
  const geometry = require("../hunt/math.js");
  const expected = "0e1269777460756c8ff656c81daddb8a2d331c8c56d8d0b835c0e55a37946e18";
  assert.equal(geometryDigest(geometry), expected);
  if (process.env.VERIFY_RELEASE) assert.equal(geometryDigest(Math), expected);
  assert.notEqual(geometry, Math);
  assert.equal(geometry.random, Math.random);
  assert.ok(Object.is(geometry.sin(-0), -0));
  assert.ok(Object.is(geometry.atan2(-0, -1), -Math.PI));
  assert.equal(geometry.hypot(0, -0), 0);
  assert.equal(geometry.hypot(3, 4, 12), 13);
  assert.equal(geometry.hypot(Infinity, NaN), Infinity);
  assert.ok(Number.isNaN(geometry.cos(Infinity)));
});
