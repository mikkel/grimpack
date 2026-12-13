/* A weight rounded by a single bit changed a collision and eventually
   the Double's route. Hold the browser math to the release runtime, even
   on a developer machine with a different native standard library. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { rng } = require("../balance.js");
const road = require("../road/math.js");
const geometry = require("../hunt/math.js");

function signatures(lib) {
  const hash = createHash("sha256");
  const buf = Buffer.alloc(24);
  const emit = (x) => {
    buf.writeDoubleLE(lib.exp(x), 0);
    buf.writeDoubleLE(lib.log(Math.abs(x)), 8);
    buf.writeDoubleLE(lib.tanh(x), 16);
    hash.update(buf);
  };
  for (const v of [
    0,
    1,
    Math.LN2 / 2,
    Math.LN2,
    1.5 * Math.LN2,
    2 ** -28,
    22,
    709.782712893384,
    745.1332191019411,
    Number.MIN_VALUE,
    Number.MAX_VALUE,
    2 ** -1022,
    Infinity,
  ]) {
    for (const sign of [-1, 1])
      for (const scale of [1 - Number.EPSILON, 1, 1 + Number.EPSILON]) emit(v * sign * scale);
  }
  const next = rng(0x7547825);
  for (let i = 0; i < 12000; i++) {
    emit(12 * next() - 6);
    emit(84 * next() - 42);
    emit(1520 * next() - 760);
    emit(next() * 2 ** Math.floor((next() - 0.5) * 2100));
  }
  return hash.digest("hex");
}

test("particle weights, map controls and shot scores use Node 24.22.1 arithmetic", () => {
  const pin = "66460c3cdc38efdb4a6af2616142555341d8bb389b75e05f7b74225adb467a66";
  assert.equal(signatures(road), pin);
  if (process.env.VERIFY_RELEASE) assert.equal(signatures(Math), pin);
  // Three actual inputs on which Chromium and Node disagreed.
  assert.equal(road.exp(-4.543041876843823), 0.01064098869584526);
  assert.equal(road.log(2.8813445439192256), 1.0582570407322276);
  assert.equal(road.tanh(0.09938857297917411), 0.09906260452546904);
  for (const f of ["exp", "tanh", "log"]) assert.ok(Number.isNaN(road[f](NaN)));
  assert.ok(Number.isNaN(road.log(-1)));
  assert.equal(Object.is(road.tanh(-0), -0), true);
});
test("the road keeps the geometry of the frozen v23 Hunt replay", () => {
  const next = rng(78);
  assert.notEqual(road, Math);
  assert.equal(road.random, Math.random);
  for (let i = 0; i < 2500; i++) {
    const a = (next() - 0.5) * 3000,
      b = (next() - 0.5) * 1200;
    for (const f of ["atan2", "sin", "cos", "hypot"]) assert.equal(road[f](a, b), geometry[f](a, b));
  }
});
