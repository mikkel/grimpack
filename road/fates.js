/* What a traveller can see at a fork. No card rolls, hidden future
   layouts, controller identity or seed bits. Read both the promised
   battle and the obligation it leaves at the next great bell. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(require("../balance.js"), require("../cards.js"), require("./pilgrimage.js"));
  else root.RoadFates = build(root.GRIM, root.GrimCards, root.BellRoad);
})(globalThis, function (G, Cards, J) {
  "use strict";
  const codes = ["h", "b", "w", "p", "c"];
  const kinds = ["spire", "frost", "pyre", "gallows", "bell", "font"];
  const gifts = Object.keys(J.gifts);
  const sum = (a, f) => a.reduce((v, x, i) => v + Number(f(x, i)), 0);
  const clip = (x) => Math.min(1, Math.max(0, x));
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const count = (items, f) => items.filter(f).length;
  const scale = (v, k) => Math.min(1.5, v / k);

  function equipment(s) {
    const p = s.player,
      last = s.stats.nights.at(-1);
    const towers = s.towers;
    const live = towers.map(Cards.towerStats);
    const power = sum(live, (t) => t.rate * t.dmg || 0);
    const attack = p.dmg * p.rate * (1 + p.sidePower * (p.proj - 1));
    const level = (k) => towers.find((t) => t.type === k)?.level || 0;
    const countKind = (kind) => count(G.CARDS, (c) => c.kind === kind && Cards.eligible(s, c.id));
    return [
      +!!s.diff.vengeance,
      p.hp / 130,
      p.hp / p.maxHp,
      p.maxHp / 155,
      scale(s.ashes, 190),
      scale(s.ashes / s.packCost, 2),
      s.packCost / 150,
      s.lights.filter(Boolean).length / 4,
      scale(attack, 175),
      p.pierce / 5,
      (p.proj - 1) / 4,
      p.critC,
      (p.speed - 210) / 90,
      +!!p.revive,
      +!!p.shieldMax,
      p.regen / 2,
      p.chillSlow,
      p.brand,
      +!!p.stormEvery,
      power / 285,
      towers.length / 5,
      ...kinds.map((k) => level(k) / 5),
      sum(towers, (t) => t.rarityIdx) / 14,
      countKind("tower") / 6,
      countKind("weapon") / 7,
      countKind("relic") / 6,
      clip((last?.hits || 0) / 5),
      +!!last?.stolen,
      clip((last?.hpLost || 0) / 85),
      clip((last?.volley?.silentTicks || 0) / 480),
      s.stats.snares / (s.wave * 7),
    ];
  }
  // Summary of the next signposts. Never call the floor generator to
  // learn where their walls will fall or the card draft to see a draw.
  function future(s, site) {
    const next = site.exits.map((i) => s.road.sites[site.night][i]);
    const any = (k) => +next.some((p) => p.gift === k);
    return [...gifts.map(any), ...codes.map((k) => +next.some((p) => p.company?.code === k))];
  }
  function features(s, plan) {
    const { forecast: f, site, map, survey: q, band, passed, gift } = plan;
    const { watch: w } = f;
    const fire = map.fires[w.id];
    const scaleD = (p) => gap(p, fire) / 525;
    const watchGate = f.doors[w.edge];
    const ranks = f.tickets.filter((t) => t.type !== "thief");
    const clash = ranks.filter((t) => Math.abs(t.arrive - w.arrive) < 3 * 60);
    const guard = map.seats.map(scaleD).sort((a, b) => a - b);
    const height = site.night;
    const first = ranks.find((t) => t.company === site.id && t.leader);
    const crowd = (type) => count(ranks, (t) => t.type === type);
    const near = (t) => t.edge === w.edge && !t.ring;
    const debt = passed ? [...s.road.shadows, passed] : s.road.shadows;
    const routes = map.approaches();
    const before = plan.council;
    const distance = gap(map.circle, fire);
    const debtType = (k) => count(debt, (b) => b.code === k);
    const upcoming = site.night <= 5 ? 5 : 10;
    const armor = +w.armored;
    const threat = sum(ranks, (t) => G.ENEMIES[t.type].hp * (1 + Number(t.elite)));
    const angle = w.path.filter((p) => map.blocked(map.circle.x, map.circle.y, p.x, p.y)).length;
    return [
      ...equipment(s),
      height / 10,
      (upcoming - height) / 4,
      +!!plan.called,
      ...gifts.map((k) => +(gift === k)),
      ...codes.map((k) => +(site.company.code === k)),
      ...codes.map((k) => +band.some((b) => b.code === k)),
      ...codes.map((k) => +(passed?.code === k)),
      ...codes.map((k) => debtType(k) / 3),
      debt.length / 4,
      sum(band, (b) => b.count) / 17,
      sum(debt, (b) => b.count) / 32,
      ...["vent", "mire", "echo"].map((k) => +(map.field.kind === k)),
      ranks.length / 180,
      f.breaches / 28,
      threat / 6700,
      count(ranks, (t) => t.elite) / 19,
      ...["cultist", "brute", "husk", "wraith", "plague"].map((k) => crowd(k) / (k === "husk" ? 90 : 32)),
      f.busy[0].total / ranks.length,
      watchGate.total / ranks.length,
      q.walls / 96,
      q.high,
      q.core,
      q.gain,
      q.value,
      q.dead / 12,
      q.jams / 30,
      q.detour / 2,
      q.lengths[w.edge] / 640,
      q.lengths[f.first] / 640,
      q.longest / 720,
      sum(f.doors, (d, i) => d.total * q.lengths[i]) / (640 * ranks.length),
      q.walks[w.id] / 600,
      distance / 436,
      w.length / 470,
      armor,
      angle / w.path.length,
      guard[0],
      guard[1],
      count(map.seats, (p) => gap(fire, p) < 245) / 4,
      Math.min(...w.path.map((p) => gap(p, map.circle))) / 360,
      count(routes[w.edge], (p) => gap(p, fire) < 230) / routes[w.edge].length,
      count(w.path, (p) => map.field.contains(p)) / w.path.length,
      (w.arrive - first.arrive) / 210,
      ...[0, 1, 2, 3].map((i) => +((first.edge - w.edge + 4) % 4 === i)),
      clash.length / 55,
      count(clash, near) / 24,
      count(clash, (t) => t.ring) / 10,
      count(clash, (t) => t.elite) / 7,
      ...["wraith", "brute", "cultist"].map((k) => count(clash, (t) => t.type === k) / 15),
      // Same geometric tower problem shown in the two previews.
      before?.regret || 0,
      before?.guarantee || 0,
      (before?.split || 0) / 535,
      ...future(s, site),
    ];
  }
  return { features };
});
