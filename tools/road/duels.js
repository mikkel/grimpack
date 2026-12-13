/* Recreate three public Torment challenges from the unopened seed.
   Each solution changes only placement priorities on specified nights.
   The resulting movement, later layouts, drafts and targets can change. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const W = require("../../road/witness.js");
const Trial = require("../../road/trial.js");
const { revision } = require("./revision.js");

// Rows group both tolls at one place. The spectator groups both blessings.
const order = [0, 2, 1, 3];
const choices = [
  ["split", "The split bell", 7261018, 8, "0110", 3, "3"],
  ["narrow", "The narrow road", 7261051, 9, "0010", 3, "1"],
  ["graves", "Four graves", 7261081, 9, "0000", 2, "2"],
];
function run(dawn, options, k) {
  const it = W.trial(dawn, options, "way", order[k]);
  let v;
  do v = it.next();
  while (!v.done);
  const { picked, site, called, cleared, end, lost, hurt, hp, first } = v.value;
  assert.equal(picked, order[k]);
  return { site, called, cleared, end, lost, hurt, hp, opening: first.hurt };
}
function collect() {
  const data = { revision: revision(), cases: [] };
  for (const [slug, title, seed, night, expect, pick, code] of choices) {
    const options = { mode: "torment", seed };
    const { dawn } = Array.from(W.batch({ key: "reach", options, indices: [night] })).at(-1).result;
    const t = Trial.create(dawn);
    assert.equal(t.night, night);
    assert.equal(t.seed, seed);
    const rows = t.options.map((p, i) => {
      const out = run(dawn, options, i);
      assert.equal(p.site, out.site);
      assert.equal(p.early, out.called);
      return out;
    });
    const pattern = rows.map((r) => Number(r.cleared)).join("");
    assert.equal(pattern, expect);
    const posts = "0".repeat(night - 1) + code;
    const right = W.change({ ...options, posts }, night, "way", order[pick]);
    const escape = run(dawn, right, pick);
    assert.ok(!rows[pick].cleared && escape.cleared, title + " needs a rescue");
    const link = "road/?" + new URLSearchParams({ ...right, night, tick: 0 });
    data.cases.push({ slug, title, dawn, rows, pick, link, escape });
  }
  return data;
}
function encode(data) {
  return "/* Rebuild with node tools/road/duels.js */\nwindow.RoadDuels = " + JSON.stringify(data) + ";\n";
}
if (require.main === module) {
  const path = "road/duels.js";
  const data = encode(collect());
  if (process.argv.includes("--check")) assert.equal(data, fs.readFileSync(path, "utf8"));
  else fs.writeFileSync(path, data);
}
module.exports = { choices, run, collect, encode };
