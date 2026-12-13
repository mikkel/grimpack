"use strict";
const { shot, storage, errors } = require("./check-echo.js");
const pw = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const browser = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
async function check(b, touch) {
  const p = await b.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 860 },
    hasTouch: touch,
  });
  const id = touch ? "phone" : "desk";
  const debug = (msg) => {
    errors.push(msg);
    console.error(msg);
  };
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 90000);
  p.on("pageerror", (e) => debug(e.stack));
  p.on("console", (m) => {
    if (m.type() === "error") debug(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) debug(r.url());
  });
  const click = (sel) => (touch ? p.tap(sel) : p.click(sel));
  await p.goto(new URL("?seed=99", base).href, { waitUntil: "domcontentloaded" });
  await p.evaluate(() => {
    const g = GrimEngine.create({ seed: 75, campaign: true });
    RoadPlayer.create("reader").build(g, (cmd, ...a) => {
      if (cmd !== "begin" && !g[cmd](...a)) throw Error(cmd);
    });
    localStorage.setItem("grimpack-road-v1-vigil", g.checkpoint());
  });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector("#resume-road");
  const save = await storage(p);
  await click("#btn-guide");
  await p.evaluate(() => document.fonts.ready);
  await shot(p, "guide-" + id);
  assert.equal(await p.locator("#short-lessons button").count(), 5);
  assert.ok((await p.locator(".tips details").count()) >= 18);
  await click('[data-lesson="0"]');
  await p.waitForSelector(".lesson-pin");
  await shot(p, "posts-" + id);
  if (touch) {
    await p.setViewportSize({ width: 740, height: 360 });
    await shot(p, "posts-turn");
    await p.setViewportSize({ width: 390, height: 844 });
  }
  const overflow = () =>
    p.evaluate(() => {
      const m = document.getElementById("menu");
      return m.scrollWidth - m.clientWidth;
    });
  assert.ok((await overflow()) <= 1);
  for (const i of [0, 1]) {
    console.log(id, "watch", i);
    await click((i ? ".lesson-picks button" : ".lesson-pin") + '[data-spot="' + i + '"]');
    if (i === 1) await click("#lesson-skip");
    await p.waitForSelector("#lesson-play:not([hidden])");
    await shot(p, "post-" + i + "-" + id);
    const line = await p.textContent('.lesson-picks [data-spot="' + i + '"] small');
    assert.match(line, i ? /Fell · 4/ : /Survived · 3/);
    assert.ok((await overflow()) <= 1);
  }
  await click("#lesson-play");
  await p.waitForSelector("#app[data-practice] #echo-ready");
  await click("#btn-pause");
  await click("#end-practice");
  await p.waitForSelector("#lesson-play");
  assert.equal(await storage(p), save);
  for (let i = 1; i <= 4; i++) {
    console.log(id, "lesson", i);
    await click("#lesson-next");
    await p.waitForSelector("#echo-ready.lesson-go");
    await shot(p, "lesson-" + i + "-" + id);
    const start = await p.textContent("#echo-ready");
    if (!touch && i === 1) {
      await click("#echo-ready");
      await p.waitForSelector('.lesson-result[data-won="false"]');
      await click("#lesson-again");
      await p.waitForSelector("#echo-ready.lesson-go");
      assert.equal(await p.textContent("#echo-ready"), start);
    }
    if (i === 1 || i === 3) {
      const key = i === 1 ? "ArrowRight" : "ArrowUp";
      if (touch) {
        const stick = await p.locator("#stick").boundingBox();
        await p.mouse.move(
          stick.x + stick.width * (i === 1 ? 0.83 : 0.5),
          stick.y + stick.height * (i === 1 ? 0.5 : 0.18),
        );
        await p.mouse.down();
      } else await p.keyboard.down(key);
      await p.waitForSelector(".lesson-result");
      if (touch) await p.mouse.up();
      else await p.keyboard.up(key);
    } else if (touch) await click(i === 2 ? "#touch-knell" : "#touch-dash");
    else await p.keyboard.press(i === 2 ? "e" : "Space");
    await p.waitForSelector(".lesson-result");
    assert.equal(await p.getAttribute(".lesson-result", "data-won"), "true", id + " " + i);
    await shot(p, "won-" + i + "-" + id);
    assert.equal(await storage(p), save);
  }
  await click("#lesson-next");
  await click("#resume-road");
  await p.waitForSelector("#app[data-phase=build]");
  await click("#btn-pause");
  await click('button[data-page="guide"]');
  assert.equal(await p.locator("#short-lessons").count(), 0);
  assert.ok((await p.locator(".tips details").count()) > 15);
  assert.deepEqual(errors, []);
  await p.close();
}
async function main() {
  const b = await pw[browser].launch();
  try {
    for (const touch of [false, true]) await check(b, touch);
  } finally {
    await b.close();
  }
  console.log(browser, "live posts, guided moves and saved journey passed");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
