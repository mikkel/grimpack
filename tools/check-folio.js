/* Explore the book on two devices with different local discoveries.
   The only deliberate change from the book is a wayfinding mark. */
"use strict";
const { page, shot, errors } = require("./check-road.js");
const pw = require("playwright");
const assert = require("node:assert/strict");
const engine = process.env.BROWSER || "chromium";
const openBook = async (p) => {
  await p.waitForSelector("#menu[open] #living-book");
  await p.waitForFunction(() => document.querySelector("#folio-image img").naturalWidth > 0);
  await p.evaluate(() => document.fonts.ready);
};
async function sizes(p, label) {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [568, 320],
    [844, 390],
    [1366, 880],
  ]) {
    await p.setViewportSize({ width, height });
    const fit = await p.evaluate(() => {
      const menu = document.querySelector("#menu");
      return [
        menu.scrollWidth - menu.clientWidth,
        ...[...menu.querySelectorAll("#folio-tabs button")].map((b) =>
          Math.floor(b.getBoundingClientRect().width),
        ),
      ];
    });
    assert.ok(fit[0] <= 1 && fit.slice(1).every((x) => x >= 40), label + " " + width + " " + fit);
    await shot(p, "folio-" + label + "-" + width);
  }
}
async function task(browser) {
  const p = await page(browser, true);
  const state = () => p.evaluate(() => JSON.parse(live.checkpoint(live.history)));
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("grimpack-road-v1-vigil")));
  const key = "grimpack-road-places";
  // Simulate local discoveries from earlier successful fights.
  await p.evaluate(
    (key) =>
      localStorage.setItem(key, JSON.stringify({ "1.0": 3, 2.1: 1, 3.1: 2, 3.2: "1", "4.0": 4, 12.8: 1 })),
    key,
  );
  await p.tap("#btn-records");
  assert.match(await p.innerText("#read-living"), /3 of 21/);
  await p.tap("#read-living");
  await openBook(p);
  assert.equal(await p.locator("#folio-tabs .complete").count(), 1);
  assert.equal(await p.locator("#folio-turn").count(), 0);
  assert.equal(await p.locator("#living-book [data-pin]").count(), 0);
  await p.tap("#resume");
  await p.waitForSelector("#seed-form");
  await p.tap("#resume");
  await p.tap("#btn-start");
  await p.waitForSelector("#pilgrimage[open]");
  const initial = await state();
  assert.ok(!initial.mark);
  const before = await saved();
  await p.tap("#read-stone");
  await openBook(p);
  const flip = (n) => p.tap("#folio-tabs button:nth-child(" + n + ")");
  await flip(1);
  assert.match(await p.innerText("#folio-entry"), /handprints/);
  await sizes(p, "first");
  await flip(8);
  await sizes(p, "eight");
  await flip(3);
  assert.match(await p.innerText("#folio-entry"), /Via Drowned Parish/);
  assert.match(await p.innerText("#folio-entry"), /Via The Bell Kiln/);
  assert.match(await p.innerText("#folio-entry"), /rope/);
  await shot(p, "folio-route");
  assert.deepEqual(await state(), initial);
  assert.deepEqual(await saved(), before);
  await p.tap('[data-pin="3.0"]');
  await p.waitForSelector("#show-mark");
  assert.match(await p.innerText("#show-mark"), /Bone Quay/);
  assert.equal(await p.locator(".road-path.tracked").count(), 2);
  assert.deepEqual(await state(), { ...initial, mark: "3.0" });
  assert.deepEqual(await saved(), { ...before, mark: "3.0" });
  await p.reload();
  await p.waitForSelector("#title-screen:not([inert]) #resume-road");
  await p.tap("#resume-road");
  await p.waitForSelector("#pilgrimage[open] #show-mark");
  assert.match(await p.innerText("#show-mark"), /Bone Quay/);
  await p.keyboard.press("g");
  await p.tap("#read-living");
  await openBook(p);
  await flip(3);
  await p.tap('[data-pin="3.0"]');
  await p.waitForSelector("#show-mark", { state: "hidden" });
  assert.deepEqual(await saved(), before);
  await p.evaluate(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify(
          Object.fromEntries(
            BellRoad.graph(111)
              .flat()
              .map((s) => [s.id, 1]),
          ),
        ),
      ),
    key,
  );
  await p.tap("#read-stone");
  await openBook(p);
  assert.equal(await p.locator("#folio-tabs .complete").count(), 10);
  await flip(10);
  await p.tap("#folio-turn");
  assert.match(await p.innerText("#folio-entry"), /You wake/);
  await sizes(p, "turn");
  await flip(5);
  assert.match(await p.innerText("#folio-entry"), /thirty winters/);
  await p.keyboard.press("Escape");
  await p.waitForSelector("#menu", { state: "hidden" });
  assert.deepEqual(await saved(), before);
  console.log(engine, "readings, final page and map marks restored");
  await p.close();
}
(async () => {
  const b = await pw[engine].launch();
  try {
    await task(b);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
