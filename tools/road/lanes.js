/* Offline level design pool. Use all eight building styles equally, draw
   independent parameters and retain candidates on the actual tile map. */
"use strict";
const path = require("node:path"),
  fs = require("node:fs");
const G = require("../../balance.js");
const M = require("../../road/masonry.js");
const strategy = require("../../road/survey.js");
const districts = ["gate", "fen", "kiln", "tomb", "abbey", "ice", "rust", "heart"];
function train(folder, count) {
  const output = [];
  for (const [i, form] of M.forms.entries()) {
    const site = { form, region: districts[i] },
      random = G.rng(0x716e29c0 + i);
    const bucket = [];
    for (let j = 0; j < count; j++) {
      const params = Array.from({ length: M.size }, () => random() * 2 - 1);
      const map = M.create(site, params, i * count + j);
      const { merit, gain, choices, worst, detour, longWalk, dead } = strategy.read(map);
      bucket.push({ params, merit, gain, choices, worst, detour, longWalk, dead });
    }
    const top = bucket.sort((a, b) => b.merit - a.merit).slice(0, Math.floor(count / 8));
    const avg = (items) =>
      Object.fromEntries(
        ["merit", "choices", "gain", "worst", "detour", "longWalk", "dead"].map((k) => [
          k,
          Math.round((items.reduce((v, o) => v + o[k], 0) * 100) / items.length) / 100,
        ]),
      );
    console.log(form, "random", JSON.stringify(avg(bucket)), "selected", JSON.stringify(avg(top)));
    for (const row of top) output.push(...row.params);
  }
  fs.writeFileSync(path.join(folder, "stone.f32"), Buffer.from(new Float32Array(output).buffer));
}
if (require.main === module) train(process.argv[2], Number(process.argv[3] || 4096));
