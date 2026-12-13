/* Purchase the same sealed first paid pack with and without reading
   the chances. Use a fork and a real first night to earn the ash. */
"use strict";
const { page, card, drive, point, shot, errors } = require("./check-road.js");
const Engine = require("../engine.js");
const Odds = require("../road/odds.js");
const assert = require("node:assert/strict");
const pw = require("playwright");
const browser = process.env.BROWSER || "chromium";

async function main() {
  const b = await pw[browser].launch();
  try {
    const p = await page(b, true);
    await p.tap("#btn-start");
    await p.tap("#road-travel");
    await card(p);
    await drive(p, 1);
    await p.tap("#summon");
    await p.tap("#road-travel");
    await card(p);
    while (await p.evaluate(() => live.hand.length)) {
      const hint = await p.evaluate(() => RoadCouncil.advise(live, live.hand[0])[0]);
      await point(p, hint, true);
      await p.waitForFunction(() => !live.hand.length);
    }
    const state = () => p.evaluate(() => live.checkpoint());
    const opening = await state();
    const control = Engine.create({ checkpoint: opening });
    const odds = Odds.preview(control);
    const cost = control.packCost;
    await p.tap("#forge-open");
    await p.tap("#forge-odds summary");
    await p.waitForSelector("#forge-odds[open]");
    assert.equal(await state(), opening);
    assert.deepEqual(
      await p.locator("#forge-odds dl:first-of-type dd").allTextContents(),
      [odds.fresh, odds.level, odds.rare].map(Odds.pct),
    );
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [604, 320],
      [1280, 880],
    ]) {
      await p.setViewportSize({ width, height });
      const off = await p.evaluate(() => {
        const menu = document.getElementById("menu");
        return Math.max(menu.scrollWidth - menu.clientWidth, document.documentElement.scrollWidth - innerWidth);
      });
      assert.ok(off <= 1, "overflow at " + width);
      await shot(p, "odds-" + width);
    }
    await p.keyboard.press("Escape");
    await p.waitForSelector("#menu", { state: "hidden" });
    await p.keyboard.press("u");
    assert.ok(await p.isHidden("#forge-odds dl:first-of-type"));
    await p.click("#forge-pack");
    await p.waitForSelector(".gcard:enabled");
    const original = control.ashes;
    const result = control.openPack();
    assert.ok(result);
    assert.deepEqual(await p.evaluate(() => live.pack), result);
    assert.equal(await p.evaluate(() => live.ashes), original - cost);
    assert.deepEqual(errors, []);
    console.log(browser, Odds.pct(odds.rare), "Rare+, same pack, same price");
    await p.close();
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
