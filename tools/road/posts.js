/* Paired deployment experiment on the floors actually chosen by the
   Double. Change one dawn, keep past decisions, then watch that night.
   Separately replay fixed commands to test the one-post practice aid. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { isMainThread, parentPort } = require("node:worker_threads");
const Engine = require("../../engine.js");
const Garrison = require("../../road/garrison.js");
const Council = require("../../road/council.js");
const W = require("../../road/witness.js");
const Echo = require("../../road/echo.js");
const Rescue = require("../../road/rescue.js");
const { runBatch } = require("./study.js");
const { measured } = require("./revision.js");

function protocol() {
  const hash = createHash("sha256");
  for (const file of [__filename, "../../road/witness.js", "../../road/echo.js", "../../road/rescue.js"])
    hash.update(JSON.stringify(fs.readFileSync(require.resolve(file), "utf8").replaceAll("\r\n", "\n")));
  return hash.digest("hex");
}
function end(iterator) {
  for (;;) {
    const step = iterator.next();
    if (step.done) return step.value;
  }
}
function checkPost(dawn, options, night, index, first) {
  const o = W.change(options, night, "posts", index);
  const memory = end(W.recording(dawn, o, Echo.remember));
  const m = memory.first;
  assert.deepEqual([m.won, m.lost, m.ticks], [first.cleared, first.loss, first.ticks]);
  if (!memory.movable || !first.opening.towers.length) return { unavailable: true };
  const { tried } = end(Rescue.seek(memory));
  return { tried };
}
// The placement rules can change where barricades were built. Hold
// those fixed as well. On the original build select the highest-level
// tower that really shows both public marks, breaking ties by arrival.
// Replay each legal post with the same reactive knight and pack.
function twoMarks(build, original) {
  const s = Engine.create({ checkpoint: build });
  const order = s.towers.map((t, i) => ({ t, i })).sort((a, b) => b.t.level - a.t.level || a.i - b.i);
  for (const { t, i } of order) {
    const hints = Council.advise(s, t);
    if (hints.length < 2) continue;
    assert.deepEqual(
      hints.map((p) => p.icon),
      ["skull", "flame"],
    );
    const duel = Garrison.compare(s, t, hints);
    const where = duel.best.site.icon;
    const result = { index: i, level: t.level, type: t.type, choice: where };
    for (const { x, y, icon } of hints) {
      const post = Engine.create({ checkpoint: build });
      const tower = post.towers[i];
      const held = tower.x === x && tower.y === y;
      if (!held) assert.ok(post.place(tower, x, y));
      const battle = W.revisit(post.checkpoint(), true);
      while (!battle.result) battle.step();
      const { cleared, hurt, loss } = battle.result;
      const ticks = battle.game.tick;
      if (held)
        assert.deepEqual(
          [cleared, hurt, loss, ticks],
          [original.cleared, original.hurt, original.loss, original.ticks],
        );
      const earned = cleared ? battle.game.result.earned : null;
      const hp = cleared ? Math.ceil(battle.game.player.hp) : null;
      result[icon] = { x, y, cleared, hurt, loss, ticks, held, earned, hp };
    }
    return result;
  }
  return null;
}
function posts(job) {
  const { seed, diff: mode } = job;
  if (!["vigil", "torment"].includes(mode)) throw Error("Expected vigil or torment");
  const movie = W.create({ seed, mode });
  const days = [];
  do {
    const s = movie.game,
      night = s.wave,
      dawn = movie.dawn;
    const entries = movie.view.moved.length;
    const gear = [],
      walls = [],
      layouts = [],
      drafts = [];
    const key = (values, data) => {
      const label = JSON.stringify(data);
      if (!values.includes(label)) values.push(label);
      return values.indexOf(label);
    };
    const checks = new Map();
    let build;
    const cases = W.orders.map((order, index) => {
      const r = end(
        W.trial(dawn, movie.options, "posts", index, true, index === 0 ? (seal) => (build = seal) : undefined),
      );
      assert.equal(r.site, movie.view.plan.site.name);
      assert.equal(r.picked, movie.view.pick);
      assert.equal(r.called, !!movie.view.plan.called);
      const { towers, walls: stakes, cards } = r.first.opening;
      const { cleared, loss, hurt, ticks } = r.first;
      assert.equal(cleared, r.cleared);
      const given = key(
        gear,
        towers.map((t) => [t.type, t.level]),
      );
      const position = key(
        layouts,
        towers.map((t) => [t.x, t.y]),
      );
      const draft = key(drafts, cards);
      const wall = key(walls, stakes);
      const base = { index, cleared, loss, hurt, ticks, hp: r.hp, given, position, draft, wall };
      if (cleared && !loss) return base;
      const id = JSON.stringify({ ...base, index: null });
      if (!checks.has(id)) checks.set(id, checkPost(dawn, movie.options, night, index, r.first));
      return { ...base, practice: checks.get(id) };
    });
    while (s.phase === "wave" || s.phase === "dying") movie.step();
    const first = cases[0];
    assert.deepEqual(
      [first.ticks, first.cleared, first.hp],
      [s.tick, s.phase !== "over", Math.ceil(s.player.hp)],
    );
    days.push({
      night,
      site: movie.view.plan.site.name,
      called: !!movie.view.plan.called,
      moved: entries,
      towers: s.towers.length,
      cases,
      marks: twoMarks(build, first),
    });
  } while (movie.next());
  return { ...job, days, won: movie.game.phase === "win" };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7825000" },
      count: { type: "string", default: "180" },
      jobs: { type: "string", default: "4" },
      diff: { type: "string", default: "torment" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const code = protocol();
  const batch = Array.from({ length: +v.count }, (_, i) => ({
    id: "posts",
    seed: +v.start + i,
    diff: v.diff,
    protocol: code,
  }));
  await runBatch(batch, v, __filename, 2);
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(measured(posts(job))));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { posts, checkPost, twoMarks, protocol, end };
