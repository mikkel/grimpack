/* Follow two ordinary controllers through the release player seeds.
   Freeze the actual inputs on every night. Only at a fall or theft can
   the Double try replacing the last part of that fight. */
"use strict";
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { parentPort, isMainThread } = require("node:worker_threads");
const { measured } = require("./revision.js");
const { runBatch } = require("./study.js");
const Engine = require("../../engine.js");
const Echo = require("../../road/echo.js");
const Escape = require("../../road/escape.js");
const Player = require("./player.js");
const protocol = () => {
  const h = createHash("sha256");
  for (const name of [__filename, "../../road/echo.js", "../../road/escape.js"]) {
    h.update(JSON.stringify(fs.readFileSync(require.resolve(name), "utf8").replaceAll("\r\n", "\n")));
  }
  return h.digest("hex");
};
const end = (it) => {
  for (;;) {
    const v = it.next();
    if (v.done) return v.value;
  }
};
function prove(memory, from) {
  const attempt = memory.tryAgain(Player.create("double"), undefined, from);
  while (!attempt.ready) attempt.seek(19);
  while (attempt.game.phase === "wave" && attempt.game.tick < 14400) attempt.step();
  const { ticks, lost, hp, won } = memory.previous;
  return { ticks, lost, hp, won };
}
function evaluate(memory) {
  const { first } = memory;
  if (first.won && !first.lost) return null;
  const { key, tried, answer } = end(Escape.find(memory));
  assert.ok(key && key <= first.ticks);
  const times = Escape.moments(key);
  assert.ok(!memory.previous);
  // Compare with a single four-second rewind. The code under study
  // stops on the first success and does not see this comparison.
  const single = Math.max(0, Math.floor((key - 240) / 12) * 12);
  const base = prove(memory, single);
  if (answer) {
    const { from, ticks, lost, hp, won } = answer;
    assert.equal(from, times[tried - 1]);
    assert.deepEqual(prove(memory, from), { ticks, lost, hp, won });
    assert.ok(won && (!first.won || first.lost > lost));
  }
  const four = base.won && (!first.won || first.lost > base.lost);
  if (four) assert.ok(answer);
  return {
    key,
    four,
    tried,
    total: times.length,
    result: answer && {
      at: answer.from,
      end: answer.ticks,
      lost: answer.lost,
      hp: answer.hp,
      order: answer.order,
      dashing: answer.dashing,
    },
  };
}
function night(s, player) {
  if (s.phase === "road") {
    const chosen = player.choose(s);
    assert.ok(s.travel(chosen.site.id, !!chosen.called));
  }
  let seal;
  player.build(s, (cmd, ...args) => {
    if (cmd === "begin") seal = s.checkpoint();
    assert.ok(s[cmd](...args));
  });
  assert.ok(seal);
  const memory = Echo.remember(seal, s);
  let cmd;
  while (s.phase === "wave" && s.tick < 9000) {
    if (s.tick % player.interval === 0) cmd = player.steer(s);
    memory.step(cmd);
    cmd.dash = cmd.knell = false;
  }
  assert.ok(memory.first);
  return memory;
}
function trial(job) {
  const { seed, diff, profile } = job;
  const s = Engine.create({ seed, difficulty: diff, campaign: true });
  const player = Player.create(profile);
  const days = [];
  do {
    const memory = night(s, player);
    const { ticks, won, lost, hp, kills, damage } = memory.first;
    days.push({ site: s.map.name, ticks, won, lost, hp, kills, damage, search: evaluate(memory) });
  } while (s.phase === "road");
  return { ...job, won: s.phase === "win", days };
}
const pair = [
  ["walker", "vigil"],
  ["touch", "torment"],
];
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "6910010" },
      count: { type: "string", default: "160" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const batch = [];
  const hash = protocol();
  for (let i = 0; i < +v.count; i++)
    for (const [profile, diff] of pair)
      batch.push({ id: "escapes", seed: +v.start + i, diff, profile, protocol: hash });
  return runBatch(batch, v, __filename, 4);
}
if (require.main === module) {
  if (isMainThread)
    main().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
  else parentPort.on("message", (j) => parentPort.postMessage(measured(trial(j))));
}
module.exports = { end, night, prove, evaluate, trial, protocol, pair };
