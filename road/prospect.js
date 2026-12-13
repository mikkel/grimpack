/* Test the towers that the knight actually owns on a proposed map.
   Carry them as they stood, play to the crowd, then guard the objective.
   The same three rehearsals are possible before a single card is dealt. */
(function (root, build) {
  "use strict";
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(require("./garrison.js"), require("./council.js"));
  else root.RoadProspect = build(root.RoadGarrison, root.RoadCouncil);
})(globalThis, function (Formation, Council) {
  "use strict";

  function rehearse(s, plan, lay, visit) {
    // Before the first draw, probe with the same common Spire as the
    // council. This state cannot refer to a future pack or placed wall.
    const existing = s.towers.length > 0;
    const old = existing ? s.map : plan.map;
    const neutral = { type: "spire", level: 1, rarityIdx: 0, x: old.circle.x - 80, y: old.circle.y };
    const dawn = {
      phase: "road",
      map: old,
      road: { offers: [plan] },
      player: s.player,
      owned: s.owned,
      active: s.active,
      diff: s.diff,
      wave: s.wave,
      radius: s.radius,
      towers: existing ? s.towers : [neutral],
    };
    const { view, reset } = lay(dawn, plan);
    const result = [];
    for (const style of [null, "volley", "guard"]) {
      if (style) {
        reset();
        for (const t of view.towers) {
          const [front, watch] = Council.advise(view, t);
          const post = style === "guard" && watch ? watch : front;
          if (post) {
            t.x = post.x;
            t.y = post.y;
          }
        }
      }
      visit?.(view, style || "carry");
      result.push(...Formation.positions(view));
    }
    return result;
  }
  return { rehearse };
});
