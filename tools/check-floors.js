/* Inspect eight proposals in a real browser. The only modified
   object is the test's reference to the spectator. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const { GAME_URL: base, BROWSER: browser = "chromium", SHOTS: shots } = process.env;
const root = new URL(base || pathToFileURL(path.resolve(__dirname, "../index.html")));
const errors = [],
  worker = [];
const url = (params) => new URL("road/index.html?" + new URLSearchParams(params), root).href;
const shot = async (p, name) => {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, "watch-" + browser + "-" + name + ".jpg"), quality: 90 });
};
async function run(b) {
  const p = await b.newPage({ viewport: { width: 1380, height: 900 }, hasTouch: true, reducedMotion: "reduce" });
  p.setDefaultTimeout(160000);
  p.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e.stack);
  });
  // Rendering the knight's strides is independent of replaying a dawn.
  p.on("worker", (w) => {
    if (!new URL(w.url()).pathname.endsWith("/ashglass/strides.mjs")) worker.push(w.url());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("Using local comparison")) {
      errors.push(m.text());
      console.error(m.text());
    }
  });
  await p.addInitScript(() => {
    let witness;
    Object.defineProperty(window, "RoadWitness", {
      configurable: true,
      get: () => witness,
      set: (v) => {
        witness = {
          ...v,
          create(...args) {
            return (window.witness = v.create(...args));
          },
        };
      },
    });
  });
  const ref = { seed: 100, mode: "vigil", night: 2, tick: 405, net: "pursuit" };
  await p.goto(url({ ...ref, way: "2", plans: "built" }), { waitUntil: "domcontentloaded" });
  await p.waitForSelector("#floors[open] #sheets");
  await p.evaluate(() => document.fonts.ready);
  const text = (id) => p.textContent("#" + id);
  const mark = () =>
    p.evaluate(() => [
      witness.game.tick,
      witness.view.plan.proposal,
      JSON.stringify(witness.game.player.hp),
      witness.dawn,
      document.querySelector("#passes").textContent,
    ]);
  const original = await mark();
  assert.equal(original[0], 405);
  assert.equal(await p.locator("#eight button").count(), 8);
  assert.equal(await p.locator("#eight .rough").count(), 5);
  assert.equal(await p.locator("#eight .shortlist").count(), 2);
  assert.equal(await p.getAttribute("#eight .built", "aria-pressed"), "true");
  const choose = async (sel) => {
    const b = p.locator("#eight " + sel).first();
    await b.click();
    assert.equal(await b.getAttribute("aria-pressed"), "true");
    assert.equal(new URL(p.url()).searchParams.get("plans"), String(Number(await b.getAttribute("data-id")) + 1));
  };
  await shot(p, "all-plans");
  await choose(".rough");
  assert(await p.isHidden("#play-plan-trial"));
  await choose(".shortlist");
  await p.click("#play-plan-trial");
  await p.waitForFunction(() => document.querySelector("#plan-outcome").textContent.includes("Tap a row"));
  assert.equal(await p.locator("#plan-results button:enabled").count(), 4);
  await p.click("#plan-results button:nth-child(4)");
  assert.equal(await p.locator("#plan-results [aria-pressed=true]").count(), 1);
  assert.equal(await p.getAttribute("#plan-results button:nth-child(4)", "aria-pressed"), "true");
  assert((await text("plan-loadout")).includes("Drafted"));
  const before = await text("plan-outcome");
  assert.deepEqual(await mark(), original);
  console.log(browser, before);
  const viewport = async (width, height) => {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const clip = await p.evaluate(() => {
      const m = document.getElementById("floors");
      return [m.scrollWidth - m.clientWidth, document.body.scrollWidth - innerWidth];
    });
    assert.ok(
      clip.every((v) => v < 2),
      JSON.stringify({ width, height, clip }),
    );
    await shot(p, "floor-" + width);
  };
  for (const size of [
    [1380, 900],
    [960, 680],
    [768, 1024],
    [568, 320],
    [390, 844],
    [320, 568],
  ])
    await viewport(...size);
  await p.setViewportSize({ width: 390, height: 844 });
  await choose(".built");
  await p.tap("#play-plan-trial");
  await p.waitForSelector("#plan-results button");
  await p.tap("#floors .close");
  await p.waitForFunction(() => !new URL(location.href).searchParams.has("plans"));
  await p.keyboard.press("f");
  await p.waitForSelector("#floors[open] #sheets");
  await choose(".shortlist");
  assert.equal(await text("plan-outcome"), before);
  await p.click("#floors .close");
  await p.waitForSelector("#floors[open]", { state: "detached" });
  assert.deepEqual(await mark(), original);
  await p.keyboard.press(".");
  await p.waitForFunction(() => witness.game.tick === 406);
  if (root.protocol !== "file:") assert(worker.length);
  assert.deepEqual(errors, []);
  await p.close();
  console.log(browser, "compared eight drawings and played a finalist four ways");
}
(async () => {
  const b = await pw[browser].launch();
  try {
    await run(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
