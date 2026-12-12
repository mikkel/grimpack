/* The same company, three possible battlefields. Measure a map before
   entering it. Nothing here uses a future tower, draft or player input. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports) module.exports = build(require("../cards.js"));
  else root.RoadGrounds = build(root.GrimCards);
})(globalThis, function (Cards) {
  "use strict";
  const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const clip = (v) => Math.min(1, Math.max(0, v));
  const sum = (a, f) => a.reduce((n, t, i) => n + f(t, i), 0);
  const mean = (a, f) => sum(a, f) / Math.max(1, a.length);
  const probes = Array.from({ length: 12 }, (_, j) => [Math.cos((j * Math.PI) / 6), Math.sin((j * Math.PI) / 6)]);
  const goals = ["adapt", "carry", "volley", "guard"];
  function features(s, plan) {
    const { map, forecast: f, survey: q, council: c, strategy: r } = plan;
    const { watch: w, doors } = f;
    const { circle: center, field, seats } = map;
    const paths = map.approaches();
    const t = s.towers.filter((o) => o.type !== "font");
    const exits = [];
    // Standing space near and beyond the ring, and a safe line between
    // them. Barricades aren't placed until the player chooses this map.
    for (const radius of [120, 192, 275]) {
      const positions = probes.map(([x, y]) => ({ x: center.x + x * radius, y: center.y + y * radius }));
      const open = (p) => map.open(p.x, p.y, 17);
      exits.push(
        mean(positions, open),
        mean(positions, (p) => open(p) && !map.blocked(center.x, center.y, p.x, p.y)),
      );
    }
    const target = w || map.gates[f.first];
    const door = f.doors[w?.edge ?? f.first];
    const road = w ? w.path : paths[f.first];
    const mid = (p) => gap(p, center);
    const near = (p) => gap(p, target);
    const distance = seats.map(near).sort((a, b) => a - b);
    const guard = road.map((p) => +seats.some((o) => gap(p, o) < 250));
    const cross = road.map((p) => +!map.blocked(p.x, p.y, center.x, center.y));
    const weight = doors.map((o) => o.total / f.tickets.length);
    const watch = plan.band.reduce((v, b) => v + b.count, 0);
    const time = w?.arrive || f.tickets.find((o) => o.boss)?.arrive || 0;
    const tight = f.tickets.filter((o) => Math.abs(o.arrive - time) < 180);
    const attackers = t.map((o) => Cards.towerStats(o));
    const highest = attackers.length ? Math.max(...attackers.map((o) => o.range)) : 0;
    const health = s.player.hp / s.player.maxHp;
    // Include the earlier forecasts, including all four columns for the
    // actual announced order. They came from disjoint training seeds.
    const defenders = r ? r.matrix[r.pick] : [0, 0, 0, 0];
    return [
      ...plan.features,
      health,
      +t.some((o) => o.type === "bell"),
      +t.some((o) => o.type === "pyre"),
      +t.some((o) => o.type === "frost"),
      +t.some((o) => o.type === "gallows"),
      +s.towers.some((o) => o.type === "font"),
      highest / 440,
      s.player.proj / 4,
      ...exits,
      ...[0, 1, 2, 3].map((i) => +(plan.raid?.form === i)),
      ...["h", "b", "w", "p", "c"].map((k) => +plan.band.some((o) => o.code === k)),
      watch / 30,
      plan.band.length / 4,
      q.choices / 4,
      q.longest / 770,
      q.longWalk / 730,
      Math.min(...q.lengths) / 500,
      Math.min(...q.walks) / 550,
      mid(target) / 530,
      distance[0] / 460,
      distance[1] / 460,
      mean(seats, (o) => near(o) < 245),
      mean(road, (point) => mid(point) < 260),
      sum(guard, (v) => v) / guard.length,
      sum(cross, (v) => v) / cross.length,
      mean(road, (p) => field.contains(p)),
      Math.min(...road.map(mid)) / 386,
      weight[door.side],
      Math.max(...weight),
      mean(seats, (o) => mid(o) < 230),
      sum(paths, (lane, i) => weight[i] * mean(lane, (p) => field.contains(p))),
      tight.length / 48,
      mean(tight, (o) => !!o.ring),
      mean(tight, (o) => o.edge === door.side),
      mean(tight, (o) => !!o.elite),
      ...(plan.prediction || [0, 0, 0]).map(clip),
      c?.regret || 0,
      c?.guarantee || 0,
      c?.gain || 0,
      (c?.split || 0) / 622,
      ...defenders,
      r?.answer || 0,
      r?.spread || 0,
      r?.change || 0,
    ];
  }
  return { features, goals };
});
