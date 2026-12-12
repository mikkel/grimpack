/* A single decision in a development game. Run with node tools/one-hex.js.
   Used by the recorder and the release check, never by either public game. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports) {
    const create = build(require("../engine"), require("./tactician"), require("../hunt/knight"));
    module.exports = create;
    if (require.main === module) console.log(JSON.stringify(create().finish(), null, 2));
  } else root.OneHex = build(root.GrimEngine, root.Tactician, root.ParticleKnight);
})(globalThis, function (E, T, weights) {
  "use strict";
  const seed = 464361,
    night = 7,
    tick = 1142,
    caster = 459;
  const degrees = (v) => Math.round((v * 1800) / Math.PI) / 10;
  const point = (o) => [Math.round(o.x), Math.round(o.y)];
  function run(alternate, event) {
    const ai = T.create({ weights, recover: true });
    const log = { casts: 0, hurt: [] };
    const s = E.create({ seed, difficulty: "torment", horde: "hunt", emit });
    let command, bolt;

    // Only the lower game changes. Consume the normal decision (including
    // memory and cooldown changes), but return the engine's original aim
    // for this cast alone. The second ray still branches from that aim.
    const decide = s.hunt.line;
    s.hunt.line = (e, base, delay) => {
      const chosen = decide(e, base, delay);
      if (s.wave !== night || s.tick !== tick || e.id !== caster) return chosen;
      const used = alternate ? base : chosen;
      log.casts++;
      log.aim = {
        from: point(e),
        knight: point(s.player),
        forecast: point(s.hunt.forecast),
        sighting: s.hunt.forecast.at,
        hp: Math.ceil(s.player.hp),
        base: degrees(base),
        chosen: degrees(chosen),
        used: degrees(used),
        change: degrees(used - base),
      };
      return used;
    };
    function emit(kind, data) {
      if (s.wave !== night) return;
      if (kind === "cue" && s.tick >= tick && s.tick < tick + 130) {
        if (data.name === "hex" && !bolt) {
          const rays = s.ebolts.filter((b) => b.kind === "hex" && b.owner === caster);
          if (rays.length === 2) {
            bolt = rays[0];
            log.fired = s.tick;
            log.angles = rays.map((b) => degrees(Math.atan2(b.vy, b.vx)));
          }
        }
        if (data.name === "hurt") {
          const hits = s.ebolts.filter(
            (b) => b.kind === "hex" && b.dead && Math.hypot(s.player.x - b.x, s.player.y - b.y) < b.r + s.player.r,
          );
          log.hurt.push({
            at: s.tick,
            cause: data.source,
            damage: data.dmg,
            primary: hits.includes(bolt),
            hp: Math.ceil(s.player.hp),
          });
        }
      }
      if (event) event(alternate ? "base" : "hunt", kind, data, s);
    }
    function step() {
      if (s.phase === "build") ai.build(s);
      if (s.phase === "dying") s.step({});
      if (s.phase !== "wave") return;
      if (s.tick >= 9600) throw Error("Unresolved encounter");
      if (s.tick % ai.interval === 0) command = ai.steer(s);
      s.step(command);
      command.knell = command.dash = false;
      if (s.wave === night && s.tick === 1210) log.knightAtImpact = point(s.player);
    }
    function finish() {
      while (s.phase === "build" || s.phase === "wave" || s.phase === "dying") step();
      return { ...log, phase: s.phase, cause: s.stats.cause, night: s.wave, at: s.tick, hits: s.stats.hits };
    }
    return {
      s,
      step,
      finish,
      log,
      get bolt() {
        return bolt;
      },
    };
  }
  return function create(event) {
    const hunt = run(false, event),
      base = run(true, event);
    return {
      hunt,
      base,
      seed,
      night,
      tick,
      caster,
      step() {
        hunt.step();
        base.step();
      },
      finish() {
        return { seed, night, tick, caster, hunt: hunt.finish(), base: base.finish() };
      },
    };
  };
});
