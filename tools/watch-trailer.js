/* Test the hosted media, chapter links and the actual seed passed to the game.
   Start an HTTP server in the project root. Set GAME_URL to test Pages. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scenes } = require("./record-trailer.js");
const { version } = require("../package.json");
const url = new URL("trailer/", process.env.GAME_URL || "http://127.0.0.1:8000/");
if (process.env.LITE) url.searchParams.set("lite", "1");
const sizes = [
  [390, 844],
  [1440, 900],
  [844, 390],
  [320, 512],
  [320, 568],
  [568, 320],
  [1366, 768],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [820, 600],
  [900, 560],
  [912, 553],
  [360, 640],
  [667, 375],
  [1920, 1080],
];

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 45000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
  const player = page.locator("video");
  await player.evaluate((v) => {
    v.textTracks[0].mode = "hidden";
  });
  await page.waitForFunction(() => document.querySelector("video").readyState >= 1);
  await page.waitForFunction(() => document.querySelector("video").textTracks[0].cues?.length > 0);
  const meta = await player.evaluate((v) => [
    v.videoWidth,
    v.videoHeight,
    v.duration,
    v.hasAttribute("playsinline"),
    v.controls,
    v.currentSrc,
  ]);
  const small = await player.evaluate((v) => {
    const primary = v.querySelector("source[src*='mp4']");
    const fallback = v.querySelector("source[src*='webm']");
    return Boolean(
      v.canPlayType(fallback.type) && (!v.canPlayType(primary.type) || location.search.includes("lite=1")),
    );
  });
  const file = new URL((small ? "small.webm?v=" : "../trailer.mp4?v=") + version, url).href;
  // Opus may include a few milliseconds of decoder pre-roll.
  assert.ok(Math.abs(meta[2] - 55) < 0.05);
  assert.deepEqual(meta, [small ? 960 : 1440, small ? 720 : 1080, meta[2], true, true, file]);
  assert.equal(await page.locator("a[download]").evaluate((a) => a.href), file);
  assert.equal(await page.locator(".play").evaluate((a) => a.href), new URL("../", url).href);
  console.log("Gameplay and captions loaded", meta.slice(0, 3));
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const issues = await page.evaluate(() => {
      const problems = [];
      if (
        document.documentElement.scrollWidth > innerWidth + 1 ||
        document.documentElement.scrollHeight > innerHeight + 1
      )
        problems.push([document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
      for (const el of document.querySelectorAll("video,button,footer a,.play")) {
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        if (
          !el.contains(hit) ||
          b.width < 30 ||
          b.height < 24 ||
          b.x < -0.5 ||
          b.y < -0.5 ||
          b.bottom > innerHeight + 1 ||
          b.right > innerWidth + 1
        )
          problems.push([el.textContent.trim(), b.x, b.y, b.width, b.height]);
      }
      return problems;
    });
    if (process.env.SHOTS) {
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.SHOTS, width + "x" + height + ".png") });
    }
    assert.deepEqual(issues, [], width + "×" + height + " " + JSON.stringify(issues));
  }
  console.log("Player and controls fit", sizes.length, "viewports");
  await page.setViewportSize({ width: 390, height: 844 });
  let time = 0;
  for (const [i, [seed, night, seek, duration]] of Object.values(scenes).entries()) {
    const chapter = page.locator("nav button").nth(i);
    await chapter.tap();
    await page.waitForFunction((t) => {
      const v = document.querySelector("video");
      return !v.seeking && !v.paused && v.currentTime > t + 0.2 && v.currentTime < t + 5;
    }, time);
    assert.equal(await chapter.getAttribute("aria-current"), "time");
    assert.equal(
      await page.locator(".seed").evaluate((a) => a.href),
      new URL("../?seed=" + seed + "&mode=torment", url).href,
    );
    const [replay, fight] = await page.evaluate(() => [
      document.querySelector(".replay").href,
      document.querySelector(".take").href,
    ]);
    const link = new URL(replay);
    assert.equal(link.pathname, new URL("../road/index.html", url).pathname);
    assert.equal(link.searchParams.get("mode"), "torment");
    assert.equal(link.searchParams.get("seed"), String(seed));
    assert.equal(link.searchParams.get("night"), String(night));
    const tick = +link.searchParams.get("tick");
    assert.ok(seek === 0 ? tick === 0 : tick >= seek * 60 && tick < (seek + duration) * 60);
    assert.equal(link.searchParams.get("compare"), seek === 0 ? "roads" : null);
    const take = new URL(fight);
    assert.equal(take.pathname, new URL("../", url).pathname);
    assert.deepEqual(Object.fromEntries(take.searchParams), {
      seed: String(seed),
      mode: "torment",
      ...(seek ? { take: String(night), tick: String(tick) } : { cross: String(night) }),
    });
    console.log("Playing from", time, "s on seed", seed);
    time += duration;
  }
  await player.evaluate((v) => {
    v.currentTime = v.duration - 1.5;
  });
  await page.waitForFunction(() => document.querySelector("video").ended);
  assert.ok(await player.evaluate((v) => v.getVideoPlaybackQuality().totalVideoFrames > 0));
  await page.locator(".seed").tap();
  await page.waitForSelector("#title-screen:not([inert]) #btn-start:enabled");
  assert.equal(await page.locator("#diff-torment").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#diff-detail").innerText(), "Road seed " + Object.values(scenes).at(-1)[0]);
  assert.equal(await page.locator("#pack-name").textContent(), "The Bell Road");
  await page.locator("#btn-start").tap();
  assert.equal(await page.locator("#app").getAttribute("data-horde"), "hunt");
  await page.waitForSelector("#pilgrimage[open]");
  assert.deepEqual(errors, []);
  console.log("End, replay link and game menu OK");
}
async function main() {
  const browser = await require("playwright")[process.env.BROWSER || "chromium"].launch();
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
