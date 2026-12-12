/* Verify the CPU forward against the trained model before publishing
   any weights. One script for file:// browsers and Node campaigns. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const nets = require("../../road/nets.js");
const root = path.resolve(__dirname, "../..");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sha = (model) => createHash("sha256").update(JSON.stringify(model)).digest("hex");
function pack(pairs) {
  const models = {},
    report = {};
  for (const [key, folder] of pairs) {
    const prefix = path.join(folder, key);
    const m = (models[key] = read(prefix + ".json")),
      r = (report[key] = read(prefix + "-report.json"));
    assert.equal(r.sha256, sha(m));
    const compare = read(prefix + "-probe.json");
    const infer = m.encode ? nets.routed(m) : nets.generator(m);
    assert.equal(m.format, "f32le");
    const prior = !m.encode && nets.draw(m);
    let error = 0,
      routeError = 0;
    if (prior) assert.equal(compare.x.length, m.rows);
    for (const [i, row] of compare.x.entries()) {
      const observed = prior ? { output: infer(row) } : infer.inspect(row);
      const output = observed.output;
      assert.equal(output.length, compare.y[i].length);
      for (let j = 0; j < output.length; j++) error = Math.max(error, Math.abs(output[j] - compare.y[i][j]));
      if (prior) {
        const y = prior(() => (i + 0.5) / m.rows);
        assert.deepEqual(y, output, "Prior row " + i);
      } else {
        const weights = compare.routing[i];
        assert.equal(weights.length, observed.routing.length);
        for (let j = 0; j < weights.length; j++)
          routeError = Math.max(routeError, Math.abs(weights[j] - observed.routing[j]));
      }
    }
    assert.ok(error < 1e-4, key + " parity " + error);
    assert.ok(routeError < 1e-5, key + " route parity " + routeError);
    r.probe = { input: compare.x[0], output: compare.y[0], maxError: error, count: compare.x.length };
    if (!prior) Object.assign(r.probe, { routing: compare.routing[0], maxRouteError: routeError });
    console.log(key, JSON.stringify(m).length, "bytes", compare.x.length, "checks", error);
  }
  const source = `/* Generated with tools/road/bundle.js. See docs/ROAD.md. */
(function (root, models) {
  if (typeof module !== "undefined" && module.exports) module.exports = models;
  else root.RoadModels = models;
})(globalThis, {
${Object.entries(models)
  .map(([id, model]) => "  " + id + ": " + JSON.stringify(model) + ",")
  .join("\n")}
});
`;
  fs.writeFileSync(path.join(root, "road/trained.js"), source);
  fs.writeFileSync(path.join(root, "docs/run-reports/v24-models.json"), JSON.stringify(report, null, 2) + "\n");
}
if (require.main === module) pack(process.argv.slice(2).map((item) => item.split("=")));
module.exports = { sha, pack };
