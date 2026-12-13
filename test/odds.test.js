"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const C = require("../cards.js");
const Odds = require("../road/odds.js");
const E = require("../engine.js");
const near = (a, b, t = 1e-10) => assert.ok(Math.abs(a - b) < t, a + " vs " + b);
const shop = (extra = {}) => ({
  ...E.create({ campaign: true }),
  packsOpened: 1,
  packsThisBuild: 1,
  towers: [{ type: "spire", level: 2, rarityIdx: 1 }],
  ...extra,
});

test("public pack odds respect the opening, rarity floors, foil and capped towers", () => {
  const s = E.create({ campaign: true });
  const before = s.checkpoint();
  const first = Odds.preview(s);
  assert.equal(first.count, 3);
  near(first.fresh, 1);
  near(first.level, 0);
  near(first.rare, 0);
  near(first.copies.spire, 3 / 5);
  near(first.copies.font, 0);
  assert.equal(before, s.checkpoint());
  const p = shop();
  const odds = Odds.preview(p);
  near(odds.rare, 1 - 0.8 ** 3);
  near(odds.level, odds.copies.spire);
  p.dryPacks = 2;
  near(Odds.preview(p).rare, 1);
  p.dryPacks = 0;
  p.packsThisBuild = 2;
  assert.equal(Odds.preview(p).foil, true);
  near(Odds.preview(p).rare, 1 - 0.51 ** 3);
  p.bonusCards = 2;
  p.bonusLuck = 50;
  near(Odds.preview(p).rare, 1 - 0.06 ** 5);
  p.towers[0].level = 5;
  near(Odds.preview(p).level, 0);
  p.road.draft = "tower";
  near(Odds.preview(p).fresh, 1);
  p.towers = Object.keys(G.TOWERS).map((type) => ({ type, level: 5 }));
  const empty = Odds.preview(p);
  near(empty.level, 0);
  near(empty.fresh, 0);
  p.phase = "pack";
  assert.equal(Odds.preview(p), null);
});
test("odds do not read or shuffle a hidden stream and agree with the game's draws", () => {
  const s = shop({ packsThisBuild: 2, bonusCards: 1, bonusLuck: 21 });
  s.road.draft = "tower";
  s.towers.push({ type: "font", level: 3, rarityIdx: 2 });
  const visible = new Proxy(s, {
    get(target, key) {
      if (["pack", "seed", "draftRand", "random"].includes(key)) throw Error("Hidden state " + key);
      return target[key];
    },
  });
  const chances = Odds.preview(visible);
  assert.equal(s.road.draft, "tower");
  assert.equal(s.bonusCards, 1);
  assert.equal(s.bonusLuck, 21);
  let matches = 0,
    spire = 0,
    font = 0,
    adds = 0,
    rare = 0;
  const random = G.rng(61);
  const n = 12000;
  for (let i = 0; i < n; i++) {
    const pulls = C.draft({ ...s, road: { draft: s.road.draft }, packsOpened: 2, packsThisBuild: 3 }, random);
    matches += +pulls.some((c) => C.item(s, c.id));
    spire += +pulls.some((c) => c.id === "spire");
    font += +pulls.some((c) => c.id === "font");
    adds += +pulls.some((c) => G.TOWERS[c.id] && !C.item(s, c.id));
    rare += +pulls.some((c) => c.rarityIdx >= 2);
  }
  for (const [actual, p] of [
    [matches, chances.level],
    [adds, chances.fresh],
    [spire, chances.copies.spire],
    [font, chances.copies.font],
    [rare, chances.rare],
  ])
    near(actual / n, p, 0.018);
  assert.equal(Odds.pct(0.999), "over 99%");
  assert.equal(Odds.pct(0.0004), "under 1%");
});
test("a single paid purchase advances the dealer just once after reading the odds", () => {
  const s = E.create({ campaign: true, seed: 719, difficulty: "torment" });
  s.openPack();
  s.takeCard(0);
  s.ashes = 75;
  const before = s.checkpoint();
  const other = E.create({ checkpoint: before });
  for (let i = 0; i < 6; i++) Odds.preview(s);
  assert.equal(before, s.checkpoint());
  assert.deepEqual(s.openPack(), other.openPack());
});
