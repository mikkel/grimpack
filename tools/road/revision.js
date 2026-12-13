/* Which engine and policies actually ran in this worker? Include
   transitive imports such as physics and the frozen player. Pictures and
   documentation can change without affecting the simulation. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "../..");
let cached;
function revision() {
  if (cached) return cached;
  // Load lazily. An intervention worker may need to bind the paired
  // ParticleGAN forwards before anything imports the game.
  const files = new Set(["tools/road/study.js"]);
  function visit(entry) {
    const name = path.relative(root, entry.filename).split(path.sep).join("/");
    if (files.has(name)) return;
    files.add(name);
    entry.children.forEach(visit);
  }
  for (const file of ["../../engine.js", "./player.js"]) {
    require(file);
    visit(require.cache[require.resolve(file)]);
  }
  const h = createHash("sha256");
  for (const name of [...files].sort()) {
    const code = fs.readFileSync(path.join(root, name), "utf8").replaceAll("\r\n", "\n");
    h.update(JSON.stringify([name, code]));
  }
  cached = Object.freeze({
    simulationSha256: h.digest("hex"),
    modelsSha256: createHash("sha256")
      .update(JSON.stringify(require("../../road/trained.js")))
      .digest("hex"),
  });
  return cached;
}
function measured(row) {
  return { ...row, revision: revision() };
}
function identify(records) {
  const version = records[0]?.revision;
  for (const row of records) {
    if (
      row.revision?.simulationSha256 !== version?.simulationSha256 ||
      row.revision?.modelsSha256 !== version?.modelsSha256
    )
      throw Error("Cannot pool campaigns from different game or model revisions");
  }
  // Older, unmarked measurements must never be attributed to the
  // release in the checkout that happens to render the report.
  return version;
}
module.exports = { revision, measured, identify };
