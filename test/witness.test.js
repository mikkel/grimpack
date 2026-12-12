"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../road/witness.js");
const J = require("../road/pilgrimage.js");
const { play } = require("../tools/road/study.js");

function end(w) {
  while (w.game.phase === "wave" || w.game.phase === "dying") w.step();
  return w.game;
}
function result(gen) {
  let r;
  do r = gen.next();
  while (!r.done);
  return r.value;
}
function summary(s) {
  return JSON.parse(
    JSON.stringify([s.wave, s.phase, s.tick, s.kills, s.stats, s.lights, J.trace(s.road), s.collection]),
  );
}

test("links encode only legal fork and placement choices", () => {
  const o = W.settings({ seed: 0, mode: "torment", way: "..1..", posts: "03100" });
  assert.deepEqual(o, { seed: 0, mode: "torment", way: "..1", posts: "031" });
  assert.deepEqual(W.settings({ seed: 2 ** 32, mode: "hunt", way: "0<a", posts: "0234000" }), W.settings());
  assert.deepEqual(W.change(o, 7, "way", 2).way, "..1.2");
  assert.equal(W.change(o, 10, "posts", 3).posts, "0310000003");
  assert.throws(() => W.change(o, 5, "way", 0));
  assert.throws(() => W.change(o, 7, "way", 4));
  const sites = J.graph(100);
  const walk = (track) => {
    if (track.length === 10) return [J.trace({ track, sites })];
    const from = sites[track.length - 1].find((v) => v.id === track.at(-1).id);
    return from.exits.flatMap((i) =>
      (from.exits.length === 2 ? [false, true] : [false]).flatMap((called) =>
        walk([...track, { id: sites[track.length][i].id, called }]),
      ),
    );
  };
  assert.equal(new Set(walk([{ id: "1.0" }])).size, 4 ** 7);
});
test("a spectator replay matches the study and can retake the same dawn", () => {
  const w = W.create({ seed: 100 });
  const states = [];
  do {
    const s = end(w);
    states.push(summary(s));
  } while (w.next());
  assert.ok(w.ended());
  assert.equal(w.game.phase, "win");
  const observed = w.game;
  const a = play({ seed: 100, profile: "reader", route: "careful", diff: "vigil" });
  assert.deepEqual(
    [a.kills, a.lost, a.hits, a.cards],
    [observed.kills, observed.stats.stolen, observed.stats.hits, observed.collection.map((c) => c.id)],
  );
  assert.equal(w.jump(9), 9);
  const original = w.dawn,
    placement = w.view.post,
    path = w.view.pick;
  assert.equal(w.view.night, 9);
  const options = w.options;
  assert.deepEqual(summary(end(w)), states[8]);
  const compare = result(W.trial(original, options, "way", path));
  assert.equal(compare.end, 10);
  assert.equal(compare.cleared, true);
  assert.equal(compare.kills, observed.kills - states[7][3]);
  assert.equal(compare.track, J.trace(observed.road));
  const other = (path + 1) % 4;
  w.revise("way", other);
  assert.equal(w.view.pick, other);
  assert.equal(w.jump(10), 9);
  const committed = w.view.plan.forecast;
  w.revise("posts", 3);
  assert.equal(w.view.post, 3);
  assert.deepEqual(w.view.plan.forecast, committed);
  assert.equal(w.dawn, original);
  w.revise("posts", placement);
  w.revise("way", path);
  assert.deepEqual(summary(end(w)), states[8]);
  assert.ok(w.next());
  assert.deepEqual(summary(end(w)), states[9]);
});
