/* Check the published game through the normal controls. Leave combat,
   steering, cards, scoring and the clock alone. Two independent counters
   have to agree, one on the outputs and one on the built-in listener. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const { instrument, annotate } = require("./road/observations.js");
const name = process.env.BROWSER || "chromium";
const root = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
const url = new URL("?mode=vigil&seed=255", root);

function count() {
  let counts = {};
  const table = new Map(Object.entries(RoadModels).map(([key, model]) => [model, key]));
  RoadNets.observe((model) => {
    const key = table.get(model);
    if (!key) throw Error("Unregistered network");
    counts[key] = (counts[key] || 0) + 1;
  });
  window.takeCounts = () => {
    const out = counts;
    counts = {};
    return out;
  };
}

async function visit(b) {
  const p = await b.newPage({ viewport: { width: 1366, height: 830 } });
  const errors = [],
    runs = [];
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 125000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()]);
  });
  await p.addInitScript(instrument, { limit: 96 });
  await p.goto(url.href, { waitUntil: "domcontentloaded" });
  const click = (selector) => p.click(selector);
  const wait = (selector) => p.waitForSelector(selector);
  const closed = (id) => p.waitForSelector(id + "[open]", { state: "detached" });
  async function mark(stage, expected, detail) {
    const counts = await p.evaluate(() => window.takeCounts());
    for (const key of expected) assert.ok(counts[key] > 0, key + " missing at " + stage);
    runs.push({ stage, counts, detail });
    console.log(name, stage, JSON.stringify(counts), detail || "");
  }
  async function draft(night) {
    await click("#road-travel");
    await click("#pack-closed");
    await wait(".gcard:enabled");
    await click("#pack-ask");
    await wait(".gcard.favored");
    await click("#pack-end");
    await wait(".gcard.favored");
    const chosen = await p.innerText(".gcard.favored");
    await click(".gcard.favored");
    await closed("#pack-modal");
    await mark("Pack " + night, ["embers", "vow"], chosen.split("\n")[2]);
    if (await p.isVisible("#find-post")) {
      await click("#find-post");
      await wait("#field-choices");
      const guard = "#field-choices button:nth-child(2)";
      if (await p.isVisible(guard)) await click(guard);
      await click("#post-use");
    }
  }
  await wait("#btn-start:enabled");
  await p.evaluate(count);
  await click("#btn-start");
  await wait("#pilgrimage[open]");
  await mark("Cinder Gate", ["masonry", "director", "pitch", "grounds"]);
  await draft(1);
  await click("#btn-barrier");
  await click("#find-post");
  await wait("#field-choices");
  await click("#post-use");
  // Re-open the tower table after raising a stake. The player can
  // now compare a whole formation. Leave the original post in place.
  await click("#hand .slot:first-child");
  await click("#find-post");
  await wait("#field-choices button:nth-child(4)");
  await p.keyboard.press("Escape");
  await closed("#road-inspect");
  await mark("Tower, chain and team", ["pitch", "chains", "garrison"]);
  await click("#btn-begin");
  await wait("#app[data-phase=wave]");
  await p.keyboard.press("h");
  await wait("#pilgrimage[open] #weigh");
  // The transition to the next map occurs inside the final step.
  await mark("Night 1 and dawn", ["pulse", "opportunity", "stride", "footwork", "pursuit", "habit", "raid"]);
  await click("#weigh");
  await wait("#crossroads");
  await click("#road-ask");
  await wait("#road-counsel:visible");
  await p.keyboard.press("Escape");
  await closed("#road-inspect");
  await mark("Compare the roads", ["fates"]);
  await click("#fork button:nth-child(2)");
  await click("#summon");
  assert.equal(await p.textContent("#site-name"), "The Bell Kiln");
  await draft(2);
  await click("#btn-begin");
  await wait("#app[data-phase=wave]");
  await wait("#pilgrimage[open],#end-screen[open]");
  const result = (await p.isVisible("#end-screen")) ? "Fell" : "Cleared";
  await mark("Night 2 and result", ["calls", "cord"], result);
  const data = annotate(
    await p.evaluate(() => {
      RoadNets.observe(null);
      return window.readForwards();
    }),
  );
  for (const [key, record] of Object.entries(data))
    assert.equal(
      record.calls,
      runs.reduce((n, r) => n + (r.counts[key] || 0), 0),
      key,
    );
  assert.deepEqual(errors, []);
  const total = Object.values(data).reduce((n, r) => n + r.calls, 0);
  console.log(name, Object.keys(data).length, "networks", total, "calls");
  if (process.env.BROWSER_CAPTURE)
    fs.writeFileSync(
      process.env.BROWSER_CAPTURE,
      JSON.stringify({
        runs,
        runtime: name + " " + b.version(),
        site: url.protocol === "file:" ? "file" : url.href,
        data,
      }),
    );
}

async function main() {
  const b = await pw[name].launch();
  try {
    await visit(b);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
