/* Open the two late takeovers from their public URLs. Nothing from
   storage or a testing driver is needed to construct either fight. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const { storage } = require("./check-echo.js");
const { shot } = require("./check-road.js");
const name = process.env.BROWSER || "chromium";
const root = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
const errors = [];
async function test(b, slug, desktop, stamp, from, goal, hp) {
  const page = await b.newPage({
    viewport: desktop ? { width: 1366, height: 830 } : { width: 390, height: 844 },
    hasTouch: !desktop,
  });
  page.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 90000);
  page.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const press = (s) => (desktop ? page.click(s) : page.tap(s));
  await page.addInitScript(() => {
    localStorage.setItem("grimpack-road-v1-torment", "another tab's journey");
    localStorage.setItem("grimpack-road-v1-vigil", "another tab's journey");
    localStorage.setItem("grimpack-settings", JSON.stringify({ mapAnimation: false, packAnimation: false, muted: true, reduced: true }));
  });
  await page.goto(new URL("?escape=" + slug, root).href, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#app[data-practice=play] #echo-ready");
  const saved = await storage(page);
  await page.evaluate(() => document.fonts.ready);
  assert.match(await page.innerText("#echo-ready"), goal);
  assert.equal(
    await page.evaluate(() => document.querySelector("#echo-ready").hasAttribute("data-suggest")),
    false,
  );
  const read = await page.locator("#app").innerText();
  assert.ok(read.includes(hp), read);
  await shot(page, slug + "-intro");
  if (desktop) {
    await page.keyboard.press("Enter");
  } else {
    await press("#btn-pause");
    await press("#end-practice");
  }
  await page.waitForSelector("#rehearsal[open]");
  assert.equal(await page.inputValue("#echo-seek"), String(from));
  assert.match(await page.innerText("#echo-branch"), new RegExp(stamp));
  await shot(page, slug + "-choice");
  await press("#echo-escape");
  await page.waitForSelector("#rehearsal[data-escape]");
  assert.equal(await page.inputValue("#echo-seek"), String(from));
  await shot(page, slug + "-advice");
  await press("#echo-escape");
  await page.waitForSelector("#app[data-practice=watch] #echo-ready");
  assert.match(await page.innerText("#echo-ready"), /Watch escape/);
  await shot(page, slug + "-watch");
  if (desktop) {
    await press("#echo-ready");
    await page.waitForSelector("#rehearsal[open]");
    assert.match(await page.textContent("#echo-summary"), /DoubleCleared/);
  } else {
    // The Knell starts uncharged and the Double may spend it before
    // it is tappable. Use the dedicated takeover control.
    await press("#echo-ready");
    assert.match(await page.innerText("#btn-barrier"), /Take control/i);
    await press("#btn-barrier");
    await page.waitForSelector("#app[data-practice=play]");
    await press("#btn-pause");
    await press("#end-practice");
    await page.waitForSelector("#rehearsal[open]");
  }
  await press("#echo-close");
  await page.waitForSelector("#challenge-list[open] [data-escape=" + slug + "]");
  assert.equal(new URL(page.url()).searchParams.get("escape"), null);
  assert.equal(await storage(page), saved);
  await shot(page, slug + "-guide");
  await press("[data-escape=" + slug + "]");
  await page.waitForSelector("#app[data-practice=play] #echo-ready");
  await press("#btn-pause");
  await press("#end-practice");
  await press("#echo-close");
  await press("#close-menu");
  assert.ok(await page.isVisible("#btn-start"));
  assert.equal(await storage(page), saved);
  await page.close();
  console.log(name, slug, "initial move, demonstration, takeover and return validated");
}
(async () => {
  const b = await pw[name].launch();
  try {
    await test(b, "bridge", true, "0:26.4", 1584, /Survive the slam/i, "7 /");
    await test(b, "parish", false, "0:07.0", 420, /Stop the thief/i, "90 /");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
