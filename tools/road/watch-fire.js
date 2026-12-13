/* Can a knight with simpler movement make up for the choice of perch?
   Start at the Double's actual Vigil dawn, hold the whole build fixed,
   and move just one tower. Independently vary one part of the walker:
   whether to head for a threatened brazier. Neither replay carries over. */
"use strict";
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { isMainThread, parentPort } = require("node:worker_threads");
const Engine = require("../../engine.js");
const Garrison = require("../../road/garrison.js");
const Council = require("../../road/council.js");
const W = require("../../road/witness.js");
const Player = require("./player.js");
const { measured } = require("./revision.js");
const { runBatch } = require("./study.js");
const protocol = createHash("sha256");
for (const f of [__filename, "../../road/witness.js"])
  protocol.update(JSON.stringify(readFileSync(require.resolve(f), "utf8").replaceAll("\r\n", "\n")));
const digest = protocol.digest("hex");
function walk(build, ignoreFire) {
  const battle = W.revisit(build, false),
    s = battle.game;
  const walker = Player.create("walker", "read", { ignoreFire });
  assert.equal(walker.interval, 17);
  let cmd;
  while (!battle.result) {
    if (s.tick >= 160 * Engine.HZ) throw Error("Walker did not finish the night");
    if (s.tick % walker.interval === 0) cmd = walker.steer(s);
    battle.step(cmd);
    cmd.dash = cmd.knell = false;
  }
  const { cleared, hurt, loss } = battle.result;
  return {
    cleared,
    hurt,
    loss,
    ticks: s.tick,
    hp: cleared ? Math.ceil(s.player.hp) : null,
    earned: cleared ? s.result.earned : null,
  };
}
function watch(build) {
  const s = Engine.create({ checkpoint: build });
  const order = s.towers
    .map((t, index) => ({ t, index }))
    .sort((a, b) => b.t.level - a.t.level || a.index - b.index);
  for (const { t, index } of order) {
    const hints = Council.advise(s, t);
    if (hints.length < 2) continue;
    assert.deepEqual(
      hints.map((p) => p.icon),
      ["skull", "flame"],
    );
    const choice = Garrison.compare(s, t, hints).best.site.icon;
    const o = { choice, index, level: t.level, type: t.type };
    for (const { x, y, icon } of hints) {
      const post = Engine.create({ checkpoint: build }),
        tower = post.towers[index];
      const held = tower.x === x && tower.y === y;
      if (!held) assert.ok(post.place(tower, x, y));
      const state = post.checkpoint();
      o[icon] = { x, y, held, watch: walk(state, false), ignore: walk(state, true) };
    }
    return o;
  }
  return null;
}
function experiment(job) {
  const { seed, diff: mode } = job;
  const movie = W.create({ seed, mode });
  const days = [];
  do {
    const s = movie.game,
      night = s.wave;
    let build;
    const opening = W.trial(movie.dawn, movie.options, "posts", 0, true, (seal) => (build = seal));
    assert.equal(opening.next().value.tick, 0);
    opening.return();
    assert.ok(build);
    const marks = watch(build);
    const site = movie.view.plan.site.name;
    while (s.phase === "wave" || s.phase === "dying") movie.step();
    days.push({ night, site, ticks: s.tick, hp: Math.ceil(s.player.hp), marks });
  } while (movie.next());
  return { ...job, days, won: movie.game.phase === "win" };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7825300" },
      count: { type: "string", default: "120" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const batch = Array.from({ length: +v.count }, (_, i) => ({
    id: "watch-fire",
    seed: +v.start + i,
    diff: "vigil",
    protocol: digest,
  }));
  return runBatch(batch, v, __filename, 2);
}
if (require.main === module) {
  if (!isMainThread) parentPort.on("message", (job) => parentPort.postMessage(measured(experiment(job))));
  else
    main().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
module.exports = { watch, walk, digest, experiment };
