"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const Cards = require("../cards.js");
const { create } = require("../engine.js");

function card(id, rarityIdx = 0) { return { id, rarityIdx, foil: false }; }

test("the first draft offers three distinct damage towers, take exactly one", () => {
  const seen = new Set();
  for (let seed = 0; seed < 32; seed++) {
    const s = create({ seed });
    assert.equal(s.begin(), false);
    assert.equal(s.takeCard(0), false);
    const picks = s.openPack();
    assert.equal(s.openPack(), false);
    assert.equal(s.takeCard("length"), false);
    assert.equal(s.takeCard(3), false);
    assert.equal(new Set(picks.map(c => c.id)).size, 3);
    assert.ok(picks.every(c => G.TOWERS[c.id]?.dmg && c.rarityIdx === 0));
    assert.equal(s.takeCard(1), picks[1]);
    assert.equal(s.takeCard(2), false);
    assert.deepEqual(Object.keys(s.owned), [picks[1].id]);
    assert.equal(s.begin(), false);
    assert.ok(s.place(s.hand[0], 480,260));
    assert.ok(s.begin());
    for (const c of picks) seen.add(c.id);
  }
  assert.equal(seen.size, Object.keys(G.TOWERS).length - 1);
});

test("the pity rule, foil bonus and extra choices all apply to one paid transaction", () => {
  const s = create({ seed: 12 });
  s.openPack(); s.takeCard(0);
  assert.equal(s.openPack(), false);
  s.ashes = 300;
  const price = s.packCost;
  s.dryPacks = 2;
  Cards.apply(s, card("seal", 3));
  s.bonusCards++; // Pack Rats from the previous night
  const pulls = s.openPack();
  assert.equal(pulls.length, 5);
  assert.equal(new Set(pulls.map(c => c.id)).size, 5);
  assert.ok(new Set(pulls.map(c => G.CARD[c.id].kind)).size > 1);
  assert.ok(pulls.some(c => c.rarityIdx >= 2));
  assert.ok(pulls.every(c => !c.foil));
  assert.equal(s.dryPacks, 0);
  assert.equal(s.bonusLuck + s.bonusCards, 0);
  assert.equal(s.ashes, 300-price);
  assert.equal(s.packCost, price + G.PACK.costStep);
  s.takeCard(pulls.findIndex(c => c.id !== "seal"));
  const third = s.openPack();
  assert.equal(third.length, G.PACK.cardsPerPack);
  assert.ok(third.every(c => c.foil && c.rarityIdx > 0 && c.rarityIdx < G.RARITIES.length));
});

test("folded tower copies keep the best rarity, placement and physics body", () => {
  const s = create();
  Cards.apply(s, card("gallows",3));
  Cards.apply(s, card("gallows",1));
  assert.equal(s.hand.length, 1);
  const t = s.hand[0];
  assert.equal(t.level, 2);
  assert.equal(t.rarityIdx, 3);
  assert.ok(s.place(t,480,255));
  const body = t.body;
  Cards.apply(s, card("gallows",4));
  assert.equal(t.body, body);
  assert.equal(t.rarityIdx, 4);
  assert.equal(t.level, 3);
  assert.equal(s.towers.length, 1);
  assert.equal(s.hand.length, 0);
  assert.equal(s.upgrade(t), false);
  s.ashes = 1000;
  for (let i = 3; i < G.PACK.towerLevelCap; i++) {
    const before = s.ashes;
    assert.ok(s.upgrade(t));
    assert.equal(s.ashes, before - G.PACK.upgradeCosts[i-1]);
  }
  assert.equal(Cards.eligible(s,"gallows"), false);
  assert.equal(s.upgrade(t), false);
  assert.equal(Cards.towerStats(t).rate, G.TOWERS.gallows.rate);
  assert.ok(Cards.towerStats(t).dmg / G.TOWERS.gallows.dmg < 3.5);
});

test("stat previews equal the values granted by all card types and rarities", () => {
  const s = create();
  for (const { id } of G.CARDS) for (let rarityIdx=0; rarityIdx<G.RARITIES.length; rarityIdx++) {
    const a = { ...s, player: { ...s.player, hp: 42 }, hand: [], owned: {}, collection: [] };
    const pull = card(id,rarityIdx), fx = Cards.effect(a,pull);
    assert.ok(fx.text && !/NaN|undefined/.test(fx.text), id);
    assert.equal(a.collection.length, 0);
    Cards.apply(a,pull);
    for (const [k,v] of Object.entries(fx.stats || {})) {
      assert.ok(Number.isFinite(v), id);
      assert.equal(a.player[k], v);
    }
    if (fx.tower) assert.deepEqual(a.hand[0],fx.tower);
    if (fx.luck) assert.equal(a.bonusLuck,fx.luck);
    if (fx.ash) assert.equal(a.ashes,fx.ash);
  }
});

test("drafting filters capped equipment, a second candle and unusable consumables", () => {
  const s = create();
  assert.equal(Cards.eligible(s,"vial"),false);
  s.player.hp = 68; assert.ok(Cards.eligible(s,"vial"));
  for (const id of ["candle","draught","twin","pierce","chill","axe","ward","boots","chalice","storm","thorns","brand","magnet"]) {
    let n = 0;
    while (Cards.eligible(s,id) && n++ < 10) Cards.apply(s,card(id,4));
    assert.ok(n <= 10 && !Cards.eligible(s,id),id);
  }
  s.wave = 9;
  assert.equal(Cards.eligible(s,"seal"),false);
  assert.ok(s.player.proj <= 4 && s.player.critC <= 0.8 && s.player.pierce <= 5);
  for (const type of Object.keys(G.TOWERS)) for (let i=0;i<G.PACK.towerLevelCap;i++) Cards.apply(s,card(type));
  s.packsOpened = 99;
  for (let i=0; i<100; i++) {
    const draft = Cards.draft(s, G.rng(i));
    assert.equal(draft.length, G.PACK.cardsPerPack);
    assert.ok(draft.every(c => Cards.eligible(s,c.id)));
    assert.ok(draft.some(c => G.CARD[c.id].kind === "weapon"));
  }
  s.player.hp = s.player.maxHp;
  const last = Cards.draft(s, G.rng(47));
  assert.deepEqual(last.map(c => c.id).sort(), ["cadence", "hellfire"]);
});

test("a synergy requires a placed tower, its bonus never compounds when moved", () => {
  const s = create();
  Cards.apply(s, card("bell"));
  Cards.apply(s, card("cadence"));
  assert.ok(!s.active.has("resonance"));
  const t = s.hand[0];
  assert.ok(s.place(t,480,260));
  assert.ok(s.active.has("resonance"));
  const base = Cards.towerStats(t);
  const active = Cards.towerLive(s,t);
  assert.equal(active.rate,base.rate * 1.3);
  assert.equal(active.dmg,base.dmg * G.WORLD.consecration);
  assert.ok(s.place(t,620,260));
  assert.equal(t.body.position.x,620);
  assert.equal(t.body.position.y,260);
  assert.equal(Cards.towerLive(s,t).dmg,base.dmg);
  assert.equal(Cards.towerLive(s,t).rate,active.rate);
});

test("every advertised synergy is reachable in either order", () => {
  const s = create();
  for (const syn of G.SYNERGIES) for (const pair of [syn.needs, syn.needs.slice().reverse()]) {
    const a = { ...s, player: { ...s.player }, hand: [], towers: [], owned: {}, collection: [], active: new Set() };
    assert.equal(pair.length,2);
    for (const id of pair) {
      assert.ok(Cards.synergyHints(a,id).includes(syn));
      Cards.apply(a,card(id));
      a.towers.push(...a.hand.splice(0));
      Cards.refreshSynergies(a);
    }
    assert.ok(a.active.has(syn.id));
    assert.ok(!Cards.synergyHints(a,pair[0]).includes(syn));
  }
});
