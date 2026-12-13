/* When buying a pack would use the ash needed for EVERY affordable
   upgrade, compare paying the known price with taking an unknown draw.
   Nothing in this module can draw a card or advance the dealer. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(require("../balance.js"), require("../cards.js"), require("./embers.js"));
  else root.RoadPurse = build(root.GRIM, root.GrimCards, root.RoadEmbers);
})(globalThis, function (G, C, Embers) {
  "use strict";
  const kinds = Object.keys(G.TOWERS);
  const price = (t) => G.PACK.upgradeCosts[t.level - 1];

  function bids(s) {
    if (
      !s.road ||
      s.phase !== "build" ||
      s.choices.length ||
      s.hand.length ||
      s.freePacks ||
      s.ashes < s.packCost
    )
      return null;
    const towers = s.towers.filter((t) => price(t) <= s.ashes);
    if (!towers.length || towers.some((t) => price(t) + s.packCost <= s.ashes)) return null;
    return towers.sort((a, b) => kinds.indexOf(a.type) - kinds.indexOf(b.type));
  }

  function view(s, towers = bids(s)) {
    if (!towers) return null;
    const spare = s.ashes - s.packCost;
    const boss = s.wave < 5 ? 5 : 10;
    const common = [
      ...Embers.situation(s),
      (boss - s.wave - 1) / 4,
      s.packCost / 150,
      spare / 66,
      s.bonusCards,
      s.bonusLuck / 45,
      +(s.packsThisBuild >= 2),
      towers.length / 6,
      Math.min(...towers.map(price)) / 66,
      s.towers.filter((t) => t.level >= G.PACK.traitLevel).length / 6,
      s.towers.filter((t) => t.level === G.PACK.towerLevelCap).length / 6,
    ];
    // A cheaper level might leave enough for ANOTHER tower. Count its
    // own next level too, without taking the first one.
    return towers.map((t) => {
      const cost = price(t),
        after = s.ashes - cost,
        up = { ...t, level: t.level + 1 };
      const available = towers.filter((o) => price(o === t ? up : o) <= after);
      const unlocks = (o) => o.level + 1 === G.PACK.traitLevel;
      const power = (v) => v.heal || v.dmg * v.rate + v.burnDps;
      const now = C.towerStats(t),
        next = C.towerStats(up);
      const x = [
        ...common,
        ...kinds.map((k) => +(k === t.type)),
        t.level / 5,
        t.rarityIdx / 4,
        +unlocks(t),
        +(up.level === G.PACK.towerLevelCap),
        cost / 66,
        after / 150,
        (s.packCost - cost) / 100,
        available.length / 6,
        +!!available.length,
        +available.some((o) => unlocks(o === t ? up : o)),
        power(now) / 60,
        (power(next) - power(now)) / 12,
      ];
      return { tower: t, x };
    });
  }
  return { bids, view, kinds, price };
});
