/* An actual failed defense, replayed with one different post. The knight
   must be playable at the point of defeat. A second link has no rescue. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { storage, shot, errors } = require("./check-echo.js");
const browser = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const examples = {
  saved: "?seed=7825021&mode=torment&posts=000000003&take=9&tick=1048",
  miss: "?seed=7825017&mode=torment&posts=01&take=2&tick=900",
};

async function check(b, success) {
  const p = await b.newPage(
    success
      ? { viewport: { width: 1250, height: 792 } }
      : { viewport: { width: 390, height: 844 }, hasTouch: true },
  );
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 120000);
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("pageerror", (e) => errors.push(e.stack));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await p.goto(new URL(success ? examples.saved : examples.miss, base).href);
  await p.waitForSelector("#echo-ready");
  const before = await storage(p);
  async function pause() {
    await p.click("#btn-pause");
    await p.click("#end-practice");
    await p.waitForSelector("#rehearsal[open]");
  }
  await pause();
  const initial = await p.textContent("#echo-summary");
  const button = p.locator("#echo-rescue");
  await button.waitFor();
  assert.equal(await button.textContent(), success ? "Find a rescue" : "Save another fire");
  if (success) {
    await button.focus();
    await p.keyboard.press("Enter");
  } else await button.tap();
  await p.waitForFunction(() => !document.getElementById("echo-rescue").disabled);
  if (success) {
    await p.waitForSelector("#echo-undo");
    assert.equal(await button.isVisible(), false);
    assert.equal(await p.textContent("#echo-branch"), "Take over here");
    const tick = await p.inputValue("#echo-seek");
    assert.equal(tick, await p.getAttribute("#echo-seek", "max"));
    assert.match(await p.textContent("#echo-copy"), /alive at the moment/);
    const match = await p.textContent("#echo-summary");
    const saved = await p.textContent("#echo-health");
    assert.match(saved, / → 7 HP$/);
    assert.equal(tick, "1408");
    await shot(p, "post-found");
    await p.click("#echo-branch");
    await p.waitForSelector("#echo-ready");
    await pause();
    assert.equal(await p.textContent("#echo-summary"), match);
    await p.click("#echo-undo");
    assert.equal(await p.textContent("#echo-summary"), initial);
    await button.click();
    assert.equal(await p.inputValue("#echo-seek"), tick);
    assert.equal(await p.textContent("#echo-health"), saved);
    await p.setViewportSize({ width: 375, height: 812 });
    await shot(p, "post-found-phone");
    console.log("new post", saved, tick);
  } else {
    const status = await p.textContent("#echo-state");
    assert.match(status, /No cleaner clear/);
    assert.equal(await p.textContent("#echo-summary"), initial);
    assert.equal(await p.isVisible("#echo-undo"), false);
    await shot(p, "post-missed");
    console.log(status);
  }
  assert.ok(
    await p.evaluate(() => {
      const box = document.getElementById("rehearsal");
      return box.scrollWidth <= box.clientWidth + 1;
    }),
  );
  await p.click("#echo-close");
  await p.waitForSelector("#title-screen:not([hidden])");
  assert.equal(await storage(p), before);
  await p.close();
}
async function main() {
  const b = await pw[browser].launch({ args: browser === "chromium" ? ["--no-sandbox"] : [] });
  try {
    for (const story of [false, true]) await check(b, story);
    assert.deepEqual(errors, []);
    console.log(browser, "a rescue and an unsuccessful search both left the road intact");
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
