"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

test("returning players fetch the game, controls and stylesheet as one release", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const version = require("../package.json").version;
  // GitHub Pages may cache each URL independently. Files under assets/
  // (including Matter.js) have their own lifetimes.
  const files = new Set();
  for (const [, file, query] of html.matchAll(/(?:src|href)="([^/"?]+\.(?:css|js))([^"]*)"/g)) {
    assert.ok(fs.existsSync(path.join(root, file)), "missing " + file);
    assert.ok(!files.has(file), "duplicate " + file);
    files.add(file);
    assert.equal(query, "?v=" + version, file);
  }
  for (const key of ["game.js", "engine.js", "style.css"]) assert.ok(files.has(key), "unlinked " + key);
});
