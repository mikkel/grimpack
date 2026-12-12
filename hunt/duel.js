/* Two independent legal games. The spectator may change which one is
   painted, never a player's orders. Both wait at dawn so the comparisons
   start every night together, even when their equipment has diverged. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = factory(require("../engine.js"), require("../tools/tactician.js"), require("./knight.js"));
  else root.GrimDuel = factory(root.GrimEngine, root.Tactician, root.ParticleKnight);
})(globalThis, function (E, T, weights) {
  "use strict";
  const sides = ["hunt", "classic"];
  const finished = (s) => s.phase === "over" || s.phase === "win";
  function create(seed, difficulty, emit) {
    const controllers = {},
      commands = {},
      games = {};
    for (const horde of sides) {
      controllers[horde] = T.create({ weights, recover: true });
      games[horde] = E.create({
        seed,
        difficulty,
        horde,
        emit: emit ? (type, data) => emit(horde, type, data, games[horde]) : null,
      });
    }
    let night = 0,
      pause = 0;
    function begin() {
      night++;
      for (const h of sides) {
        const s = games[h];
        if (finished(s)) continue;
        controllers[h].build(s);
        if (s.phase !== "wave" || s.wave !== night) throw Error("The knight could not finish the draft");
      }
    }
    begin();
    function step() {
      if (pause > 0) {
        if (--pause === 0) begin();
        return;
      }
      let combat = false;
      for (const h of sides) {
        const s = games[h],
          ctl = controllers[h];
        if (s.phase === "wave") {
          if (s.tick >= 160 * E.HZ) throw Error("Unresolved battle on Night " + night);
          if (s.tick % ctl.interval === 0) commands[h] = ctl.steer(s);
          const cmd = commands[h];
          s.step(cmd);
          cmd.knell = cmd.dash = false;
        } else if (s.phase === "dying") s.step({});
        if (s.phase === "wave" || s.phase === "dying") combat = true;
      }
      if (!combat && !over()) pause = E.HZ;
    }
    function over() {
      return sides.every((h) => finished(games[h]));
    }
    return {
      games,
      step,
      over,
      get night() {
        return night;
      },
    };
  }
  // Keep one second of the knight's trail on the spectator side. A
  // pinned guess is a snapshot. It cannot follow later estimates or
  // influence either game, even if the pack subsequently loses sight.
  function trail() {
    const ring = Array.from({ length: E.HZ + 1 }, () => ({}));
    function record(s) {
      const v = ring[s.tick % ring.length];
      v.at = s.tick;
      v.night = s.wave;
      v.x = s.player.x;
      v.y = s.player.y;
    }
    function pin(s) {
      const eye = s.hunt?.forecast;
      if (!eye || s.phase !== "wave") return null;
      const end = eye.at + E.HZ;
      if (s.tick >= end) return null;
      record(s);
      const path = [];
      for (let at = eye.at; at <= s.tick; at++) {
        const v = ring[at % ring.length];
        if (v.night !== s.wave || v.at !== at) return null;
        path.push({ x: v.x, y: v.y });
      }
      return { point: { ...eye }, path, end, night: s.wave };
    }
    function measure(mark, s) {
      if (s.phase !== "wave" || s.wave !== mark.night || s.tick > mark.end) return false;
      const { x, y } = s.player;
      mark.path.push({ x, y });
      if (s.tick === mark.end) {
        mark.error = Math.round(Math.hypot(x - mark.point.x, y - mark.point.y));
        mark.travel = Math.round(Math.hypot(x - mark.path[0].x, y - mark.path[0].y));
      }
      return true;
    }
    return { record, pin, measure };
  }
  return { sides, create, finished, trail };
});
