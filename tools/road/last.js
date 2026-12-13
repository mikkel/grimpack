/* A public opening for each escape. Keep the four preceding fights off
   the phone. The playable night itself is recorded fresh by the game. */
"use strict";
const { readFileSync, writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const Engine = require("../../engine.js");
const Player = require("./player.js");
const Escape = require("../../road/escape.js");
const { revision } = require("./revision.js");
const { night, end, prove, protocol } = require("./escapes.js");

function collect() {
  const cases = [];
  for (const [slug, seed, difficulty, profile, n, from, finish, hp] of [
    ["bridge", 6910010, "vigil", "walker", 5, 1584, 1709, 7],
    ["parish", 6910011, "torment", "touch", 2, 420, 1155, 90],
  ]) {
    const s = Engine.create({ seed, difficulty, campaign: true });
    const p = Player.create(profile);
    let memory;
    for (let i = 0; i < n; i++) memory = night(s, p);
    const { answer } = end(Escape.find(memory));
    assert.equal(answer.from, from);
    assert.equal(answer.ticks, finish);
    const a = memory.tryAgain(null, undefined, from);
    while (!a.ready) a.seek(12);
    assert.equal(Math.ceil(a.game.player.hp), hp);
    assert.equal(prove(memory, from).won, true);
    const { ticks, won, lost } = memory.first;
    cases.push({ slug, profile, from, ticks, won, lost, opening: memory.opening });
  }
  return { revision: revision(), protocol: protocol(), cases };
}
function encode(data) {
  return "/* Rebuild with node tools/road/last.js */\nwindow.RoadLast = " + JSON.stringify(data) + ";\n";
}
if (require.main === module) {
  const path = "road/last.js",
    data = encode(collect());
  if (process.argv.includes("--check")) assert.equal(data, readFileSync(path, "utf8"));
  else writeFileSync(path, data);
}
module.exports = { collect, encode };
