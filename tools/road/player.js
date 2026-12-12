/* The simulated pilgrim reads the same two offers a player sees. Its
   lookahead values future destinations, never future layouts or packs.
   Also works in replay tools in a browser. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../../balance.js"),
      require("../tactician.js"),
      require("../bot.js"),
      require("../../hunt/knight.js"),
      require("../../road/cords.js"),
      require("../../road/council.js"),
      require("../../road/calls.js"),
      require("../../road/embers.js"),
    );
  else
    root.RoadPlayer = build(
      root.GRIM,
      root.Tactician,
      root.TestPlayer,
      root.ParticleKnight,
      root.RoadCords,
      root.RoadCouncil,
      root.RoadCalls,
      root.RoadEmbers,
    );
})(globalThis, function (G, T, B, weights, Cords, Council, Calls, Embers) {
  "use strict";
  // Extend the frozen knight only on the new terrain. Never inspect a
  // target before a rope is drawn, nor a hazard before its warning.
  function readGround(s, defending, period) {
    const p = s.player;
    const hazards = [];
    const field = s.map.field;
    if (field?.kind === "vent") {
      for (const [i, spot] of field.marks.entries()) {
        const time = field.remaining(s.tick, i);
        if (time <= 60) hazards.push({ time: time / 60, spot });
      }
    }
    if (!s.cords?.length && !hazards.length) return null;
    const danger = (q, t) =>
      hazards.some((h) => Math.hypot(q.x - h.spot.x, q.y - h.spot.y) < field.radius + 8 && h.time < t);
    const rope = s.cords?.map((c) => ({ c, d: Cords.distance(c, p) })).sort((a, b) => a.d - b.d)[0];
    return (q, jump) => {
      let v = danger(q, period + 0.12) ? -5 : danger(q, 0.53) ? -1 : 0;
      if (!rope) return v;
      const future = Cords.distance(rope.c, q);
      let cut = future <= 21;
      if (jump)
        for (let i = 1; !cut && i < 5; i++)
          cut = Cords.distance(rope.c, { x: p.x + ((q.x - p.x) * i) / 5, y: p.y + ((q.y - p.y) * i) / 5 }) < 20;
      const close = Math.min(1, 149 / rope.d);
      v += Math.max(-1, Math.min(1, (rope.d - future) / 42)) * (defending ? 0.66 : 1.67) * close;
      if (cut) v += defending ? 1.8 : 3.4;
      return v;
    };
  }
  function respond(s, defending, period) {
    const ground = readGround(s, defending, period),
      call = s.hunt?.call;
    const reply = call?.reply ? Calls.reply(s, call.reply) : null;
    if (!reply) return ground;
    if (!ground) return reply;
    return (q, jump) => ground(q, jump) + reply(q, jump);
  }
  // Take only the suggestions a human receives on selecting a tower.
  // When there is no second mark, all three policies follow the skull.
  function suggest(kind) {
    return (s, t) => {
      const [crowd, guard] = Council.advise(s, t);
      if (!guard || kind === "crowd") return crowd;
      if (kind === "guard") return guard;
      const sentries = s.towers
        .filter((o) => o !== t && o.type !== "font")
        .filter((o) => Council.forecast(s, o, o).coverage >= 0.5);
      return sentries.length || t.type === "pyre" ? crowd : guard;
    };
  }
  function prefer(s, usual) {
    const forecast = Embers.compare(s);
    if (!forecast) return usual;
    const old = forecast.ranked.find((r) => r.index === usual);
    // A late draft only needs to keep the knight alive until the bell.
    // At the outset retain a long-term plan when the difference is small.
    const edge = old.loss - forecast.ranked[0].loss;
    return edge >= (s.wave === 9 ? 0 : s.wave < 3 ? 0.025 : 0.012) ? forecast.index : usual;
  }
  const profiles = {
    skull: { terrain: readGround, suggest: suggest("crowd") },
    flame: { terrain: readGround, suggest: suggest("guard") },
    mixed: { terrain: readGround, suggest: suggest("mixed") },
    reader: { terrain: readGround },
    double: { terrain: respond, prefer },
    counsel: { terrain: readGround, prefer },
    patient: { terrain: readGround, every: 18 },
    touch: { terrain: readGround, every: 18, auto: true },
    adept: {},
    step: { every: 18 },
    veteran: { motion: "counter" },
    walker: { motion: "pilgrim" },
    guard: { motion: "counter", layout: "core" },
    easy: { motion: "pilgrim", layout: "core", noWalls: true },
    auto: { auto: true },
    slow: { auto: true, every: 22 },
    keep: { stationary: true },
    center: { layout: "core" },
    towers: { layout: "perches" },
    bare: { noWalls: true },
    neglect: { ignoreFire: true },
    blind: { layout: "core", noWalls: true, ignoreFire: true },
  };
  const number = (s, k) => s.towers.filter((t) => t.type === k).reduce((sum, t) => sum + t.level, 0);
  function strength(s, band) {
    if (!band) return 0;
    const power = {
      w: 1.25 - 0.16 * number(s, "bell") - 0.05 * number(s, "frost"),
      b: 1.06 - 0.09 * number(s, "gallows") - 0.06 * s.player.pierce,
      h: 0.82 - 0.11 * number(s, "pyre") - 0.06 * number(s, "spire"),
      c: 1.17 - 0.06 * number(s, "frost") - 0.05 * number(s, "gallows"),
      p: 1.08 - 0.09 * number(s, "pyre") - 0.06 * s.player.pierce,
    };
    return Math.max(0.16, power[band.code]);
  }
  function reward(s, gift) {
    const p = s.player;
    const missing = p.maxHp - p.hp;
    const value = {
      guard: Math.min(1.65, 0.045 * missing),
      forge: 1.19,
      coin: 1.11 - Math.min(0.51, s.ashes / 220),
      relic: s.owned.ward && s.owned.chalice ? 0.56 : 1.09,
      rampart: s.towers.length < 3 ? 1.16 : 0.86,
      steel: 1.04,
      power: 0.3 + Math.min(0.63, 0.17 * s.towers.length),
      storm: 0.48 + Math.min(0.59, p.dmg * p.rate * 0.0045),
      hush: 0.69,
    };
    return value[gift] || 0;
  }
  function cost(s, plan, depth = 1) {
    const { gift, site, passed, forecast } = plan;
    let score = reward(s, gift) - strength(s, passed) * 0.88 - strength(s, site.company) * 0.28;
    if (forecast) {
      const danger = forecast.watch;
      if (danger) {
        const nearest = plan.map.seats.filter((pt) => Math.hypot(pt.x - danger.x, pt.y - danger.y) < 245);
        const weight = s.lights.filter(Boolean).length === 1 ? 2.1 : 1;
        score += weight * (nearest.length * 0.21 - (0.32 * plan.survey.walks[danger.id]) / 560);
      }
      score += 0.23 * (plan.survey.high - plan.survey.core) + 0.26 * plan.survey.value;
      if (plan.map.field.kind === "vent") score -= 0.09;
      if (plan.map.field.kind === "echo" && s.towers.length >= 3) score += 0.09;
    }
    if (depth && site.exits.length === 2) {
      const exits = site.exits.map((j) => s.road.sites[site.night][j]);
      const future = exits.map((item, j) =>
        cost(s, { site: item, gift: item.gift, passed: exits[1 - j].company }, depth - 1),
      );
      score += 0.52 * Math.max(...future);
    }
    return score;
  }
  function choose(s, style = "read") {
    const list = s.road.offers;
    if (list.length === 1) return list[0];
    const at = { left: 0, right: 1, random: +(G.rng(s.seed ^ Math.imul(s.wave, 0x734e7b3))() >= 0.5) }[style];
    if (at != null) return list[at];
    const value = (o) => (style === "greed" ? reward(s, o.gift) : cost(s, o, 2));
    const choice = value(list[1]) > value(list[0]) ? list[1] : list[0];
    if (style === "early") return choice.early;
    if (style === "careful" && reward(s, choice.gift) < 0.83 && strength(s, choice.passed) > 0.72)
      return choice.early;
    return choice;
  }
  function create(profile = "adept", route = "read", config = {}) {
    let control;
    if (B.profiles.includes(profile) && !Object.hasOwn(profiles, profile))
      control = {
        interval: B.interval(profile),
        build: (s) => B.build(s, profile),
        steer: (s) => B.steer(s, profile),
      };
    else {
      if (!Object.hasOwn(profiles, profile)) throw Error("Unknown controller " + profile);
      control = T.create({ weights, recover: true, ...profiles[profile], ...config });
    }
    return { ...control, choose: (s) => choose(s, route) };
  }
  return { profiles, create, choose, cost, respond };
});
