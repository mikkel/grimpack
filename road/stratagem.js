/* A thief gets one order. Compare four ways of moving the same
   company with four possible player replies. The defender will see the
   choice, so a good attack still needs to leave a playable answer.
   The only player history kept is the formation visible during battle. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../cards.js"),
      require("../procession.js"),
      require("./nets.js"),
      require("./trained.js"),
      require("./survey.js"),
      require("./raid.js"),
    );
  else
    root.RoadStratagem = build(
      root.GrimCards,
      root.Procession,
      root.RoadNets,
      root.RoadModels,
      root.RoadSurvey,
      root.RoadRaid,
    );
})(globalThis, function (Cards, March, Nets, Models, Survey, Raid) {
  "use strict";
  const clip = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
  const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0);
  const utility = [0.36, 0.32, 0.22, 0.1];
  const prior = [0.45, 0.2, 0.2, 0.15];
  const read = Models.raid && Nets.routed(Models.raid);

  function formation(s) {
    const posts = s.towers.map((t) => ({
      type: t.type,
      x: t.x - s.map.circle.x,
      y: t.y - s.map.circle.y,
      seat: s.map.seats.indexOf(s.map.perch(t.x, t.y)),
    }));
    const view = s.towers.filter((t) => t.type !== "font").map((t) => March.survey(s, t, Cards.towerLive(s, t)));
    return {
      posts,
      // Count a lane only if at least 40px of the flight is in sight.
      watch: !!s.forecast.watch,
      guard: view.filter((v) => v.thief).length / Math.max(1, view.length),
      chain: s.wires.some((line) => March.intercept(line, s.forecast.watch)),
    };
  }

  function habits(s) {
    let mix = prior.slice(),
      last;
    for (const night of s.stats.nights) {
      const row = night.formation;
      if (!row) continue;
      let moved = 0,
        still = 0;
      for (const t of row.posts) {
        const old = last?.posts.find((o) => o.type === t.type);
        if (!old) continue;
        if ((t.seat >= 0 && t.seat === old.seat) || Math.hypot(t.x - old.x, t.y - old.y) < 35) still++;
        else moved++;
      }
      last = row;
      if (!row.watch) continue;
      const stay = (still + 0.4) / (still + moved + 1),
        guard = row.guard,
        wall = +row.chain;
      const beliefs = [
        0.28 + 0.34 * (1 - stay) + 0.23 * wall,
        0.12 + 0.9 * stay,
        0.1 + 0.6 * (1 - guard) * (1 - 0.5 * wall),
        0.1 + 0.78 * guard,
      ];
      const mass = beliefs.reduce((x, y) => x + y);
      mix = mix.map((k, i) => 0.55 * k + (0.45 * beliefs[i]) / mass);
    }
    return mix;
  }

  // Rows belong to the thief, columns to the defender. Measure both the
  // attacker's ability to exploit a repeated defense and the cost of
  // committing openly instead of mixing. The hidden game is a reference
  // value only. Every actual attack is announced before shopping.
  function compare(matrix, mix, hard, night) {
    const game = Survey.contest(matrix, 96);
    const expected = matrix.map((row) => dot(row, mix));
    const bestReply = matrix.map((row) => Math.min(...row));
    const exposed = Math.max(...bestReply);
    const hold = matrix[0].map((_, i) => Math.max(...matrix.map((row) => row[i])));
    const change = Math.min(...hold) - exposed;
    const target = hard ? 0.31 + 0.023 * night : 0.16 + 0.016 * night;
    const values = matrix.map((row, i) => {
      const belief = expected[i];
      const out = belief - bestReply[i];
      const spread = Math.max(...row) - bestReply[i];
      const lost = Math.max(0, bestReply[i] - (hard ? 0.49 : 0.29));
      if (!hard) return -0.86 * Math.abs(belief - target) + 0.44 * out + 0.2 * spread - 1.2 * lost;
      return (
        0.7 * belief +
        0.3 * bestReply[i] +
        0.38 * out +
        0.16 * spread -
        1.9 * lost -
        0.48 * Math.max(0, belief - target)
      );
    });
    const pick = values.indexOf(Math.max(...values));
    const value = values[pick];
    // Keep this term modest. It separates closely matched floors in
    // the structural solver and can never override reachability checks.
    const quality = 0.95 * clip(value, -0.2, 0.6) + 0.45 * clip(change, 0, 0.22) + 0.2 * (game.value - exposed);
    return {
      pick,
      quality,
      saddle: game.value,
      low: game.lower,
      high: game.upper,
      exposed,
      change,
      expected: expected[pick],
      answer: bestReply[pick],
      spread: Math.max(...matrix[pick]) - bestReply[pick],
    };
  }

  function choose(s, plan, mix, settings = {}) {
    if (settings.raids === false || !plan.site.company || !plan.assault.thief) return plan;
    const orders = Raid.options(s, plan);
    if (Number.isInteger(settings.order))
      return Raid.propose(
        s,
        plan,
        orders.find((o) => o.form === settings.order),
      );
    if (!read) return plan;
    const trials = orders.map((r) => Raid.propose(s, plan, r));
    const matrix = trials.map((variant) => {
      const x = Raid.features(s, variant);
      return Raid.styles.map((style) => {
        const forecast = read(Raid.context(x, style));
        return dot(
          utility,
          Array.from(forecast, (v) => clip(v)),
        );
      });
    });
    const result = compare(matrix, mix, !!s.diff.vengeance, plan.site.night);
    const best = trials[result.pick];
    best.strategy = { ...result, mix, matrix, orders };
    return best;
  }
  return { formation, habits, compare, choose, prior: prior.slice(), utility: utility.slice() };
});
