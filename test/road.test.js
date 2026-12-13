"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const Cards = require("../cards.js");
const Engine = require("../engine.js");
const March = require("../procession.js");
const Floor = require("../cathedral.js");
const Pilgrimage = require("../road/pilgrimage.js");
const Masonry = require("../road/masonry.js");
const Chapter = require("../road/chapter.js");
const Ledger = require("../road/ledger.js");
const Raid = require("../road/raid.js");
const Survey = require("../road/survey.js");
const Cords = require("../road/cords.js");
const Sight = require("../road/sight.js");
const Seer = require("../road/seer.js");
const Volley = require("../road/volley.js");
const Council = require("../road/council.js");
const Player = require("../tools/road/player.js");
const models = require("../road/trained.js");
const Nets = require("../road/nets.js");
const { sha } = require("../tools/road/bundle.js");
const reports = require("../docs/run-reports/v24-models.json");
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const game = (seed = 100, opts = {}) => Engine.create({ seed, campaign: true, ...opts });
const total = (a) => a.reduce((v, x) => v + x, 0);
const close = (a, b, margin = 1e-6) => assert.ok(Math.abs(a - b) < margin, a + " vs " + b);
const shot = (s) =>
  s.road.offers.map((o) => [
    o.site.id,
    o.proposal,
    o.assault,
    o.score,
    o.forecast,
    o.gift,
    o.band,
    o.council,
    o.prediction,
  ]);
function resume(s) {
  const saved = s.checkpoint();
  assert.ok(saved && saved.length < 200000);
  const next = Engine.create({ checkpoint: saved });
  assert.deepEqual(JSON.parse(next.checkpoint()), JSON.parse(saved));
  assert.deepEqual(next.map.grid, s.map.grid);
  assert.deepEqual(next.forecast, s.forecast);
  assert.deepEqual(shot(next), shot(s));
  return next;
}
function play(s, pilot) {
  assert.equal(s.phase, "wave");
  assert.equal(s.checkpoint(), null);
  assert.deepEqual(s.forecast, s.road.current.forecast);
  const announced = Raid.events(s.road.current);
  assert.equal(announced.length, s.road.current.band.length + 1);
  const seen = new Set();
  let input;
  while (s.phase === "wave" && s.tick < 9000) {
    if (s.tick % pilot.interval === 0) input = pilot.steer(s);
    s.step(input);
    input.knell = input.dash = false;
    for (const row of announced)
      if (!seen.has(row) && s.tick >= row.tick - 1) {
        assert.equal(s.tick, row.tick - 1);
        const visitor = s.pending.find(
          (g) =>
            g.arrive === row.tick && g.edge === row.edge && (row.id ? g.company === row.id : g.type === row.kind),
        );
        assert.ok(visitor, row.name + " due at " + row.gate);
        if (row.id) assert.equal(visitor.elite, row.elite);
        seen.add(row);
      }
  }
  assert.equal(seen.size, announced.length);
  assert.notEqual(s.phase, "wave");
  return s;
}

test("the served ParticleGAN blocks agree with independent trainer probes and hashes", () => {
  const required = [
    "stride", "opportunity", "masonry", "director", "pursuit", "pitch", "cord", "habit",
    "raid", "pulse", "fates", "grounds", "embers", "calls", "footwork", "garrison", "vow", "chains",
  ];
  for (const k of required) assert.ok(models[k], k);
  assert.deepEqual(Object.keys(models), Object.keys(reports));
  for (const [key, m] of Object.entries(models)) {
    const r = reports[key];
    assert.equal(m.format,"f32le");
    assert.equal(sha(m), r.sha256);
    const f = m.encode ? Nets.routed(m) : Nets.generator(m);
    const { input, output, maxError } = r.probe;
    assert.ok(maxError < 1e-4);
    const a = Array.from(f(input));
    assert.equal(a.length, output.length);
    a.forEach((x, i) => close(x, output[i], 1e-4));
    f(input.map(() => 0));
    assert.deepEqual(Array.from(f(input)), a);
    assert.throws(() => f([]));
    if(m.encode){
      const read=f.inspect(input);
      close(read.routing.reduce((a,b)=>a+b,0),1,1e-12);
      assert.equal(read.routing.length,r.routing.particles);
      assert.ok(read.routing.every(q=>q>=0));
      assert.ok(r.routing.meanRouteChange>0);
      assert.ok(r.routing.maxOutputChangeInStd>0);
      assert.ok(r.probe.maxRouteError<1e-5);
      r.probe.routing.forEach((v,i)=>close(read.routing[i],v,1e-5));
      assert.equal(read.code.length,r.routing.width);
      const words=Buffer.from(m.particles,"base64");
      read.code.forEach((v,i)=>{
        const trueMix=read.routing.reduce((u,p,j)=>u+p*words.readFloatLE((j*read.code.length+i)*4),0);
        close(v,trueMix,1e-12);
      });
    }else{
      assert.equal(m.rows,r.probe.count);
      const draw=Nets.draw(m);
      const width=m.layers[0][0];
      const bank=Buffer.from(m.prior,"base64");
      const unique=new Set();
      for(let i=0;i<m.rows;i++){
        const z=Array.from({length:width},(_,j)=>bank.readFloatLE((i*width+j)*4));
        unique.add(z.join(","));
        assert.deepEqual(Array.from(draw(()=>(i+.5)/m.rows)),Array.from(f(z)));
      }
      assert.equal(unique.size,m.rows);
    }
  }
});

test("all twenty-one landmarks are reachable and every choice offers a different company and gift", () => {
  for (let seed = 0; seed < 40; seed++) {
    const rows = Pilgrimage.graph(seed);
    assert.equal(rows.flat().length, 21);
    assert.equal(new Set(rows.flat().map((n) => n.name)).size, 21);
    let ways = [1];
    for (const [i, row] of rows.entries()) {
      assert.equal(row.length, ways.length);
      assert.ok(ways.every((v) => v > 0));
      const after = rows[i + 1];
      if (!after) break;
      const next = after.map(() => 0);
      for (const point of row) {
        const doors = point.exits.map((j) => after[j]);
        assert.equal(doors.length, Math.min(2, after.length));
        if (doors.length === 2) {
          assert.notEqual(doors[0].company.code, doors[1].company.code);
          assert.notEqual(doors[0].gift, doors[1].gift);
        }
        for (const d of doors) {
          assert.ok(Pilgrimage.coords(point).y > Pilgrimage.coords(d).y);
          next[d.index] += ways[point.index];
        }
      }
      ways = next;
    }
    assert.deepEqual(ways, [128]);
  }
});

test("seeded floor controls leave a route to every fire, gate and usable perch", () => {
  const draw = Nets.draw(models.masonry),
    rand = G.rng(6945408);
  const hashes = new Set();
  for (let k = 0; k < 8; k++)
    for (const site of Pilgrimage.graph(8200 + k).flat()) {
      const z = Masonry.controls(draw(rand));
      const m = Masonry.create(site, z, site.seed);
      assert.ok(Floor.connected(m.grid, m.circle));
      assert.equal(m.seats.length, 4);
      assert.equal(m.fires.length, 4);
      assert.equal(m.gates.length, 4);
      assert.ok(m.open(m.circle.x, m.circle.y + 62, 16));
      for (const p of m.seats) {
        assert.ok(m.open(p.x, p.y, 20) && !m.entrance(p.x, p.y) && !m.fog(p.x, p.y));
        assert.ok(m.fires.every((f) => gap(f, p) >= 42));
        assert.equal(m.perch(p.x, p.y), p);
      }
      for (const p of m.fires) {
        assert.ok(m.open(p.x, p.y, 33));
        assert.ok(m.gates.some((g) => gap(g, p) >= 138 && gap(g, p) <= 470));
        assert.ok(m.route(m.circle, p).length > 0);
      }
      assert.ok(m.approaches().every((p) => p.length > 1));
      const survey = Survey.read(m);
      assert.ok(Number.isFinite(survey.merit));
      close(total(survey.pressure), 1);
      hashes.add(m.grid.flat().join(""));
    }
  assert.ok(hashes.size >= 160);
});

test("mixed and pure games report defensible bounds, even if the solver stops early", () => {
  for (const k of [1, 5, 48, 2048]) {
    const a = Survey.contest(
      [
        [1, 0],
        [0, 1],
        [0.2, 0.2],
      ],
      k,
    );
    assert.ok(a.lower <= 0.5 && a.upper >= 0.5);
    close(total(a.support), 1);
    close(total(a.pressure), 1);
    if (k === 2048) assert.ok(a.upper - a.lower < 0.05);
  }
  const fixed = Survey.contest([
    [0.1, 0.1],
    [0.6, 0.9],
    [0.3, 0.3],
  ]);
  close(fixed.value, 0.6);
});

test("a dawn is a genuine commitment and the early bell never rerolls the floor or thief", () => {
  const p = Player.create("reader");
  const initial = game();
  assert.equal(initial.road.current.site.name, "Cinder Gate");
  assert.equal(initial.travel("2.0"), false);
  p.build(initial);
  play(initial, p);
  assert.equal(initial.phase, "road");
  assert.equal(initial.begin(), false);
  assert.equal(initial.openPack(), false);
  assert.equal(initial.travel("5.0"), false);
  assert.equal(initial.road.offers.length, 2);
  const result = new Set();
  for (const fork of initial.road.offers)
    for (const early of [false, true]) {
      const s = resume(initial);
      const plan = early ? fork.early : fork;
      const skipped = fork.passed;
      const inspected=Pilgrimage.reinforcements(initial.road,plan);
      assert.equal(inspected.present,0);
      assert.equal(inspected.total,early?0:skipped.count);
      assert.equal(inspected.joining,early?null:skipped);
      assert.equal(inspected.called,early?skipped:null);
      assert.equal(fork.early.map, fork.map);
      assert.deepEqual(fork.early.forecast.watch, fork.forecast.watch);
      assert.deepEqual(
        fork.early.forecast.tickets.filter((t) => t.company !== skipped.id),
        fork.forecast.tickets,
      );
      assert.equal(fork.early.forecast.tickets.length - fork.forecast.tickets.length, skipped.count);
      assert.equal(s.travel(fork.site.id, early), true);
      assert.equal(s.travel(fork.site.id, !early), false);
      assert.deepEqual(s.forecast, plan.forecast);
      assert.equal(s.road.shadows.length, early ? 0 : 1);
      const locked=Pilgrimage.reinforcements(s.road,s.road.current);
      assert.equal(locked.total,inspected.total);
      assert.equal(locked.total,locked.present);
      assert.equal(locked.joining,null);
      assert.equal(locked.called,null);
      assert.equal(s.road.current.gift, early ? null : fork.gift);
      assert.ok(s.forecast.tickets.filter((t) => t.company).every((t) => !t.elite));
      assert.equal(s.road.current.band.length, early ? 2 : 1);
      const copy = resume(s);
      assert.deepEqual(s.openPack(), copy.openPack());
      assert.equal(s.checkpoint(), null);
      assert.equal(s.travel(fork.site.id), false);
      const kind = Pilgrimage.gifts[plan.gift]?.kind;
      if (kind) assert.ok(s.pack.some((c) => c.rarityIdx > 0 && G.CARD[c.id].kind === kind));
      assert.ok(s.takeCard(0));
      assert.ok(copy.takeCard(0));
      resume(s);
      assert.equal(s.towers.filter((t) => s.towerError(t, t.x, t.y)).length, 0);
      result.add(s.road.current.site.id + early);
    }
  assert.equal(result.size, 4);
});

test("reload at every fork, before every fight and after a tower is placed gives the same whole campaign", () => {
  function run(reload) {
    const pilot = Player.create("reader");
    let s = game();
    const swap = () => {
      if (reload) s = resume(s);
    };
    const reaches = [],
      tiles = new Set();
    for (let night = 1; night <= 10; night++) {
      if (night !== 1) {
        swap();
        assert.equal(s.phase, "road");
        const dest = pilot.choose(s);
        const shadows = s.road.shadows.map((c) => c.id);
        const boss = G.waveSpec(night).boss;
        const before = s.towers.map((t) => [t.type, t.level]);
        const early = night === 2 || night === 6;
        if (boss) {
          assert.equal(s.travel(dest.site.id, true), false);
          assert.deepEqual(
            dest.band.map((c) => c.id),
            shadows,
          );
          assert.ok(shadows.length > 0);
          const companies = dest.forecast.tickets.filter((t) => t.company);
          assert.equal(companies.length, total(dest.band.map((c) => c.count)));
          assert.ok(companies.every((t) => t.elite));
        }
        assert.ok(s.travel(dest.site.id, early));
        assert.deepEqual(
          s.towers.map((t) => [t.type, t.level]),
          before,
        );
        if (boss) {
          assert.equal(s.road.shadows.length, 0);
          const ranks = Pilgrimage.reinforcements(s.road,s.road.current);
          assert.deepEqual(ranks.waiting.map(o=>o.id), shadows);
          assert.equal(ranks.total, s.forecast.tickets.filter(t=>t.company).length);
        }
      }
      swap();
      const plan = s.road.current;
      assert.equal(plan.site.night, night);
      assert.ok(plan.features.every(Number.isFinite) && plan.prediction.every(Number.isFinite));
      assert.ok(plan.proposal >= 0 && plan.proposal < 8);
      tiles.add(s.map.grid.flat().join(""));
      const original = s.forecast;
      pilot.build(s, (op, ...args) => {
        if (op === "begin") return;
        assert.ok(s[op](...args));
      });
      assert.deepEqual(s.forecast, original);
      swap();
      for (const t of s.towers) {
        const saved = s.checkpoint();
        const hints = Council.advise(s, t);
        assert.ok(hints.length > 0 && hints.length <= 2);
        for (const mark of hints) {
          assert.ok(!s.towerError(t, mark.x, mark.y));
          assert.ok(Number.isFinite(mark.horde + mark.guard));
          if (mark.icon === "flame") {
            const site = { ...t, x: mark.x, y: mark.y };
            assert.ok(March.survey(s, site, Cards.towerLive(s, site)).thief);
          }
        }
        assert.equal(s.checkpoint(), saved);
      }
      assert.ok(s.begin());
      play(s, pilot);
      assert.ok(s.phase === "road" || s.phase === "win", s.phase);
      assert.equal(s.cords.length, 0);
      assert.ok(!s.towers.some((t) => t.bound));
      assert.ok(s.volley.launches >= s.volley.landed && s.volley.hits >= s.volley.landed);
      if (plan.band.length) assert.ok(s.volley.reads >= 1);
      reaches.push([night, s.tick, s.player.hp, s.stats.stolen, s.knell.charge]);
    }
    assert.equal(tiles.size, 10);
    assert.equal(s.phase, "win");
    const meters = s.stats.nights.map((n) => n.volley);
    for (const k of ["swaps", "assessments", "leads", "turns", "cords", "cut", "reads"])
      assert.ok(total(meters.map((m) => m[k])) > 0, k);
    return { reaches, stats: s.stats, track: s.road.track, items: s.collection };
  }
  assert.deepEqual(run(true), run(false));
});

test("slots reject bad map references, non-plain labels and unsafe sizes", () => {
  const a = game(),
    checkpoint = a.checkpoint();
  for (const change of [
    (d) => (d.track[0].id = "3.2"),
    (d) => (d.seed = -1),
    (d) => (d.version = 0),
    (d) => (d.draws = 1e9),
    (d) => (d.player.hp = 0),
    (d) => (d.phase = "wave"),
    (d) => (d.stats.cause = "<i>"),
    (d) => (d.track[0].gift = "constructor"),
    (d) => (d.lights = [false, false, false, false]),
    (d) => (d.current.proposal = 999),
  ]) {
    const d = JSON.parse(checkpoint);
    change(d);
    assert.throws(() => Engine.create({ checkpoint: JSON.stringify(d) }));
  }
  assert.throws(() => Ledger.parse('{"__proto__":{}}'));
  assert.throws(() => Ledger.parse(" ".repeat(200001) + checkpoint));
  assert.equal(Engine.create().checkpoint, undefined);
});

test("a company warns once, selects a free attack tower and can be cut before or after binding", () => {
  const s = game();
  const pilot = Player.create("reader");
  pilot.build(s);
  const first = s.towers[0];
  const font = { ...first, type: "font", x: s.map.circle.x, y: s.map.circle.y - 80 };
  s.towers.push(font);
  const events = [];
  const cords = Cords.create(
    s,
    {},
    {
      cue: (name) => events.push(name),
      floating() {},
      ring() {},
      burst() {},
    },
  );
  const gate = s.map.gates[2];
  const ticket = { edge: gate.side, leader: true, company: "2.0" };
  s.tick = 30;
  cords.cast({ ...ticket, leader: false });
  assert.equal(s.cords.length, 0);
  cords.cast(ticket);
  cords.cast(ticket);
  assert.equal(s.cords.length, 1);
  assert.equal(s.cords[0].tower, first);
  assert.equal(s.volley.reads, 1);
  assert.equal(s.cords[0].ties, 135);
  Object.assign(s.player, { x: -100, y: -100 });
  s.tick = 134;
  cords.step();
  assert.ok(!first.bound);
  s.tick = 135;
  cords.step();
  assert.ok(first.bound);
  assert.equal(s.volley.bound, 1);
  first.cd = 5;
  Object.assign(s.player, { x: first.x, y: first.y });
  s.tick++;
  cords.step();
  assert.equal(first.cd, 0);
  assert.equal(s.cords.length, 0);
  assert.ok(!first.bound);
  assert.equal(s.volley.cut, 1);
  assert.equal(s.volley.earlyCuts, 0);
  cords.cast(ticket);
  s.player.x = (first.x + gate.x) / 2;
  s.player.y = (first.y + gate.y) / 2;
  cords.step();
  assert.equal(s.volley.earlyCuts, 1);
  assert.deepEqual(events, ["bind", "hush", "unbound", "bind", "unbound"]);
  Object.assign(s.player, { x: -100, y: -100 });
  cords.cast({ ...ticket, elite: true });
  const c = s.cords[0];
  assert.equal(c.end - c.ties, 11 * 60);
  s.tick = c.end - 1;
  cords.step();
  assert.ok(first.bound);
  s.tick++;
  cords.step();
  assert.ok(!first.bound);
  assert.equal(s.cords.length, 0);
});

test("shared gate geometry does not mix up the fire, the busiest gate or the wraith count", () => {
  const s = game();
  const door = s.forecast.busy.at(-1);
  const watch = s.forecast.watch;
  const t = { type: "spire", x: door.x, y: door.y, level: 1, rarityIdx: 0 };
  const live = Cards.towerLive(s, t);
  const first = Seer.pitch(s, t);
  const other = {
    ...s.forecast,
    busy: s.forecast.busy.slice().reverse().map((g) => ({ ...g, types: { ...g.types, wraith: 3 } })),
    watch: { ...watch, path: [door, s.map.circle] },
  };
  const next = { ...s, forecast: other };
  const reroute = Seer.pitch(next, t, {}, live);
  const fresh = {
    ...next,
    map: { ...s.map, approaches: () => s.map.approaches().slice() },
    forecast: { ...other },
  };
  assert.notDeepEqual(reroute, first);
  assert.deepEqual(reroute, Seer.pitch(fresh, t, {}, live));
  assert.deepEqual(Seer.pitch(s, t), first);
  // Another order can also replace the fire on a shared forecast.
  next.forecast.watch = watch;
  assert.deepEqual(Seer.pitch(next, t), Seer.pitch({ ...fresh, forecast: { ...other } }, t));
});

test("Reusing a sightline never freezes nearby allies, the knight or the path through a new wall", () => {
  const s = game();
  const t = { type: "spire", x: s.map.circle.x - 55, y: s.map.circle.y, level: 1, rarityIdx: 0 };
  const base = Seer.pitch(s, t);
  // The pitch uses current combat stats even on the very same geometry.
  const power = s.player.dmg;
  s.player.dmg *= 2;
  const withBlade = Seer.pitch(s, t);
  assert.notDeepEqual(withBlade, base);
  s.towers.push({ ...t, type: "frost", x: t.x - 50 });
  assert.notDeepEqual(Seer.pitch(s, t), withBlade);
  s.towers.pop();
  s.player.dmg = power;
  assert.deepEqual(Seer.pitch(s, t), base);
  const paths = s.map.approaches();
  let changed = false;
  for (const point of paths.flat()) {
    const col = Math.floor(point.x / 40), row = Math.floor(point.y / 40);
    if (s.barrierError(col,row)) continue;
    assert.ok(s.raise(col,row));
    assert.notEqual(s.map.approaches(), paths);
    const revised = Seer.pitch(s,t);
    const fresh = Seer.pitch({ ...s, forecast: { ...s.forecast } },t);
    assert.deepEqual(revised, fresh);
    assert.ok(s.reclaim(col,row));
    assert.deepEqual(Seer.pitch(s,t), base);
    if(revised.some((x,i)=>x!==base[i])){
      changed = true;
      break;
    }
  }
  assert.ok(changed, "Expected a reachable position on a moving lane");
});

test("the knight and towers respect hidden enemies, manual focus and small correction budgets", () => {
  const s = game();
  const pilot = Player.create("reader");
  pilot.build(s);
  while (s.phase === "wave" && !s.enemies.some((e) => !e.hiddenNow && !e.dead)) s.step({});
  const foe = s.enemies.find((e) => !e.hiddenNow && !e.dead);
  assert.ok(foe);
  const from = s.player,
    tower = s.towers[0],
    live = { high: true, dmg: 17, boltSpeed: 620 };
  const aim = Volley.create(s);
  aim.begin();
  const a = Sight.opportunity(s, foe, from, 0.21);
  const b = Seer.cord(s, tower);
  const shadow = { ...foe, x: foe.x + 2, hiddenNow: true, elite: true };
  s.enemies.push(shadow);
  assert.deepEqual(Sight.opportunity(s, foe, from, 0.21), a);
  assert.deepEqual(Seer.cord(s, tower), b);
  s.aim = { x: 20, y: 30 };
  assert.equal(aim.select(from, 1000, "knight", live), undefined);
  s.aim = null;
  assert.notEqual(aim.select(tower, 1000, "spire", live), shadow);
  for (const type of ["knight", "pyre", "spire", "return", "gallows", "frost"])
    for (const spread of [0, 0.08]) {
      const bolt = {
        type,
        age: 0,
        target: foe,
        stats: live,
        x: foe.x - 222,
        y: foe.y - 110,
        vx: 620,
        vy: 0,
        hits: new Set(),
      };
      aim.launch(bolt, spread);
      const straight = !!spread || ["gallows", "return", "pyre"].includes(type);
      assert.equal(!!bolt.steer, !straight);
      for (let k = 0; k < 10; k++) {
        s.tick += 5;
        aim.steer(bolt);
        close(Math.hypot(bolt.vx, bolt.vy), 620);
        assert.ok(Math.abs(Math.atan2(bolt.vy, bolt.vx)) <= 0.087001);
      }
      if (straight) assert.equal(bolt.vy, 0);
      else assert.ok(bolt.vy > 0);
    }
});

test("cinder vents give a full second of warning and hit either side on the displayed tick", () => {
  const s = game(),
    logs = [];
  const land = s.map.field;
  const point = { x: 200, y: 300 };
  Object.assign(land, { kind: "vent", radius: 57, marks: [point, { x: 600, y: 280 }] });
  s.wave = 2;
  const enemy = { ...point, r: 12 };
  s.enemies.push(enemy);
  Object.assign(s.player, point);
  const api = {
    cue: (k, p) => logs.push([k, s.tick, p.x]),
    hurt: () => logs.push(["dead", s.tick]),
    takeHit: () => logs.push(["living", s.tick]),
    burst() {},
    ring() {},
  };
  for (s.tick = 1; s.tick <= 360; s.tick++) Chapter.trap(s, api);
  assert.deepEqual(logs, [
    ["crack", 120, 600],
    ["pyre", 180, 600],
    ["crack", 300, 200],
    ["pyre", 360, 200],
    ["dead", 360],
    ["living", 360],
  ]);
});

test("the thief's four orders preserve the count, never target a dark fire, and survive loading", () => {
  const Strategy = require("../road/stratagem.js");
  const pilot = Player.create("reader");
  const s = game(90, { difficulty: "torment" });
  pilot.build(s);
  play(s, pilot);
  const snap = s.checkpoint();
  for (const form of [0, 1, 2, 3]) {
    const copy = Engine.create({ checkpoint: snap, rules: { order: form } });
    const r = copy.road.offers[1];
    assert.equal(r.raid.form, form);
    const { watch } = r.forecast;
    const tickets = r.forecast.tickets.filter((t) => t.company);
    const file = tickets.find((t) => t.leader);
    const delta = (file.edge + 4 - watch.edge) % 4;
    assert.equal(tickets.length, r.site.company.count);
    const rows = Raid.events(r.early);
    assert.deepEqual(
      rows.map((o) => o.tick),
      [watch.arrive - [2, 1, 2.5, 3.5][form] * 60, watch.arrive, watch.arrive + 120],
    );
    assert.equal(rows[0].id, r.site.company.id);
    assert.equal(rows[2].home, r.passed.home);
    assert.ok(rows.every((o) => !o.elite));
    assert.equal(r.forecast.tickets.length, s.road.offers[1].forecast.tickets.length);
    if (form === 1) assert.equal(delta, 0);
    if (form === 2) assert.ok(delta === 1 || delta === 3);
    if (form === 3) assert.equal(delta, 2);
    const x = Raid.context(Raid.features(copy, r), "adapt");
    assert.equal(x.length, 84);
    assert.ok(x.every(Number.isFinite));
    const last = { ...copy, lights: [false, false, true, false] };
    const amended = { ...r, assault: { ...r.assault, thief: { i: 2, j: 2 } } };
    assert.ok(Raid.options(last, amended).every((t) => t.j === 2));
    const at = copy.road.offers[1];
    assert.ok(copy.travel(at.site.id, form % 2 === 1));
    assert.deepEqual(copy.forecast, form % 2 === 1 ? at.early.forecast : at.forecast);
    const loaded = Engine.create({ checkpoint: copy.checkpoint() });
    assert.deepEqual(loaded.forecast, copy.forecast);
    assert.deepEqual(loaded.road.current.raid, at.raid);
    const imposter = JSON.parse(copy.checkpoint());
    imposter.current.raid.form = 42;
    assert.throws(() => Engine.create({ checkpoint: JSON.stringify(imposter) }));
  }
  const mix = Strategy.habits(s);
  close(total(mix), 1);
  assert.ok(mix.every((n) => n > 0));
  const trial = Strategy.compare(
    [
      [0.4, 0.1, 0.2, 0.1],
      [0.2, 0.5, 0.1, 0.3],
      [0.2, 0.1, 0.6, 0.1],
      [0.1, 0.2, 0.3, 0.4],
    ],
    mix,
    true,
    9,
  );
  assert.ok(trial.low <= trial.saddle && trial.saddle <= trial.high && trial.change >= 0);
});

test("Torment's heat ramp is public, bounded and independent of the player's choices", () => {
  const Road = require("../road/campaign.js");
  const old = JSON.stringify(G.DIFFS);
  let prev = G.DIFFS.torment;
  for (let night = 1; night <= 10; night++) {
    const active = Road.difficulty("torment", night);
    assert.deepEqual(Road.difficulty("vigil", night), G.DIFFS.vigil);
    assert.deepEqual(Road.difficulty("torment", night, { ramp: false }), G.DIFFS.torment);
    assert.ok(active.thief >= prev.thief);
    assert.ok(active.extraSpeed >= prev.extraSpeed);
    assert.equal(active.shots.reflectRadius, prev.shots.reflectRadius);
    prev = active;
  }
  assert.equal(JSON.stringify(G.DIFFS), old);
});

test("marking a future blessing traces every route to it, persists and cannot change the encounter", () => {
  const s = game(100),
    road = s.road;
  const sites = road.sites;
  // Brute force all 128 routes independently. Each prefix has the
  // same remaining roads when based at the same landmark.
  function paths(site) {
    if (!site.exits.length) return [[site]];
    return site.exits.flatMap((j) => paths(sites[site.night][j]).map((list) => [site, ...list]));
  }
  for (const start of sites.flat()) {
    const ways = paths(start);
    for (const target of sites.flat()) {
      const byHand = new Set();
      for (const path of ways) {
        const end = path.indexOf(target);
        if (end > 0) for (const stop of path.slice(0, end + 1)) byHand.add(stop.id);
      }
      const actual = Pilgrimage.trail({ sites, current: { site: start } }, target.id);
      if (byHand.size) {
        assert.equal(actual.goal, target);
        assert.deepEqual(new Set([...actual.path].map((x) => x.id)), byHand);
      } else assert.equal(actual, undefined);
    }
  }
  assert.equal(Pilgrimage.trail(road, "36.9"), undefined);
  road.mark = "3.0";
  const later = resume(s);
  assert.equal(later.road.mark, "3.0");
  const left = sites[1][0],
    right = sites[1][1];
  assert.equal(Pilgrimage.trail(road).path.has(left), true);
  assert.equal(Pilgrimage.trail(road).path.has(right), false);
  const visit = (r, site) => Pilgrimage.enter(r, { site, band: [site.company], gift: site.gift });
  visit(road, left);
  assert.equal(road.mark, "3.0");
  visit(road, sites[2][0]);
  assert.equal(road.mark, undefined);
  visit(later.road, later.road.sites[1][1]);
  assert.equal(later.road.mark, undefined);
});

test("previewing both sites never opens a pack and only the chosen layout travels", () => {
  const s = game(109),
    pilot = Player.create("reader");
  assert.equal(Engine.planTowers(s, s.road.current), undefined);
  pilot.build(s);
  play(s, pilot);
  const slot = s.checkpoint();
  const original = shot(s);
  const positions = (q) => q.towers.map((t) => [t.x, t.y]);
  const saved = [];
  assert.equal(Engine.planTowers(s, s.road.current), undefined);
  for (const [i, offer] of s.road.offers.entries()) {
    const plan = Engine.planTowers(s, offer);
    const { view } = plan;
    const t = view.towers[0];
    const reference = Engine.create({ checkpoint: slot });
    assert.ok(reference.travel(offer.site.id));
    assert.deepEqual(positions(reference), plan.positions());
    assert.deepEqual(Cards.towerLive(view, t), Cards.towerLive(reference, reference.towers[0]));
    assert.deepEqual(Council.advise(view, t), Council.advise(reference, reference.towers[0]));
    assert.equal(view.openPack, undefined);
    assert.ok(view.towerError(t, view.player.x, view.player.y));
    const spare = Council.options(view, t, (p) => !view.towerError(t, p.x, p.y) && gap(p, t) > 20);
    assert.ok(spare.length);
    t.x = NaN;
    assert.equal(plan.apply(), false);
    plan.reset();
    assert.deepEqual(positions(reference), plan.positions());
    [t.x, t.y] = [spare[0].x, spare[0].y];
    assert.notDeepEqual(positions(reference), plan.positions());
    if (!i) assert.equal(s.checkpoint(), slot);
    assert.ok(plan.apply());
    saved.push(plan.positions());
    assert.deepEqual(Engine.planTowers(s, offer.early).positions(), saved[i]);
  }
  const marked = s.checkpoint();
  for (const [i, offer] of s.road.offers.entries()) {
    for (const ring of [false, true]) {
      const next = Engine.create({ checkpoint: marked }),
        unmarked = Engine.create({ checkpoint: slot });
      assert.deepEqual(shot(next), original);
      const chosen = next.road.offers[i];
      const at = Engine.planTowers(next, ring ? chosen.early : chosen);
      assert.deepEqual(at.positions(), saved[i]);
      const { view } = at;
      assert.ok(next.travel(offer.site.id, ring));
      assert.ok(unmarked.travel(offer.site.id, ring));
      assert.equal(next.road.layouts, undefined);
      assert.equal(at.apply(), false);
      assert.deepEqual(positions(next), saved[i]);
      assert.deepEqual(positions(Engine.create({ checkpoint: next.checkpoint() })), saved[i]);
      for (const [j, t] of next.towers.entries()) {
        assert.ok(t.body);
        assert.equal(next.towerError(t, t.x, t.y), "");
        assert.deepEqual(Cards.towerLive(view, view.towers[j]), Cards.towerLive(next, t));
      }
      assert.deepEqual(next.forecast, unmarked.forecast);
      assert.deepEqual(next.openPack(), unmarked.openPack());
    }
  }
  const bad = JSON.parse(marked);
  const front = s.road.offers[0],
    id = front.site.id;
  bad.layouts[id][0] = [0, 0];
  const rejected = Engine.create({ checkpoint: JSON.stringify(bad) });
  assert.ok(rejected.travel(id));
  assert.deepEqual(positions(rejected), Engine.planTowers(s, front).normal);
  bad.layouts[id][0] = [3];
  assert.throws(() => Engine.create({ checkpoint: JSON.stringify(bad) }));
  const reset = Engine.planTowers(s, front);
  reset.reset();
  assert.ok(reset.apply());
  assert.equal(s.road.layouts[id], undefined);
  assert.ok(s.road.layouts[s.road.offers[1].site.id]);
});

test("upgrade comparisons use live stats, respect hidden advice and spend nothing", () => {
  const Forge = require("../road/forge.js");
  const s = game();
  Player.create("reader").build(s, (cmd, ...args) => {
    if (cmd !== "begin") assert(s[cmd](...args));
  });
  assert.equal(s.phase, "build");
  const t = s.towers[0];
  assert.equal(s.towers.length, 1);
  s.ashes = 46;
  for (const type of Object.keys(G.TOWERS)) {
    t.type = type;
    for (let level = 1; level <= G.PACK.towerLevelCap; level++) {
      t.level = level;
      const before = s.checkpoint();
      const o = Forge.compare(s, t);
      const expected = Cards.towerLive(s, { ...t, level: o.to });
      assert.equal(o.from, level);
      assert.equal(o.to, Math.min(5, level + 1));
      assert.equal(o.price, G.PACK.upgradeCosts[level - 1]);
      assert.equal(o.after, level === 5 ? null : s.ashes - o.price);
      assert.equal(o.unlocks, level === 3);
      assert.equal(o.active, level >= 4);
      assert.equal(o.potential, type === "font" ? +expected.heal.toFixed(2) : Math.round(expected.dmg));
      assert.equal(o.production == null, type === "font");
      assert.equal(Forge.compare(s, t, false).production, null);
      assert.doesNotMatch(Forge.show(s, false), /undefined|NaN|estimated|damage\/s/i);
      const html = Forge.show(s, true);
      if (level === 4) assert.match(html, /disabled/);
      if (level === 5) assert.doesNotMatch(html, /data-improve/);
      assert.equal(s.checkpoint(), before);
    }
  }
});

test("the conductor shares one reading across frames and leaves the battle untouched", () => {
  const Hear = require("../road/premonition.js");
  let calls = 0;
  const scan = Hear.listenWith((x) => {
    calls++;
    assert.equal(x.length, 44);
    assert.ok(x.every(Number.isFinite));
    return [1, 1, 1, 1];
  });
  const s = game();
  const before = s.checkpoint();
  assert.equal(scan(s).pressure, 0);
  assert.equal(s.checkpoint(), before);
  const control = Player.create("reader");
  control.build(s);
  const first = scan(s);
  assert.equal(first.swell, 1);
  assert.equal(first.contact, 1);
  assert(first.pressure >= 0.6 && first.pressure <= 1);
  for (let i = 0; i < Hear.interval; i++) {
    assert.equal(scan(s), first);
    s.step({});
  }
  assert.equal(calls, 1);
  assert.notEqual(scan(s), first);
  assert.equal(calls, 2);
  const x = Hear.features(s);
  const z = scan(s);
  s.enemies.push({ type: "brute", x: s.player.x, y: s.player.y, r: 27, windT: 35, hiddenNow: true });
  assert.deepEqual(Hear.features(s), x);
  assert.deepEqual(Hear.listenWith(() => [1, 1, 1, 1])(s), z);
  s.enemies.pop();
  const other = { ...s, tick: 61 };
  scan(other);
  other.tick = 60;
  scan(other);
  other.wave++;
  scan(other);
  assert.equal(calls, 5);
  assert.equal(scan({ phase: "dying" }).pressure, 0);
});

test("the live thief evaluates all sixteen replies and locks its order before the draft", () => {
  const S = require("../road/stratagem.js");
  const s = game(92, { difficulty: "torment" });
  const announced = s.road.current.forecast;
  assert.equal(s.forecast, announced);
  assert.deepEqual(s.forecast, March.score(s, 1));
  const pilot = Player.create("reader");
  pilot.build(s);
  assert.equal(s.forecast, announced);
  play(s, pilot);
  assert.equal(s.phase, "road");
  const snap = s.checkpoint();
  const mix = S.habits(s);
  for (const [i, o] of s.road.offers.entries()) {
    const source = Chapter.choices(s, Pilgrimage.options(s)[i], {}, o.proposal)[0];
    const f = o.strategy;
    assert.deepEqual(f.orders, Raid.options(s, source));
    assert.deepEqual(f.mix, mix);
    const x = f.orders.map((r) => Raid.features(s, Raid.propose(s, source, r)));
    const matrix = S.assess(x);
    assert.deepEqual(matrix, f.matrix);
    assert.equal(matrix.length, 4);
    for (const row of matrix) {
      assert.equal(row.length, 4);
      assert(row.every((v) => v >= 0 && v <= 1));
    }
    assert.equal(S.compare(matrix, mix, true, 2).pick, f.pick);
    assert.equal(S.compare(matrix, S.prior, true, 2).pick, f.neutral);
    assert.deepEqual(o.raid, f.orders[f.pick]);
    assert.deepEqual(o.early.raid, o.raid);
    assert.equal(o.forecast.watch.edge, o.raid.i);
    assert.equal(o.forecast.watch.id, o.raid.j);
  }
  assert.equal(s.checkpoint(), snap);
  const selected = s.road.offers[0].early;
  const expected = JSON.stringify(Raid.events(selected));
  assert(s.travel(selected.site.id, true));
  pilot.build(s);
  assert.equal(JSON.stringify(Raid.events(s.road.current)), expected);
});

test("watching the last ParticleGAN evaluation leaves all live forward buffers alone", () => {
  let calls = 0, last;
  Nets.observe((model, input, output, weights) => {
    calls++;
    last = { model, input, output: Array.from(output), weights: weights && Array.from(weights) };
  });
  try {
    const zero = (words) => Buffer.alloc(Buffer.from(words, "base64").length).toString("base64");
    for (const [key, model] of Object.entries(models)) {
      if (!model.encode) continue;
      const { input } = reports[key].probe;
      const before = calls;
      const live = Nets.routed(model);
      const y = live(input);
      const snapshot = last;
      assert.equal(snapshot.model, model);
      assert.deepEqual(snapshot.input, input);
      const probe = Nets.routed(model, true).inspect(input, true);
      assert.deepEqual(snapshot.weights, probe.routing);
      assert.deepEqual(snapshot.output, probe.output);
      // Set every routing logit to zero in a second model. The decoder
      // should see exactly the mean of all rows in the learned table.
      const unweighted = { ...model, query: [...model.query], mass: zero(model.mass) };
      unweighted.query[2] = zero(unweighted.query[2]);
      const equal = Nets.routed(unweighted, true)(input);
      equal.forEach((v, i) => close(v, probe.uniform[i], 1e-11));
      assert.ok(snapshot.output.some((v,i) => v !== equal[i]), key);
      assert.equal(calls, before + 1);
      assert.deepEqual(Array.from(y), snapshot.output);
      assert.deepEqual(Array.from(live(input)), snapshot.output);
    }
    const model = models.masonry;
    const y = Nets.draw(model)(() => 0.25);
    assert.equal(last.model, model);
    assert.equal(last.weights, null);
    assert.equal(last.input, model.rows / 4);
    assert.deepEqual(last.output, Array.from(y));
  } finally {
    Nets.observe(null);
  }
});
