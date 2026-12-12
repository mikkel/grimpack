/* Handoff between the road and the fixed-step combat simulation. Never
   retain a Matter world across nights. Only the company moves with you. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../balance.js"),
      require("./pilgrimage.js"),
      require("./chapter.js"),
      require("./volley.js"),
      require("./stalker.js"),
      require("./ledger.js"),
      require("./cords.js"),
    );
  else
    root.RoadCampaign = build(
      root.GRIM,
      root.BellRoad,
      root.RoadChapter,
      root.RoadVolley,
      root.RoadStalker,
      root.RoadLedger,
      root.RoadCords,
    );
})(globalThis, function (G, Journey, Chapter, Volley, Stalker, Ledger, Cords) {
  "use strict";
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const places = [];
  for (let y = 20; y < 640; y += 40) for (let x = 20; x < 960; x += 40) places.push({ x, y });
  // Torment's published ramp is fixed in advance. The thief gets the
  // largest increase. Heat never depends on hits, cards or performance.
  function difficulty(mode, night, settings = {}) {
    const base = G.DIFFS[mode];
    if (!base.vengeance || settings.ramp === false || night < 3) return base;
    const late = (night - 2) / 8;
    return {
      ...base,
      extraSpeed: base.extraSpeed + 0.135,
      extraHP: base.extraHP + 0.365,
      thief: base.thief * (1 + 0.81 * late),
      shots: Object.fromEntries(
        Object.entries(base.shots).map(([kind, v]) => [
          kind,
          kind === "reflectRadius" ? v : Math.round(v * (1 + 0.14 * late)),
        ]),
      ),
    };
  }
  function start(s, settings, checkpoint) {
    s.road = Journey.create(s.seed);
    if (checkpoint) Ledger.restore(s, checkpoint, settings);
    else {
      s.road.arrival = s.lights.slice();
      const first = Chapter.build(s, settings)[0];
      Journey.enter(s.road, first);
      s.map = first.map;
    }
    s.diff = difficulty(s.difficulty, s.road.current.site.night, settings);
    return Volley.create(s, settings);
  }
  function dawn(s, settings) {
    s.phase = "road";
    s.road.offers = Chapter.build(s, settings);
  }
  function travel(s, id, ring, settings) {
    if (s.phase !== "road") return null;
    const path = s.road.offers.find((o) => o.site.id === id);
    const offer = ring ? path?.early : path;
    if (!offer) return null;
    const previous = s.map;
    s.road.arrival = s.lights.slice();
    Journey.enter(s.road, offer);
    s.map = offer.map;
    s.omen = offer.omen;
    s.phase = "build";
    s.decals = [];
    s.wires = [];
    s.freeBarriers = Math.min(G.TERRAIN.barrierMax, Math.max(1, s.freeBarriers + previous.barriers.length));
    s.waveTime = 0;
    s.tick = 0;
    s.tail = false;
    Object.assign(s.player, {
      x: s.map.circle.x,
      y: s.map.circle.y + 62,
      vx: 0,
      vy: 0,
      kx: 0,
      ky: 0,
      steerX: 0,
      steerY: 0,
      firedAt: -100,
    });
    s.diff = difficulty(s.difficulty, offer.site.night, settings);
    Journey.collect(s, offer);
    return previous;
  }
  function unpack(s, old, canPlace, physics) {
    const map = s.map,
      packing = s.towers.splice(0);
    for (const t of packing) {
      const seat = old.seats.indexOf(old.perch(t.x, t.y));
      const echo = old.field.kind === "echo" && old.field.contains(t);
      const relay = map.field.kind === "echo" && echo;
      const shifted = { x: t.x + map.circle.x - old.circle.x, y: t.y + map.circle.y - old.circle.y };
      let goal = seat >= 0 ? map.seats[seat] : shifted;
      if (relay && map.field.marks.length)
        goal = map.field.marks.reduce((a, b) => (gap(a, shifted) <= gap(b, shifted) ? a : b));
      const tower = t;
      s.towers.push(tower);
      tower.body = null;
      function legal(o) {
        return !canPlace(tower, o.x, o.y);
      }
      const point = legal(goal)
        ? goal
        : places.reduce((best, p) => ((!best || gap(p, goal) < gap(best, goal)) && legal(p) ? p : best), null);
      if (!point) throw Error("No safe arrival for " + t.type);
      t.x = point.x;
      t.y = point.y;
      physics.tower(t);
    }
  }
  return {
    start,
    dawn,
    travel,
    unpack,
    Ledger,
    Cords,
    difficulty,
    formation: Chapter.formation,
    trap: Chapter.trap,
    eye: Stalker.create,
  };
});
