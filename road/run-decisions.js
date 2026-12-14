/* The viewer asks a disposable worker to replay ONE of its own dawns.
   Use the same imports as the branch viewer. Only the shipped decision
   is ever applied. The other forward sees the same state at the same
   tick. It has its own decoder scratch, stats and projectile records. */
"use strict";
importScripts("run-trials.js?v=25.0.0");
(() => {
  const W = RoadWitness;
  const read = (key) => {
    const probe = RoadNets.routed(RoadModels[key], true);
    return (input) => probe.inspect(input, true).uniform;
  };
  // Volley and Stalker bind their predictors when the script loads.
  // Instantiate their unmodified factories a second time in this worker
  // with an equal-weight decoder. Keep the originals for the real replay.
  function alternatives() {
    const live = { RoadNets, RoadVolley, RoadStalker };
    try {
      self.RoadNets = {
        ...RoadNets,
        routed(model) {
          const probe = live.RoadNets.routed(model, true);
          return (x) => probe.inspect(x, true).uniform;
        },
      };
      importScripts("volley.js?v=25.0.0", "stalker.js?v=25.0.0");
      return { volley: RoadVolley.create, eyes: RoadStalker.create };
    } finally {
      Object.assign(self, live);
    }
  }
  const pt = ({ x, y }) => [x, y];
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const title = (k) => GRIM.CARD[k]?.name || GRIM.ENEMIES[k]?.name || (k === "knight" ? "Knight" : k);
  function direction(c) {
    const name = [c.y < 0 ? "north" : c.y > 0 ? "south" : "", c.x < 0 ? "west" : c.x > 0 ? "east" : ""].join(
      "",
    );
    return (c.dash ? "Dash " : c.knell ? "Toll · " : "") + (name || "hold still");
  }
  self.onmessage = ({ data: { dawn, options, night, key } }) => {
    const results = [];
    const model = RoadModels[key];
    const equal = read(key);
    let decisions = 0,
      evaluations = 0;
    const record = (s, event, x) => {
      results.push({ tick: s.tick, ...event, input: Array.from(x) });
    };
    RoadNets.observe((m) => {
      if (m === model) evaluations++;
    });
    if (key === "opportunity" || key === "stride") {
      const create = RoadVolley.create;
      const other = key === "opportunity" ? alternatives() : null;
      RoadVolley.create = (s, rules) => {
        const live = create(s, rules);
        const test = other?.volley(s, rules);
        let next;
        return {
          ...live,
          begin() {
            test?.begin();
            return live.begin();
          },
          select(from, range, type, stats) {
            const count = evaluations;
            const a = live.select(from, range, type, stats);
            if (key === "opportunity" && count !== evaluations) {
              decisions++;
              const b = test.select(from, range, type, stats);
              if (a !== b) {
                const features = RoadSight.opportunity(s, a, from, gap(a, from) / stats.boltSpeed).features;
                record(
                  s,
                  {
                    type,
                    origin: pt(from),
                    live: pt(a),
                    fixed: pt(b),
                    left: title(a.type),
                    right: title(b.type),
                  },
                  features,
                );
              }
            }
            return a;
          },
          intercept(from, e, type, stats, time) {
            next = null;
            const count = evaluations;
            const point = live.intercept(from, e, type, stats, time);
            if (key === "stride" && evaluations !== count) {
              // The engine's ordinary velocity lead, including the wall
              // check. Do not change the shot or spend its turn budget.
              const t = Math.min(0.32, time) * 0.72;
              let base = { x: e.x + e.vx * t, y: e.y + e.vy * t };
              if (!stats.high && s.map.blocked(from.x, from.y, base.x, base.y)) base = e;
              next = { point: point || base, base, from, e, type, time };
            }
            return point;
          },
          launch(bolt, spread) {
            const v = next;
            next = null;
            live.launch(bolt, spread);
            if (!v || spread) return;
            if (gap(bolt.end, v.point) > 1e-7) throw Error("Aim does not match the launched shot");
            decisions++;
            const delta = gap(v.point, v.base);
            if (delta < 8) return;
            record(
              s,
              {
                type: v.type,
                origin: pt(v.from),
                live: pt(v.point),
                fixed: pt(v.base),
                delta,
                enemy: title(v.e.type),
              },
              RoadSight.stride(s, v.e, v.time).features,
            );
          },
        };
      };
    } else if (key === "footwork") {
      const choose = RoadPlayer.profiles.double.footwork;
      RoadPlayer.profiles.double.footwork = (view) => {
        const count = evaluations;
        const a = choose(view);
        if (evaluations === count) return a;
        decisions++;
        const b = RoadFootwork.select(view, equal);
        if (direction(a) !== direction(b)) {
          const c = view.choices.find((c) => c.input === a),
            d = view.choices.find((c) => c.input === b);
          // Commands are chosen just before step advances the clock.
          record(
            view.s,
            {
              tick: view.s.tick + 1,
              origin: pt(view.s.player),
              live: pt(c.dest),
              fixed: pt(d.dest),
              left: direction(a),
              right: direction(b),
            },
            RoadFootwork.features(view, c),
          );
        }
        return a;
      };
    } else if (key === "cord") {
      const create = RoadCords.create;
      RoadCords.create = (s, ...args) => {
        const live = create(s, ...args);
        return {
          ...live,
          cast(ticket) {
            if (!ticket.leader || !ticket.company) return live.cast(ticket);
            const rows = s.towers
              .filter((t) => t.type !== "font" && !s.cords.some((c) => c.tower === t))
              .map((t) => {
                const input = RoadSeer.cord(s, t);
                const [harm, priority] = equal(input);
                return { t, input, value: harm + 0.45 * priority };
              });
            const before = s.cords.length;
            const result = live.cast(ticket);
            if (rows.length > 1 && s.cords.length > before) {
              decisions++;
              const { tower: a, from } = s.cords.at(-1);
              const b = rows.reduce((v, r) => (r.value > v.value ? r : v)).t;
              if (a !== b)
                record(
                  s,
                  { origin: pt(from), live: pt(a), fixed: pt(b), left: title(a.type), right: title(b.type) },
                  rows.find((v) => v.t === a).input,
                );
            }
            return result;
          },
        };
      };
    } else if (key === "pursuit" || key === "calls") {
      const create = RoadCampaign.eye;
      const shadow = key === "pursuit" ? alternatives() : null;
      RoadCampaign.eye = (s, ...args) => {
        const eye = create(s, ...args);
        if (key === "calls") {
          const signal = eye.calls.signal;
          let previous;
          eye.calls.signal = (tick, o) => {
            const a = signal(tick, o);
            if (a && a !== previous) {
              previous = a;
              decisions++;
              const raw = RoadCalls.vector(o);
              const b = RoadCalls.weigh(raw, equal);
              if (a.card.row !== b.row)
                record(
                  s,
                  { origin: pt(o), left: a.card.name, right: RoadCalls.orders[b.row].name },
                  RoadCalls.formation(raw),
                );
            }
            return a;
          };
          return eye;
        }
        const saved = new WeakMap(),
          alternate = shadow.eyes(s, ...args);
        return {
          ...eye,
          sample(o, base) {
            const x = eye.sample(o, base);
            saved.set(x, o);
            return x;
          },
          forecast(input, base) {
            const a = eye.forecast(input, base),
              b = alternate.forecast(input, base);
            const at = saved.get(input),
              delta = Math.hypot(a[2] - b[2], a[3] - b[3]);
            const target = (v) => [at.x + v[2], at.y + v[3]];
            decisions++;
            if (delta >= 8)
              record(s, { origin: pt(at), live: target(a), fixed: target(b), delta, at: at.tick }, input);
            return a;
          },
        };
      };
    } else throw Error("Unknown decision");
    const post = +(options.posts?.[night - 1] || 0);
    const fight = W.trial(dawn, options, "posts", post, true);
    let turn;
    do {
      turn = fight.next();
    } while (!turn.done);
    const { site, first } = turn.value;
    self.postMessage({
      key,
      night,
      site,
      decisions,
      evaluations,
      results,
      outcome: { ticks: first.ticks, cleared: first.cleared, hurt: first.hurt, loss: first.loss },
    });
    self.close();
  };
})();
