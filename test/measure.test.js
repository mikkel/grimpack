"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../engine.js");
const March = require("../procession.js");
const Cards = require("../cards.js");
const Measure = require("../road/measure.js");
const Council = require("../road/council.js");
const Nets = require("../road/nets.js");
const models = require("../road/trained.js");

test("a post can specialize, cover both needs or make the decision moot", () => {
  const samples = (...pairs) => pairs.map((values, x) => ({ x, y: 0, values }));
  const rows = samples([30, 40], [4, 90], [22, 66], [17, 55]);
  const r = Measure.rank(rows);
  assert.ok(r.compromise);
  assert.deepEqual(r.maxima, [30, 90]);
  assert.deepEqual(
    r.best.map((p) => p.x),
    [0, 1, 2],
  );
  assert.equal(r.ratio(rows[2], 2), Math.min(22 / 30, 66 / 90));
  assert.equal(Measure.rank(rows.slice(0, 2)).compromise, false);
  assert.equal(Measure.rank(samples([30, 0], [4, 0])).distinct, false);
  const tied = Measure.rank(samples([4, 7], [6, 5], [6, 7]));
  assert.ok(!tied.distinct && tied.best.every((p) => p.x === 2));
  assert.equal(Measure.rank([]), null);
});

test("each post is legal and measured by the live routed model, without touching the save", () => {
  const s = Engine.create({ seed: 100, campaign: true });
  s.openPack();
  assert.equal(Measure.scan(s, s.pack[0]), null);
  s.takeCard(0);
  const t = s.hand[0];
  assert.ok(t && t.type !== "font");
  const checkpoint = s.checkpoint();
  const seen = [];
  let board;
  Nets.observe((model, input, y, weights) => {
    if (model === models.pitch) seen.push(Array.from(weights));
  });
  try {
    board = Measure.scan(s, t);
  } finally {
    Nets.observe(null);
  }
  assert.ok(board.rows.length > 100);
  assert.ok(seen.length >= board.rows.length);
  assert.ok(seen.some((a) => a.some((w, i) => Math.abs(w - seen[0][i]) > 0.0001)));
  assert.equal(board.origin, null);
  assert.notEqual(board.tower, t);
  for (const row of board.rows) {
    assert.equal(s.towerError(t, row.x, row.y), "");
    assert.ok(row.values.every(Number.isFinite));
    assert.ok(row.values[1] >= 0 && row.values[1] <= 100.00001);
  }
  const post = board.best[1];
  assert.equal(board.select(s.player), false);
  assert.ok(board.select(post));
  const reading = Council.forecast(board.view, board.tower, post);
  assert.deepEqual(post.values, [52 * reading.production, 100 * reading.coverage]);
  assert.equal(s.checkpoint(), checkpoint);
  assert.ok(board.apply());
  assert.equal(s.hand.length, 0);
  assert.equal(s.towers[0], t);
  assert.equal(t.x, post.x);
  assert.equal(t.y, post.y);
  const after = s.checkpoint();
  const move = Measure.scan(s, t);
  assert.equal(move.origin.x, post.x);
  move.select(move.rows.find((p) => p.x !== post.x));
  assert.equal(s.checkpoint(), after);
  move.reset();
  assert.ok(move.apply());
  assert.equal(s.checkpoint(), after);

  // Simulate a change to the legal ground between opening and confirming.
  const other = move.rows.find((p) => p.x !== post.x);
  move.select(other);
  s.player.x = other.x;
  s.player.y = other.y;
  assert.equal(move.apply(), false);
  assert.equal(t.x, post.x);
  assert.equal(t.y, post.y);

  const font = { type: "font", rarityIdx: 0, level: 1 };
  s.hand.push(font);
  const aura = Measure.scan(s, font);
  assert.ok(aura.font);
  assert.equal(aura.maxima[0], 1);
  for (const p of aura.rows) {
    const site = { ...font, x: p.x, y: p.y };
    const st = Cards.towerLive(aura.view, site);
    assert.deepEqual(p.values, [March.survey(aura.view, site, st).haste, st.heal]);
  }
});
