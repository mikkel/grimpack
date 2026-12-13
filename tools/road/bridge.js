/* The last guided lesson is a real fork. Cache the public dawn so a
   phone can start at the choice without first simulating three fights. */
"use strict";
const { writeFileSync, readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const W = require("../../road/witness.js");
const Trial = require("../../road/trial.js");
const { revision } = require("./revision.js");
function collect() {
  const data = { revision: revision() };
  for (const [mode, seed] of [
    ["vigil", 255],
    ["torment", 100],
  ]) {
    const options = { mode, seed };
    const [snapshot] = Array.from(W.batch({ key: "reach", options, indices: [4] })).filter((r) => r.result);
    const state = Trial.create(snapshot.result.dawn);
    assert.equal(state.night, 4);
    assert.equal(state.seed, seed);
    assert.equal(state.fires, 4);
    data[mode] = snapshot.result.dawn;
  }
  return data;
}
function encode(data) {
  return "/* Rebuild with node tools/road/bridge.js */\nwindow.RoadBridge = " + JSON.stringify(data) + ";\n";
}
if (require.main === module) {
  const path = "road/bridge.js",
    data = encode(collect());
  if (process.argv.includes("--check")) assert.equal(data, readFileSync(path, "utf8"));
  else writeFileSync(path, data);
}
module.exports = { collect, encode };
