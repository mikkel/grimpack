/* Check what a visitor actually sees on the road to a pack. Use the
   unseeded entry point, real frames and the game's ordinary save slots. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const { retrieve } = require("./road/reel.js");
const { shot } = require("./check-road.js");
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const browser = process.env.BROWSER || "chromium";
const errors = [];

async function visit(b, { saved, preview, reduce, desktop } = {}) {
  const p = await b.newPage({
    hasTouch: !desktop,
    reducedMotion: reduce ? "reduce" : "no-preference",
    viewport: desktop ? { width: 1366, height: 830 } : { width: 390, height: 844 },
  });
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 30000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
  if (saved) await p.addInitScript((prefs) => {
    if (!localStorage.getItem("grimpack-settings"))
      localStorage.setItem("grimpack-settings", JSON.stringify(prefs));
  }, saved);
  const url = preview ? new URL("?animations=1", base).href : base.href.replace(/\/$/, "");
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await p.waitForSelector("#title-screen:not([inert]) #btn-start");
  return p;
}

const prefs = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("grimpack-settings")));

async function watch(p) {
  await p.evaluate(() => {
    const $ = (q) => document.querySelector(q);
    const map = $("#pilgrimage"), pack = $("#pack-modal");
    const frames = window.journey = [];
    function sample() {
      if (map.open) {
        const knight = $("#stones .pilgrim").getBoundingClientRect();
        const light = $("#roads .gold-thread");
        frames.push({
          x: Math.round(knight.x), walking: map.classList.contains("walking"),
          bright: +getComputedStyle(map).opacity, route: light?.getAttribute("d"),
          offset: light?.getAttribute("stroke-dashoffset"),
          company: $(".procession")?.getAttribute("transform"),
          ring: +($(".arrival")?.style.opacity || 0),
        });
      }
      if (pack.open) {
        frames.push({ state: pack.dataset.state, backdrop: getComputedStyle(pack, "::backdrop").opacity });
        if (pack.dataset.state === "ready") return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
}

async function openPack(p, quick = false) {
  await p.waitForSelector("#pack-modal[open]");
  if (!quick) {
    assert.equal(await p.getAttribute("#pack-modal", "data-state"), "sealed");
    assert.equal(await p.locator(".seal-art").evaluate(el => getComputedStyle(el).animationName), "seal-arrive");
    await p.click("#pack-closed");
  }
  await p.waitForFunction(() => journey.at(-1)?.state === "ready");
  assert.equal(await p.locator(".gcard:enabled").count(), 3);
  const frames = await p.evaluate(() => journey);
  const stages = frames.filter(f => f.state);
  assert.deepEqual([...new Set(stages.map(f => f.state))],
    quick ? ["ready"] : ["sealed", "tearing", "dealing", "ready"]);
  assert.ok(stages.every(f => f.backdrop === "1"), "the arena flashed through the opening");
  return frames.filter(f => !f.state);
}

function travel(frames) {
  const moving = frames.filter(f => f.route && f.bright > .15);
  assert.ok(new Set(moving.map(f => f.offset)).size > 3, "the road should light up progressively");
  assert.ok(Math.max(...moving.map(f => f.x)) - Math.min(...moving.map(f => f.x)) > 35,
    "the knight should move across the screen");
  assert.ok(frames.some(f => f.walking && f.ring > .5), "the destination should glow");
  assert.ok(frames.some(f => f.walking && f.bright > 0 && f.bright < .95), "the map should fade out");
}

async function gate(b, fast) {
  const p = await visit(b, { saved: fast ? { fast } : undefined });
  assert.equal(await p.isVisible("#enable-openings"), fast);
  await watch(p);
  await p.tap("#btn-start");
  if (fast) await p.waitForFunction(() => journey.some(f => f.ring > .5));
  // A tap as soon as the map appears should still allow the knight to arrive.
  await p.tap("#road-travel");
  travel(await openPack(p, fast));
  await p.close();
}

async function system(b) {
  const p = await visit(b, { reduce: true });
  assert.ok(await p.isVisible("#enable-openings"));
  await p.tap("#title-screen .sound-toggle");
  assert.equal((await prefs(p)).reduced, undefined);
  await watch(p);
  await p.tap("#btn-start");
  await p.tap("#road-travel");
  const still = await openPack(p, true);
  assert.ok(still.length && still.every(f => !f.walking && !f.route && !f.ring));
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector("#title-screen:not([inert])");
  assert.ok(await p.isHidden("#enable-openings"));
  assert.ok(await p.isHidden("body.reduced"));
  await p.close();
}

async function restore(b, preview) {
  const saved = { reduced: true, fast: true, subdued: true };
  const p = await visit(b, { saved, preview, desktop: preview });
  if (!preview) {
    await shot(p, "openings-choice");
    await p.tap("#enable-openings");
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#title-screen:not([inert])");
  }
  assert.equal(await p.isVisible("#enable-openings"), preview);
  if (preview) assert.match(await p.innerText("#enable-openings"), /Keep animations on/i);
  assert.ok(await p.isVisible("body.reduced"));
  const settings = await prefs(p);
  assert.equal(settings.reduced, true);
  assert.equal(settings.fast, preview);
  assert.equal(settings.openings, !preview);
  await watch(p);
  await p.click("#btn-start");
  await p.waitForFunction(() => journey.some(f => f.ring > .5));
  await p.click("#road-travel");
  travel(await openPack(p));
  if (preview) {
    await p.goto(base.href);
    await p.click("#title-settings");
    assert.ok(await p.isChecked("#setting-fast"));
    assert.ok(await p.isChecked("#setting-reduced"));
    assert.ok(!await p.isChecked("#setting-openings"));
    await p.goto(new URL("?animations=1", base).href);
    await p.click("#enable-openings");
    assert.ok(!new URL(p.url()).searchParams.has("animations"));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.click("#title-settings");
    assert.ok(await p.isChecked("#setting-reduced"));
    assert.ok(await p.isChecked("#setting-openings"));
    assert.ok(!await p.isChecked("#setting-fast"));
    await p.uncheck("#setting-openings");
    await p.check("#setting-fast");
    await p.check("#setting-openings");
    assert.ok(!await p.isChecked("#setting-fast"));
    await p.click("#close-menu");
    assert.ok(await p.isHidden("#enable-openings"));
  }
  await p.close();
}

async function fork(b) {
  const p = await visit(b, { desktop: true });
  await p.evaluate(dawn => {
    localStorage.setItem("grimpack-road-v1-vigil", dawn);
    dispatchEvent(new Event("storage"));
  }, retrieve(398, 2, "vigil")[1].dawn);
  await p.click("#resume-road");
  const path = () => p.getAttribute("#roads .toward path", "d");
  const previous = await path();
  await watch(p);
  await p.click("#fork button:nth-child(2)");
  const choice = await path();
  assert.notEqual(choice, previous);
  await p.waitForFunction(d => journey.some(f => f.route === d && f.ring > .5), choice);
  await p.keyboard.press("f");
  await p.keyboard.press("1");
  await p.keyboard.press("f");
  const moving = (await openPack(p)).filter(f => f.walking);
  travel(moving);
  assert.ok(moving.every(f => f.route === choice), "a second key changed the destination");
  assert.ok(new Set(moving.map(f => f.company)).size > 3, "the other company should move");
  await p.close();
}

(async () => {
  const b = await pw[browser].launch();
  try {
    await gate(b, false);
    await gate(b, true);
    console.log(browser, "Cinder Gate, early tap and Quick packs OK");
    await system(b);
    await restore(b, false);
    await restore(b, true);
    console.log(browser, "device preference, saved options, title control and one-visit link OK");
    await fork(b);
    assert.deepEqual(errors, []);
    console.log(browser, "fork preview, knight, company, fade and pack OK");
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
