"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../road/bells.js");
const F = require("../road/fates.js");
const P = require("../tools/road/player.js");
const W = require("../road/witness.js");
test("the seven calls count only intervening forks and show the price before crossing", () => {
  const forks = new Set([2, 3, 4, 6, 7, 8, 9]);
  const table = {};
  for (let path = 0; path < 128; path++) {
    const track = [];
    let bit = 0;
    for (let n = 1; n <= 10; n++) {
      const ring = Boolean(path & (1 << bit));
      const item = forks.has(n) ? (ring ? { called: "id" } : { passed: "id" }) : { gift: "boss" };
      if (forks.has(n)) {
        const next = B.tally(track, item);
        assert.equal(next.actions.length, bit + 1);
        assert.equal(next.actions.at(-1), ring);
        assert.equal(B.tally(track).actions.length, bit);
        bit++;
      }
      track.push(item);
    }
    const expected = path === 127 ? "silence" : path === 0 ? "choir" : "hand";
    const s = { phase: "win", road: { track } };
    const tally = B.tally(track);
    assert.equal(tally.rings + tally.gifts, 7);
    assert.equal(tally.ending, expected);
    assert.equal(B.win(s), expected);
    assert.ok(!B.win({ ...s, phase: "over" }));
    assert.ok(!B.win({ phase: "win" }));
    assert.ok(!B.tally(track.slice(0, 8)).ending);
    table[tally.ending] = (table[tally.ending] || 0) + 1;
  }
  assert.deepEqual(table, { choir: 1, hand: 126, silence: 1 });
});
test("records reveal earned pictures once, without trusting storage to supply text or image paths", () => {
  const records = { vigil: { endings: "<img>" }, torment: { endings: -1 } };
  const images = (v) => (v.match(/<img/g) || []).length;
  const sealed = B.gallery(records);
  assert.equal(images(sealed), 0);
  assert.ok(!sealed.includes(B.endings.silence.line));
  B.unlock(records.vigil, "choir");
  B.unlock(records.vigil, "choir");
  B.unlock(records.torment, "choir");
  assert.match(B.gallery(records), /Vigil · Torment/);
  assert.equal(images(B.gallery(records)), 1);
  assert.equal(images(B.gallery(records, true)), 0);
  B.unlock(records.torment, "silence");
  assert.equal(images(B.gallery(records)), 2);
  assert.match(B.gallery(records), /2 of 3/);
});
test("staying true to an ending only filters the four original ParticleGAN readings", () => {
  const u = W.create({ mode: "vigil", seed: 100 });
  while (u.game.phase === "wave") u.step();
  const s = u.game;
  const dawn = s.checkpoint();
  const reading = F.compare(s);
  for (const [early, style] of [
    [false, "choir"],
    [true, "silence"],
  ]) {
    const q = F.restrict(reading, early);
    assert.equal(q.rows.length, 2);
    assert.ok(q.rows.every((r) => reading.rows.includes(r) && !!r.plan.called === early));
    assert.equal(Math.min(...q.rows.map((r) => r.cost)), q.rows.find((r) => r.plan === q.best).cost);
    assert.equal(Math.min(...q.rows.map((r) => r.tonight)), q.rows.find((r) => r.plan === q.tonight).tonight);
    assert.equal(P.choose(s, style), q.best);
  }
  assert.equal(s.checkpoint(), dawn);
});
