/* A second use for the positioning forecast. Show how often a tower
   could make its power count here, separately from the exact card stats.
   Only the usual upgrade button is allowed to spend any ash. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports)
    module.exports = build(
      require("../balance.js"),
      require("../cards.js"),
      require("../procession.js"),
      require("./council.js"),
    );
  else root.RoadForge = build(root.GRIM, root.GrimCards, root.Procession, root.RoadCouncil);
})(globalThis, function (G, C, M, Council) {
  "use strict";
  const stats = (s, t) => C.towerLive(s, t);
  const number = (v) => +v.toFixed(2);
  const hit = (t, w) => (t.type === "font" ? number(w.heal) : Math.round(w.dmg));
  function compare(s, t, hints = true) {
    const price = G.PACK.upgradeCosts[t.level - 1];
    const levels = price ? t.level + 1 : t.level;
    const w = stats(s, t),
      next = stats(s, { ...t, level: levels });
    const survey = M.survey(s, t, w);
    const font = t.type === "font";
    const natural = hit(t, w),
      potential = hit(t, next);
    const gains = price ? " → " + potential : "";
    const unit = font ? " HP/s" : t.type === "bell" ? " per toll" : t.type === "pyre" ? " per blast" : " per hit";
    const lanes = [];
    if (font) lanes.push(survey.haste + (survey.haste === 1 ? " tower boosted" : " towers boosted"));
    else {
      if (survey.thief) lanes.push("Covers thief");
      if (survey.lanes.length) lanes.push(survey.lanes.map((a) => a.abbr).join(" + "));
      if (!lanes.length) lanes.push("No outer lane");
    }
    let production = null;
    if (!font && hints) production = Math.round(Council.forecast(s, t, t).production * 52);
    const extra = font
      ? "Tower speed +" +
        Math.round(w.haste * 100) +
        "%" +
        (price ? " → +" + Math.round(next.haste * 100) + "%" : "")
      : t.type === "pyre"
        ? number(w.burnDps) + (price ? " → " + number(next.burnDps) : "") + " burn/s"
        : "";
    const talent = G.TRAITS[t.type];
    return {
      name: G.CARD[t.type].name,
      from: t.level,
      to: levels,
      price,
      after: price ? s.ashes - price : null,
      natural,
      potential,
      attack: natural + gains + unit,
      extra,
      coverage: lanes.join(" · "),
      production,
      trait:
        (t.level >= G.PACK.traitLevel
          ? "Active"
          : levels === G.PACK.traitLevel
            ? "Unlocks"
            : "Lv " + G.PACK.traitLevel) +
        " · " +
        talent,
      active: t.level >= G.PACK.traitLevel,
      unlocks: t.level + 1 === G.PACK.traitLevel,
    };
  }
  function show(s, hints) {
    const pack = s.packCost;
    const rows = s.towers.map((t, i) => {
      const o = compare(s, t, hints);
      const trait = o.unlocks || o.active ? ' class="ready"' : "";
      const action =
        o.after == null
          ? "Maximum"
          : o.after < 0
            ? -o.after + " ash short"
            : o.after + " left · " + (o.after >= pack ? "Pack available" : pack - o.after + " short of pack");
      return (
        '<li><img alt="" src="' +
        G.CARD[t.type].art +
        '"><div class="forge-main"><b>' +
        o.name +
        "</b><span>Lv " +
        o.from +
        (o.price ? " → " + o.to : "") +
        "</span>" +
        "<p>" +
        o.attack +
        (o.extra ? " · " + o.extra : "") +
        "</p><p" +
        trait +
        ">" +
        o.trait +
        "</p>" +
        "<small>" +
        o.coverage +
        (o.production == null ? "" : " · Est. " + o.production + " damage/s now") +
        "</small></div>" +
        '<div class="forge-spend">' +
        (o.price
          ? '<button class="action" data-improve="' +
            i +
            '" aria-label="Upgrade ' +
            o.name +
            " for " +
            o.price +
            ' ash"' +
            (o.after < 0 ? " disabled" : "") +
            ">Upgrade · " +
            o.price +
            " ash</button>"
          : "") +
        "<span>" +
        action +
        '</span></div><button class="text-btn forge-move" data-move="' +
        i +
        '" aria-label="Move ' +
        o.name +
        '">Move</button></li>'
      );
    });
    return (
      '<div class="eyebrow">Night ' +
      (s.wave + 1) +
      " · " +
      s.map.name +
      "</div><h2>Tower upgrades</h2>" +
      '<div class="forge-funds"><strong>' +
      s.ashes +
      " ash</strong><span>Next pack · " +
      pack +
      " ash</span></div>" +
      '<p>Levels travel with you. Moving a tower is free.</p><ol class="forge-list">' +
      rows.join("") +
      "</ol>" +
      (hints
        ? '<p class="muted">Estimated damage per second uses your current levels, positions and tonight’s gates. Drawing enemies toward a tower can change the result.</p>'
        : "")
    );
  }
  function bind(body, s, upgrade, select) {
    for (const b of body.querySelectorAll("[data-improve]"))
      b.onclick = () => upgrade(s.towers[+b.dataset.improve]);
    for (const b of body.querySelectorAll("[data-move]")) b.onclick = () => select(s.towers[+b.dataset.move]);
  }
  return { compare, show, bind };
});
