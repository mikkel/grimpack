/* Play the two handoffs at normal speed. Only the intervening fight
   uses the Bell Road test pilot and accelerated simulation. */
"use strict";
const assert = require("node:assert/strict");
const pw = require("playwright");
const { page, errors, shot } = require("./check-road.js");
const browser = process.env.BROWSER || "chromium";

async function crossing(b, width, height, exit) {
  const reduced = exit === "reduced";
  const p = await page(b, width < 900);
  try {
    await p.setViewportSize({ width, height });
    if (!reduced) {
      await p.click("#title-settings");
      await p.uncheck("#setting-reduced");
      await p.click("#close-menu");
    }
    await p.evaluate(() => {
      const create = GrimEngine.create;
      GrimEngine.create = (opts) => create({
        ...opts,
        emit(type, data) {
          if (type === "cue" && data.name === "dawn")
            window.loose = live.shards.reduce((n, a) => n + a.value, 0);
          opts.emit(type, data);
        },
      });
    });
    await p.click("#btn-start");
    await p.click("#road-travel");
    await p.click(".gcard:enabled");
    await p.click("#find-post");
    await p.click("#post-use");
    await p.locator("#btn-begin").scrollIntoViewIfNeeded();
    await p.evaluate((dash) => {
      const rect = () => {
        const { x, y, width } = document.getElementById("game").getBoundingClientRect();
        return [x, y, width];
      };
      window.floor = live.map;
      window.views = [rect()];
      document.getElementById("btn-begin").click();
      if (dash) dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
      function sample() {
        views.push(rect());
        if (!live.tick) requestAnimationFrame(sample);
      }
      sample();
    }, exit === "tap");
    await p.waitForFunction(() => live.tick > 1 && !document.getElementById("stage").getAnimations().length);
    const { same, views, dashes } = await p.evaluate(() => ({
      same: live.map === window.floor, views: window.views, dashes: live.stats.dashes,
    }));
    assert(same);
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1);
    const start = views[0], end = views.at(-1);
    const box = await p.locator("#game").boundingBox();
    assert(near(end, [box.x, box.y, box.width]), "combat started while the board was still moving");
    assert(near(views[1], reduced ? end : start), "the first frame jumped");
    if (!reduced && !near(start, end))
      assert(views.some((v) => !near(v, start) && !near(v, end)), "no intermediate view");
    if (exit === "tap") assert.equal(dashes, 1, "lost the opening dodge");

    if (exit === "wait") {
      await p.hover("#game");
      await p.mouse.down();
    }
    await p.evaluate((stand) => {
      // Holding the ring costs health on this seed. Check a dawn without the bonus, too.
      if (stand) pilot.steer = () => ({});
      window.tally = [];
      window.skipBattle = true;
      requestAnimationFrame(function sample() {
        if (!document.getElementById("night-clear").hidden)
          tally.push(+document.getElementById("hud-ashes").textContent);
        if (!document.getElementById("pilgrimage").open) requestAnimationFrame(sample);
      });
    }, exit === "prompt");
    await p.waitForFunction(() => live.phase === "road");
    const { result, total, loose, saved, tick } = await p.evaluate(() => ({
      result: live.result, total: live.ashes, loose: window.loose, tick: live.tick,
      saved: JSON.parse(localStorage.getItem("grimpack-road-v1-vigil")).figures.ashes,
    }));
    assert.equal(result.swept, Math.ceil(loose / 2));
    assert.equal(saved, total, "save must include the payout before any skip or reload");
    if (exit === "prompt") assert.equal(result.perfect, false);
    const recovered = "+" + result.swept + " ash recovered";
    if (!reduced) {
      assert(await p.isVisible("#night-clear"));
      assert((await p.innerText("#clear-ash")).includes(recovered));
      if (exit === "wait") {
        await p.mouse.up(); // Releasing a held aim must not skip the tally.
        await p.waitForFunction(() => +document.getElementById("hud-ashes").textContent === live.ashes);
        await shot(p, "dawn-" + width);
      } else if (exit === "reload") {
        await p.reload();
        await p.click("#resume-road");
      } else {
        if (exit === "skip") await p.keyboard.press("Space");
        else await p.tap(exit === "tap" ? "#game" : "#context");
        assert(await p.isHidden("#night-clear"), "skip did not immediately end the tally");
      }
    }
    await p.waitForSelector("#pilgrimage[open] #road-recovery:visible");
    assert.equal(await p.textContent("#road-vitals > span:last-child"), total + " ash");
    const receipt = await p.innerText("#road-recovery");
    assert(receipt.includes(recovered));
    assert.equal(receipt.includes("+5 flawless"), result.perfect);
    if (exit !== "reload") {
      const tally = await p.evaluate(() => window.tally);
      assert.equal(await p.evaluate(() => live.tick), tick);
      if (reduced) assert.deepEqual(tally, []);
      if (exit === "wait") {
        assert.equal(tally[0], total - result.swept - (result.perfect ? 5 : 0));
        assert(tally.every((v, i) => !i || tally[i - 1] <= v));
        assert(new Set(tally).size > 2, "expected a visible count up");
        assert.equal(tally.at(-1), total);
      }
    }
    await shot(p, "road-" + width);
    console.log(browser, width + "x" + height, exit, loose, "loose,", receipt, "=", total, "ash");
  } finally {
    await p.close();
  }
}

(async () => {
  const b = await pw[browser].launch();
  try {
    await crossing(b, 1366, 830, "wait");
    await crossing(b, 844, 390, "tap");
    await crossing(b, 360, 640, "prompt");
    await crossing(b, 390, 844, "skip");
    await crossing(b, 320, 568, "reduced");
    await crossing(b, 1280, 720, "reload");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
