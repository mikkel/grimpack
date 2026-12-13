/* The same Ashen Double on two paths. Only tower priority on the first
   night is forced. Later decisions use each knight's own history. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../engine.js"),
      require("../road/witness.js"),
      require("../cards.js"),
      require("../balance.js"),
      require("../road/council.js"),
    );
  else root.TwinWatch = build(root.GrimEngine, root.RoadWitness, root.GrimCards, root.GRIM, root.RoadCouncil);
})(globalThis, function (E, W, C, G, Council) {
  "use strict";
  const wounds = (s) => Object.values(s.stats.received).reduce((a, b) => a + b, 0);
  const over = (s) => s.phase === "win" || s.phase === "dying" || s.phase === "over";
  // Use exactly the spectator's opening, including its last barricade.
  // Stop the iterator at the first yield, before the knight takes a step.
  function opening(dawn, options) {
    let seal;
    const prepare = W.recording(dawn, options, (v) => {
      seal = v;
    });
    const first = prepare.next();
    prepare.return();
    if (!seal || first.done || first.value.tick !== 0) throw Error("Expected an opening defense");
    const build = E.create({ checkpoint: seal });
    const towers = build.towers.map((t) => {
      const live = C.towerLive(build, t);
      const read = Council.forecast(build, t, { x: t.x, y: t.y });
      return {
        type: t.type,
        level: t.level,
        name: G.CARD[t.type].name,
        x: t.x,
        y: t.y,
        range: Math.round(live.range),
        coverage: read.coverage ?? null,
        heal: live.heal,
      };
    });
    return { dawn, options, seal, build, towers, night: build.wave + 1 };
  }
  // Draw the quiet placement before play. Each branch then gets an
  // independent engine, exactly as if the player had opened Practice.
  function watch(start, notify) {
    let duel, firstHit, firstTheft;
    const damage = start.build.stats.damage;
    const sawHit = start.build.stats.hits;
    const oldFires = start.build.stats.stolen;
    function restart() {
      duel = W.revisit(start.seal, true, notify);
      firstHit = firstTheft = null;
    }
    restart();
    return {
      start,
      restart,
      get done() {
        return duel.game.phase !== "wave";
      },
      get game() {
        return duel.game;
      },
      get view() {
        return duel.game.tick === 0 ? start.build : duel.game;
      },
      get result() {
        return duel.result;
      },
      get firstHit() {
        return firstHit;
      },
      get firstTheft() {
        return firstTheft;
      },
      dealt(t) {
        return Math.round((duel.game.stats.damage[t.name] || 0) - (damage[t.name] || 0));
      },
      step() {
        if (duel.game.phase !== "wave") return;
        duel.step();
        const s = duel.game;
        if (s.stats.hits > sawHit) firstHit ??= s.tick;
        if (s.stats.stolen > oldFires) firstTheft ??= s.tick;
      },
      exit() {
        return duel.game.phase === "road" ? duel.game.checkpoint() : null;
      },
    };
  }
  function choice(scenario) {
    const query = new URLSearchParams(scenario.link.split("?")[1]);
    const options = W.settings({ ...Object.fromEntries(query), seed: +query.get("seed") });
    const night = +query.get("night");
    return { options, night, post: +options.posts[night - 1] };
  }
  function create(scenario, post, events = []) {
    const { options, night, post: pick } = choice(scenario);
    post ??= pick;
    if (!Number.isInteger(post) || post < 1 || post > 3) throw Error("Unknown priority");
    const changed = W.change(options, night, "posts", post);
    const initial = E.create({ checkpoint: scenario.dawn });
    if (initial.seed !== options.seed || initial.wave + 1 !== night || initial.difficulty !== options.mode)
      throw Error("Comparison needs the public dawn");
    const before = wounds(initial);
    const stolen = initial.stats.stolen;
    const history = [];
    let round;
    function spawn(entries) {
      if (!entries.some(Boolean)) throw Error("No knight to defend this night");
      round = {
        number: night + history.length,
        tick: 0,
        entries,
        lanes: entries.map((start, i) => (start ? watch(start, events[i]) : null)),
      };
      history.push(round);
    }
    spawn([{ ...options, posts: "" }, changed].map((o) => opening(scenario.dawn, o)));
    const last = (i) => {
      for (let j = history.length - 1; j >= 0; j--) if (history[j].lanes[i]) return history[j].lanes[i];
    };
    const done = () => round.lanes.every((l) => !l || l.done);
    const canGo = () => done() && round.lanes.some((l) => l?.game.phase === "road");
    // One entry per card in these public hands. If one knight fell,
    // or a later hand differs, never compare against a missing post.
    const formation = () => {
      const [a, b] = round.entries.map((e) => e?.towers || []);
      const types = new Set([...a, ...b].map((t) => t.type));
      return Array.from(types, (type) => {
        const pair = [a, b].map((list) => list.find((t) => t.type === type));
        const [l, r] = pair;
        const moved = !!(l && r && (l.x !== r.x || l.y !== r.y));
        return { type, name: (l || r).name, pair, moved };
      });
    };
    const info = {
      formation,
      scenario,
      post,
      night,
      options,
      history,
      last,
      get round() {
        return round;
      },
      get done() {
        return done();
      },
      get canGo() {
        return canGo();
      },
      stats(i) {
        const v = last(i),
          s = v.game;
        return {
          night: s.wave,
          site: s.map.name,
          cleared: s.phase === "win",
          out: over(s) && s.phase !== "win",
          hp: Math.max(0, Math.ceil(s.player.hp)),
          fires: s.lights.filter(Boolean).length,
          lost: s.stats.stolen - stolen,
          hurt: Math.round(wounds(s) - before),
          kills: s.kills - initial.kills,
          opening: history[0].lanes[i].result?.hurt,
        };
      },
      step() {
        if (done()) return false;
        for (const l of round.lanes) l?.step();
        round.tick++;
        return true;
      },
      // Stay on the same night when either branch finishes first.
      next() {
        if (!canGo()) return false;
        spawn(
          round.lanes.map((l) => {
            const dawn = l?.exit();
            return dawn ? opening(dawn, l.start.options) : null;
          }),
        );
        return true;
      },
      rewind(n = round.number) {
        if (!Number.isInteger(n) || n < night || n > round.number) throw Error("Unvisited night");
        round = history[n - night];
        history.length = n - night + 1;
        for (const l of round.lanes) l?.restart();
        round.tick = 0;
      },
      // Store no private input. URL replay and direct transfer refer to
      // the same branch, even if that knight fell on an earlier night.
      enter(i) {
        const lane = last(i);
        const { dawn, options, night: take } = lane.start;
        const tick = Math.max(0, lane.game.tick - (lane.done ? 4 * E.HZ : 0));
        const q = new URLSearchParams({ seed: options.seed, mode: options.mode, take, tick });
        for (const k of ["posts", "way"]) if (options[k]) q.set(k, options[k]);
        return { dawn, query: q.toString() };
      },
    };
    return info;
  }
  return { create, choice };
});
