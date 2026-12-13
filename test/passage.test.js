"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const open = require("../road/passage.js"),
  ledger = require("../road/ledger.js"),
  engine = require("../engine.js");

test("the spectator passes one public dawn to the same release, link, mode and night", () => {
  let value;
  const storage = () => ({
    getItem: () => value,
    setItem: (_, v) => (value = v),
    removeItem: () => {
      value = undefined;
    },
  });
  const passage = open(storage, "v1");
  const options = { seed: 0, mode: "torment" };
  const link = "?seed=0&mode=torment&take=1&tick=10";
  const dawn = engine.create({ seed: 0, difficulty: "torment", campaign: true }).checkpoint();
  const leave = () => assert.ok(passage.leave(link, dawn, 120));
  const read = (d = passage, t = 150, url = link, o = options, n = 1) => d.collect(url, o, n, ledger.parse, t);
  leave();
  assert.equal(read(), dawn);
  assert.equal(read(), undefined);
  for (const args of [
    [open(storage, "v2")],
    [passage, 119],
    [passage, 124000],
    [passage, 150, "?wrong"],
    [passage, 150, link, { ...options, seed: 1 }],
    [passage, 150, link, { ...options, mode: "vigil" }],
    [passage, 150, link, options, 2],
  ]) {
    leave();
    assert.equal(read(...args), undefined);
    assert.equal(storage().getItem(), undefined);
  }
  assert.ok(passage.leave(link, "not a checkpoint", 120));
  assert.equal(read(), undefined);
  assert.equal(passage.leave(link, "1".repeat(100001)), false);
  const blocked = open(() => {
    throw Error("blocked");
  }, "v1");
  assert.equal(blocked.leave(link, dawn), false);
  assert.equal(read(blocked), undefined);
});
