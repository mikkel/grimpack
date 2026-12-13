"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");
const P = require("../tools/road/player.js");
const Echo = require("../road/echo.js");
const Rescue = require("../road/rescue.js");
function end(generator) {
  let item;
  do item = generator.next(); while (!item.done);
  return item.value;
}

test("a reprieve, a victory and a cleaner victory have different standards", () => {
  const fell = { won: false, standing: false, lost: 0 };
  const stole = { won: true, standing: false, lost: 1 };
  const safe = { won: true, standing: false, lost: 0 };
  const late = { won: false, standing: true, lost: 0 };
  assert.deepEqual([fell, stole, safe, late, null].map(Rescue.needed), [true, true, false, false, false]);
  assert.deepEqual(
    [fell, stole, safe, late].map((x) => Rescue.helped(fell, x)),
    [false, true, true, true],
  );
  assert.deepEqual(
    [fell, stole, safe, late].map((x) => Rescue.helped(stole, x)),
    [false, false, true, false],
  );
  assert.throws(() => end(Rescue.seek({ movable: false })), /defeat or theft/);
});
test("a single search tests at most three distinct posts and favors the fire after a theft", () => {
  const a = { x: 50, y: 80, index: 0, ward: 0.8, team: 0.4, trail: 0.8, crowd: 0 };
  const b = { ...a, x: 55, ward: 0.9, team: 0.2 };
  const c = { ...a, index: 1, ward: 0 };
  const d = { ...a, x: 360, ward: 0, crowd: 0.6 };
  const top = Rescue.shortlist([a, b, c, d], true);
  assert.equal(top[0].key, "ward");
  assert.equal(top[0].x, 55);
  assert.equal(top.length, 3);
  assert.equal(Rescue.shortlist([a, b], false).length, 1);
  assert.equal(Rescue.shortlist([c, d], true)[0].key, "team");
});
test("the Double's one-post search uses the real command tape and leaves the campaign in place", () => {
  const s = E.create({ campaign: true, seed: 75, difficulty: "torment" });
  P.create("bare").build(s, (cmd, ...args) => {
    if (cmd !== "begin") assert.ok(s[cmd](...args));
  });
  const saved = s.checkpoint();
  assert.ok(s.begin());
  const m = Echo.remember(saved, s);
  while (s.phase === "wave" && s.tick < 6000) m.step({});
  const before = JSON.stringify([m.first, s.stats, s.phase, s.tick, s.player.hp]);
  assert.ok(Rescue.needed(m.first));
  const it = Rescue.seek(m);
  assert.equal(it.next().value.survey, 1);
  const { tried } = end(it);
  assert.ok(tried.length >= 1 && tried.length <= 3);
  for (const r of tried) {
    const play = m.changePost(r.index, r.x, r.y);
    while (!play.advance(42)) {}
    for (const k of ["standing", "won", "ticks", "hp", "lost"]) assert.equal(play.recording.first[k], r[k]);
    assert.equal(Rescue.helped(m.first, play.recording.first), r.success);
  }
  assert.equal(JSON.stringify([m.first, s.stats, s.phase, s.tick, s.player.hp]), before);
  assert.equal(m.opening, saved);
  assert.equal(m.previous, undefined);
});
