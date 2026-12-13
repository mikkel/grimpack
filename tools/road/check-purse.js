/* Reproduce the decisions of an *unshipped* shopping candidate using
   the browser forward. Load directly from the research directory so a
   study can never install parameters into the game. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { createHash } = require("node:crypto");
const { heldOut } = require("./held-out.js");
const Nets = require("../../road/nets.js");
const { width, heads, extra } = require("./purse.js");
function choices(buffer, seed, infer) {
  assert.deepEqual(
    [0, 4, 8].map((i) => buffer.readUInt32LE(i)),
    [width, heads, heads + extra],
  );
  const row = (width + heads + extra) * 4,
    picks = [];
  let pos = 12,
    rows = 0;
  while (pos < buffer.length) {
    const meta = (i) => buffer.readFloatLE(pos + 4 * (width + heads + i));
    const count = meta(3);
    assert.ok(Number.isInteger(count) && count > 0 && count <= 6);
    let best = 0,
      at = 0;
    for (let j = 1; j <= count; j++) {
      // No outcomes or pilot choices enter the model.
      assert.deepEqual([meta(0), meta(1), meta(3), meta(4)], [seed, picks.length, count, j]);
      const input = Array.from({ length: width }, (_, i) => buffer.readFloatLE(pos + i * 4));
      const [tonight, chapter] = infer(input);
      const delta = tonight + chapter;
      assert.ok(Number.isFinite(delta));
      if (delta < best) {
        best = delta;
        at = j;
      }
      rows++;
      pos += row;
    }
    picks.push(at);
  }
  assert.equal(pos, buffer.length);
  return { picks, rows };
}
function check(folder, report) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(folder, name + ".json"), "utf8"));
  const model = read("purse");
  const { start, count, sha256 } = heldOut("purse", { purse: report }, { purse: model });
  const infer = Nets.routed(model);
  const decisions = createHash("sha256"),
    data = createHash("sha256");
  const probe = read("purse-probe");
  let maxError = 0,
    maxRouteError = 0;
  for (const [i, x] of probe.x.entries()) {
    const y = infer.inspect(x);
    for (const [j, v] of y.output.entries()) maxError = Math.max(maxError, Math.abs(v - probe.y[i][j]));
    for (const [j, v] of y.routing.entries())
      maxRouteError = Math.max(maxRouteError, Math.abs(v - probe.routing[i][j]));
  }
  assert.ok(maxError < 1e-4 && maxRouteError < 1e-5);
  let rows = 0,
    offers = 0,
    packs = 0;
  for (const part of ["train", "guard", "validation", "test"]) {
    for (const [a, b] of report.seedIntervals[part]) {
      for (let seed = a; seed < b; seed++) {
        const bytes = fs.readFileSync(path.join(folder, "purse-" + seed + ".f32"));
        data.update(bytes);
        if (part !== "test") continue;
        const record = choices(bytes, seed, infer);
        decisions.update(Buffer.from(record.picks));
        rows += record.rows;
        offers += record.picks.length;
        packs += record.picks.filter((v) => v === 0).length;
      }
    }
  }
  assert.equal(data.digest("hex"), report.data);
  assert.equal(rows, report.rows.test);
  assert.equal(offers, report.test.all.choices);
  assert.equal(packs, report.test.model.packs);
  const pickSHA256 = decisions.digest("hex");
  assert.equal(pickSHA256, report.test.pickSHA256);
  return { start, count, sha256, rows, offers, packs, maxError, maxRouteError, pickSHA256 };
}
if (require.main === module) {
  const report = require("../../docs/run-reports/v24-purse.json");
  console.log(check(process.argv[2], report));
}
module.exports = { check, choices };
