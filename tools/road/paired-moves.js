/* Compare two decisions on the *same* input at the instant it matters.
   Only the shipped choice reaches the simulation. The alternative is the
   same E22 decoder driven by an equal mixture of its learned particle rows.
   The release report cross-checks the unaltered fight and all six call
   counts against the independent routing experiment. No browser hooks. */
"use strict";
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { isMainThread, parentPort } = require("node:worker_threads");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { bundle, selection, fixed } = require("./routing-trials.js");
const { measured } = require("./revision.js");
const models = require("../../road/trained.js"),
  Nets = require("../../road/nets.js");
const protocol = createHash("sha256").update(readFileSync(__filename)).digest("hex");
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const point = (p) => [+p.x.toFixed(3), +p.y.toFixed(3)];
const degrees = (u, v) => Math.abs((Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y) * 180) / Math.PI);
const move = (v) => [v.x || 0, v.y || 0, +!!v.dash, +!!v.knell];
const order = (a, b) => a.some((x, i) => x !== b[i]);
const sum = (d, key, x = 1) => {
  d[key] = (d[key] || 0) + Number(x);
};
function record(d, name, changed, s, what) {
  const row = (d[name] ??= { n: 0, changed: 0 });
  row.n++;
  if (changed) {
    row.changed++;
    if (what && !row.example) row.example = { tick: s.tick, ...what() };
  }
  return row;
}
function observe(d, key, s, a, b, live, flat, origin) {
  const shift = gap(live, flat);
  const row = record(d, key, shift >= 8, s, () => ({
    from: point(origin),
    live: point(live),
    fixed: point(flat),
  }));
  sum(row, "distance", shift);
  sum(row, "overTile", shift >= 40);
  if (a && b) {
    const x = gap(a, live),
      y = gap(b, flat);
    sum(row, "errorLive", x);
    sum(row, "errorFixed", y);
    sum(row, "better", x < y);
    sum(row, "worse", x > y);
  }
  return row;
}
// The game uses this conventional velocity lead if a network cannot
// see a clear shot. The check below verifies the actual launched endpoint.
function fallback(from, e, s, stats, time) {
  const t = Math.min(0.32, time) * 0.72;
  const x = e.x + e.vx * t,
    y = e.y + e.vy * t;
  if (!stats.high && s.map.blocked(from.x, from.y, x, y)) return { x: e.x, y: e.y };
  return { x, y };
}
function error(row, key, actual, guess, ordinary) {
  const live = gap(actual, guess),
    base = gap(actual, ordinary);
  sum(row, key, base);
  sum(row, key + "Better", live < base);
  sum(row, key + "Worse", live > base);
}
function install() {
  // Install in a fresh worker before the engine or Player loads.
  assert.ok(!require.cache[require.resolve("../../engine.js")]);
  const normal = Nets.routed;
  const ids = new Map(selection.map((k) => [models[k], k]));
  const averaged = Object.fromEntries(selection.map((k) => [k, normal(fixed(models[k]))]));
  const installed = new Set();
  let d,
    alternate = false;
  const alt = (fn) => {
    assert.ok(!alternate);
    alternate = true;
    try {
      return fn();
    } finally {
      alternate = false;
    }
  };
  Nets.routed = (model, quiet) => {
    const key = ids.get(model),
      base = normal(model, quiet);
    if (!key) return base;
    installed.add(key);
    return Object.assign((x) => {
      if (alternate) return averaged[key](x);
      if (d) d.reads[key]++;
      return base(x);
    }, base);
  };
  const Volley = require("../../road/volley.js");
  const Foot = require("../../road/footwork.js");
  const Stalker = require("../../road/stalker.js");
  const Calls = require("../../road/calls.js");
  const Cords = require("../../road/cords.js");
  const Seer = require("../../road/seer.js");
  Nets.routed = normal;
  assert.deepEqual(installed, new Set(selection));
  let future;
  function due(at, fn) {
    let list = future.get(at);
    if (!list) future.set(at, (list = []));
    list.push(fn);
  }

  // The second controller has its own book of fired shots. It sees the
  // real reservations and positions. Only its own scratch counters change.
  const factory = Volley.create;
  Volley.create = (s, settings) => {
    const active = factory(s, settings),
      test = factory(s, settings);
    let pending;
    return {
      ...active,
      begin() {
        test.begin();
        return active.begin();
      },
      select(from, range, type, stats) {
        const n = d.reads.opportunity;
        const a = active.select(from, range, type, stats);
        if (d.reads.opportunity !== n) {
          const b = alt(() => test.select(from, range, type, stats));
          const changed = a !== b;
          const row = record(d, "target", changed, s, () => ({
            type,
            from: point(from),
            live: [a.type, ...point(a)],
            fixed: [b.type, ...point(b)],
          }));
          sum(row, type);
          sum(row, type + "Swaps", changed);
        }
        return a;
      },
      intercept(from, e, type, stats, time) {
        pending = null;
        const n = d.reads.stride;
        const a = active.intercept(from, e, type, stats, time);
        if (n === d.reads.stride) return a;
        const b = alt(() => test.intercept(from, e, type, stats, time));
        const who = () => ({
          type,
          enemy: e.type,
          from: point(from),
          live: a && point(a),
          fixed: b && point(b),
        });
        record(d, "blocked", !!a !== !!b, s, who);
        const base = fallback(from, e, s, stats, time);
        pending = { time, base, e, live: a || base, flat: b || base };
        // Use the actual point returned to shoot, before any side-bolt
        // spread. A blocked lead switches to the engine's fallback.
        if (a && b) {
          const row = observe(d, "lead", s, null, null, a, b, from);
          const deg = degrees({ x: a.x - from.x, y: a.y - from.y }, { x: b.x - from.x, y: b.y - from.y });
          sum(row, "angle", deg);
          sum(row, "half", deg >= 0.5);
          sum(row, "five", deg >= 5);
        }
        return a;
      },
      launch(b, spread) {
        const result = active.launch(b, spread);
        if (!pending) return result;
        const { time, base, e, live, flat } = pending;
        pending = null;
        assert.equal(live.x, b.end.x);
        assert.equal(live.y, b.end.y);
        // A multishot fan has one central shot. Area shells also pull
        // their center toward a crowd. Keep those two aims separate.
        if (!spread) {
          const area = b.type === "pyre";
          const row = observe(d, area ? "shell" : "shot", s, null, null, live, base, b);
          const angle = degrees({ x: live.x - b.x, y: live.y - b.y }, { x: base.x - b.x, y: base.y - b.y });
          sum(row, "half", angle >= 0.5);
          sum(row, "five", angle >= 5);
          const when = s.tick + Math.max(1, Math.round(time * 60));
          // Check a future position only when the same target remains
          // alive. This subset can be biased by successful live hits.
          // No shadow projectile is ever added to the game.
          due(when, () => {
            if (e.dead || !s.enemies.includes(e)) return;
            const hit = observe(d, area ? "shellError" : "shotError", s, e, e, live, flat, b);
            error(hit, "simple", e, live, base);
          });
        }
        return result;
      },
      steer(b) {
        if (!b.steer || s.tick < b.nextRead) return active.steer(b);
        const other = { ...b },
          n = d.reads.stride;
        active.steer(b);
        if (n === d.reads.stride) return;
        alt(() => test.steer(other));
        const delta = degrees({ x: b.vx, y: b.vy }, { x: other.vx, y: other.vy });
        const row = record(d, "turn", delta >= 0.5, s, () => ({
          type: b.type,
          at: point(b),
          angle: +delta.toFixed(3),
        }));
        sum(row, "angle", delta);
        sum(row, "overTwo", delta >= 2);
      },
      wait(t, near, stats) {
        const n = d.reads.stride;
        const a = active.wait(t, near, stats);
        if (n !== d.reads.stride) {
          const b = alt(() => test.wait(t, near, stats));
          record(d, "bell", a !== b, s, () => ({ at: point(t), live: a, fixed: b }));
        }
        return a;
      },
    };
  };
  const step = Foot.select;
  Foot.select = (view, ...args) => {
    const n = d.reads.footwork;
    const a = step(view, ...args);
    if (n !== d.reads.footwork) {
      const x = move(a),
        y = move(step(view, averaged.footwork));
      const row = record(d, "step", order(x, y), view.s, () => ({ live: x, fixed: y }));
      sum(row, "dash", x[2] !== y[2]);
      sum(row, "vsBase", order(x, move(view.winner)));
    }
    return a;
  };
  const eyes = Stalker.create;
  Stalker.create = (s, ...args) => {
    const eye = eyes(s, ...args);
    assert.ok(eye.direct && eye.calls);
    const seen = new WeakMap();
    const before = eye.calls.signal;
    let latest;
    eye.calls.signal = (tick, o) => {
      const answer = before(tick, o);
      if (answer && answer !== latest) {
        latest = answer;
        const { row, reply } = answer.card;
        const next = Calls.weigh(Calls.vector(o), averaged.calls);
        const mark = record(d, "call", row !== next.row, s, () => ({ live: row, fixed: next.row }));
        sum(mark, "answers", reply !== next.column);
      }
      return answer;
    };
    return {
      ...eye,
      sample(o, base) {
        const input = eye.sample(o, base);
        seen.set(input, o);
        return input;
      },
      forecast(input, base) {
        const a = eye.forecast(input, base);
        const b = alt(() => eye.forecast(input, base));
        const start = seen.get(input);
        assert.ok(start && s.tick > start.tick);
        for (const [j, t] of [30, 60, 90].entries()) {
          const aim = (vec) => ({ x: start.x + vec[2 * j], y: start.y + vec[2 * j + 1] });
          const live = aim(a),
            flat = aim(b);
          observe(d, "sight" + t, s, null, null, live, flat, start);
          const inertia = { x: start.x + (start.vx * t) / 60, y: start.y + (start.vy * t) / 60 };
          due(start.tick + t, () => {
            const row = observe(d, "error" + t, s, s.player, s.player, live, flat, start);
            error(row, "inertia", s.player, live, inertia);
            error(row, "still", s.player, live, start);
          });
        }
        return a;
      },
    };
  };
  const cord = Cords.create;
  Cords.create = (s, ...args) => {
    const live = cord(s, ...args);
    return {
      ...live,
      cast(ticket) {
        if (!ticket.leader || !ticket.company) return live.cast(ticket);
        const ready = s.towers.filter((t) => t.type !== "font" && !s.cords.some((r) => r.tower === t));
        const rows = ready.map((t) => {
          const [damage, priority] = averaged.cord(Seer.cord(s, t));
          return { t, value: damage + 0.45 * priority };
        });
        const old = s.cords.length;
        const result = live.cast(ticket);
        if (rows.length > 1) {
          assert.equal(s.cords.length, old + 1);
          const a = s.cords.at(-1).tower;
          const b = rows.reduce((best, r) => (best.value >= r.value ? best : r)).t;
          record(d, "cord", a !== b, s, () => ({ live: a.type, fixed: b.type }));
        }
        return result;
      },
    };
  };
  const { play } = require("./study.js");
  return (job) => {
    const nights = [];
    const game = play(job, (s, phase) => {
      if (phase === "entry") {
        future = new Map();
        d = {
          night: s.wave + 1,
          site: s.road.current.site.id,
          reads: Object.fromEntries(selection.map((k) => [k, 0])),
        };
        nights.push(d);
      } else if (phase === "step") {
        const f = future.get(s.tick);
        if (f) {
          for (const next of f) next();
          future.delete(s.tick);
        }
      }
    });
    for (const [i, night] of game.nights.entries()) {
      nights[i].outcome = [
        +night.done,
        night.loss,
        night.stolen,
        night.hpOut,
        night.min,
        night.sec,
        night.shots,
        night.landed,
        night.reassigned,
        night.turned,
      ];
    }
    d = null;
    return { ...job, bundle, won: game.won, nights };
  };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7385000" },
      count: { type: "string", default: "180" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const jobs = Array.from({ length: +v.count }, (_, i) => ({
    id: "paired-moves",
    seed: +v.start + i,
    profile: "double",
    diff: "torment",
    route: "counsel",
    protocol,
  }));
  await require("./study.js").runBatch(jobs, v, __filename, 4);
}
if (require.main === module) {
  if (isMainThread)
    main().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
  else {
    const inspect = install();
    parentPort.on("message", (job) => parentPort.postMessage(measured(inspect(job))));
  }
}
module.exports = { record, protocol, point, gap, move, degrees, observe, install, fallback };
