/* Revisit a previous night from the Grimoire while still on the road.
   Accelerate time only around a complete log of the pilot's movements. */
"use strict";
const { page, card, drive, shot, errors } = require("./check-road.js");
const { storage } = require("./check-echo.js");
const assert = require("node:assert/strict");
const pw = require("playwright");
const browser = process.env.BROWSER || "chromium";
async function prepare(b) {
  const p = await page(b, false);
  await p.click("#btn-start");
  await p.waitForSelector("#pilgrimage[open]");
  await p.evaluate(() => {
    window.campaign = live;
    window.driver = pilot;
    const remember = RoadEcho.remember;
    RoadEcho.remember = (seal, s, ...args) => {
      const memory = remember(seal, s, ...args);
      if (s !== campaign) return memory;
      const step = memory.step;
      let order;
      memory.step = () => {
        window.skipBattle = false;
        for (let i = 0; i < 90 && s.phase === "wave"; i++) {
          if (s.tick % driver.interval === 0) order = driver.steer(s);
          step(order);
          order.dash = order.knell = false;
        }
      };
      return memory;
    };
  });
  return p;
}
async function review(p, index, map) {
  const saved = await storage(p);
  const state = () => p.evaluate(() => campaign.checkpoint());
  const prior = await state();
  const floor = map ? await p.getAttribute("#stones .chosen", "data-point") : null;
  await p.keyboard.press("g");
  await p.waitForSelector("#menu[open] #report-echo");
  await p.selectOption("#report-night", "" + index);
  assert.match(await p.textContent("#report-echo"), new RegExp("night " + (index + 1)));
  await shot(p, "book-" + Number(map) + "-" + index);
  await p.click("#report-echo");
  await p.waitForSelector("#rehearsal[open]");
  assert.match(await p.textContent("#echo-kicker"), new RegExp("Night " + (index + 1) + " "));
  assert.equal(await p.getAttribute("#echo-close", "aria-label"), "Back to Grimoire");
  await p.evaluate(() => {
    const slider = document.getElementById("echo-seek");
    slider.value = String(Math.floor(+slider.max * 0.7));
    slider.dispatchEvent(new Event("input"));
  });
  await p.click("#echo-branch");
  await p.waitForSelector("#echo-ready");
  assert.ok(!(await p.isVisible("#pilgrimage")));
  assert.ok(!(await p.isVisible("#menu")));
  await p.click("#btn-pause");
  assert.equal(await p.textContent("#end-practice"), "Back to practice");
  await p.click("#end-practice");
  await p.waitForSelector("#rehearsal[open]");
  await p.click("#echo-close");
  await p.waitForSelector("#menu[open] #report-echo");
  assert.equal(await p.inputValue("#report-night"), "" + index);
  await p.click("#resume");
  assert.equal(await state(), prior);
  assert.equal(await storage(p), saved);
  if (map) {
    assert.ok(await p.isVisible("#pilgrimage"));
    assert.equal(await p.getAttribute("#stones .chosen", "data-point"), floor);
  } else assert.ok(await p.isVisible("#btn-begin"));
  await p.evaluate(() => {
    window.live = campaign;
    window.pilot = driver;
  });
}
async function main() {
  const b = await pw[browser].launch();
  try {
    const p = await prepare(b);
    for (let n = 1; n <= 2; n++) {
      await p.click("#road-travel");
      await card(p);
      if (n === 2) await review(p, 0, false);
      await drive(p, n);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator("#fork button").nth(1).click();
    await review(p, 0, true);
    await review(p, 1, true);
    await p.reload();
    await p.click("#resume-road");
    await p.waitForSelector("#pilgrimage[open]");
    await p.click("#road-book");
    await p.waitForSelector("#menu[open] #report-night");
    assert.ok(await p.isHidden("#report-echo"));
    assert.deepEqual(errors, []);
    console.log(browser, "practice returned to the selected fork and build. No tape after reload");
    await p.close();
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
