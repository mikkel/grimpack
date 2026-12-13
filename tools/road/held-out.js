/* Match an independent JS study to the exported trainer's held-out
   campaigns. The half-open intervals may change as the collection grows. */
"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
function heldOut(
  name,
  manifest = require("../../docs/run-reports/v24-models.json"),
  models = require("../../road/trained.js"),
) {
  const { seedIntervals: ranges, sha256 } = manifest[name];
  assert.deepEqual(Object.keys(ranges).sort(), ["guard", "test", "train", "validation"]);
  const all = Object.values(ranges)
    .flat()
    .sort((a, b) => a[0] - b[0]);
  let prev = -1;
  for (const [a, b] of all) {
    assert.ok(
      Number.isSafeInteger(a) && Number.isSafeInteger(b) && a >= prev && b > a,
      "Invalid or overlapping campaign sets",
    );
    prev = b;
  }
  assert.equal(ranges.test.length, 1, "This study requires a single block of test campaigns");
  const [start, end] = ranges.test[0];
  assert.equal(
    createHash("sha256").update(JSON.stringify(models[name])).digest("hex"),
    sha256,
    "Model differs from the trainer's export",
  );
  return { start, count: end - start, sha256 };
}
module.exports = { heldOut };
