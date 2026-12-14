"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");

const window = {};
vm.runInNewContext(fs.readFileSync(require.resolve("../settings.js"), "utf8"), { window });
const { load } = window.GrimSettings;

test("legacy quick packs and reduced combat motion do not opt out of new animations", () => {
  const saved = { fast: true, openings: false, reduced: true, subdued: false, music: .3, muted: true, steps: true };
  const s = load(saved, false);
  assert.ok(s.mapAnimation && s.packAnimation && !s.autoOpen);
  assert.ok(s.reduced && !s.subdued && s.muted && s.steps);
  assert.equal(s.music, .3);
  assert.ok(!("fast" in s) && !("openings" in s));
  assert.ok(saved.fast);
});

test("explicit animation and audio choices survive a change of device motion preference", () => {
  const saved = { mapAnimation: false, packAnimation: true, autoOpen: true, flame: "void", pace: .75,
    packSounds: false, instrument: "choir", effects: 0, music: 1 };
  const s = load(saved, true);
  assert.ok(s.reduced && s.subdued);
  for (const [key, value] of Object.entries(saved)) assert.equal(s[key], value);
  assert.deepEqual(load(s, false), s);
});

test("invalid preferences cannot stall an opening or reach the settings markup", () => {
  for (const flame of ["__proto__", "constructor", "<img>", null]) {
    const s = load({ flame, pace: 0, instrument: "unknown", effects: -1, music: 2, muted: "false",
      packAnimation: null, mapAnimation: 0, autoOpen: 1, unknown: "discard" }, false);
    assert.deepEqual(s, load({}, false));
  }
});
