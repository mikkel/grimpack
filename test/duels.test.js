"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const Trial = require("../road/trial.js");
const Player = require("../tools/road/player.js");
const Duel = require("../tools/road/duels.js");
const { revision } = require("../tools/road/revision.js");
const { pathCode } = require("../road/pilgrimage.js");

function read() {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../road/duels.js"), "utf8"), { window });
  return JSON.parse(JSON.stringify(window.RoadDuels));
}

test("each mastery challenge starts at the public Torment dawn and offers a verified escape", () => {
  const data = read();
  assert.deepEqual(data.revision, revision());
  assert.equal(data.cases.length, 3);
  const approaches = [];
  for (const [i, c] of data.cases.entries()) {
    const [slug, title, seed, night, expect, index, post] = Duel.choices[i];
    const t = Trial.create(c.dawn, c);
    assert.deepEqual([c.slug, c.title, t.seed, t.night, t.mode], [slug, title, seed, night, "Torment"]);
    const s = t.restart();
    for (const [j, plan] of s.road.offers.entries()) {
      assert.equal(t.rival(plan), c.rows[j * 2]);
      assert.equal(t.rival(plan.early), c.rows[j * 2 + 1]);
    }
    assert.equal(c.rows.map((row) => Number(row.cleared)).join(""), expect);
    const url = new URL(c.link, "https://example.org/");
    assert.equal(url.pathname, "/road/");
    const q = Object.fromEntries(url.searchParams);
    assert.equal(+q.seed, t.seed);
    assert.equal(q.mode, "torment");
    assert.equal(+q.night, night);
    assert.equal(q.way, pathCode(q.way));
    assert.equal(q.way, ".".repeat(night - 3) + [0, 2, 1, 3][index]);
    assert.equal(q.posts, "0".repeat(night - 1) + post);
    approaches.push(+post);
    assert.equal(index, c.pick);
    assert.equal(c.rows[index].cleared, false);
    assert.ok(c.escape.cleared && c.escape.hp > 0);
    assert.equal(c.escape.site, c.rows[index].site);
    assert.equal(c.escape.called, c.rows[index].called);
    assert.throws(() => Trial.create(c.dawn, data.cases[(i + 1) % 3]), /match/);
  }
  assert.deepEqual(approaches.sort(), [1, 2, 3]);
  if (process.env.VERIFY_RELEASE) assert.deepEqual(Duel.collect(), data);
});

test("clearing a losing path earns the challenge without requiring the same moves as the original knight", () => {
  const c = read().cases.find((x) => x.slug === "graves");
  const t = Trial.create(c.dawn, c);
  const s = t.restart();
  assert.ok(s.travel(t.options[c.pick].id, false));
  // Repeat the winning proof with the playable trial API. Change just the
  // night-nine placement priority. Restore the normal Double for Vesper.
  for (const n of [9, 10]) {
    if (n === 10) assert.ok(s.travel(s.road.offers[0].site.id, false));
    const control = Player.create(
      "double",
      "counsel",
      n === 9 ? { suggest: Player.profiles.skull.suggest, reconsider: null } : {},
    );
    control.build(s);
    let move;
    while (s.phase === "wave") {
      if (s.tick % control.interval === 0) move = control.steer(s);
      s.step(move);
      move.knell = move.dash = false;
    }
    assert.equal(s.wave, n);
    t.record(s);
  }
  assert.equal(s.phase, "win");
  const v = t.finish(s);
  assert.ok(v.won && v.rescued);
  assert.equal(v.index, c.pick);
  assert.equal(v.damage, c.escape.hurt);
  assert.equal(v.opening, c.escape.opening);
  assert.equal(v.lost, c.escape.lost);
  assert.equal(Math.ceil(s.player.hp), 10);
});
