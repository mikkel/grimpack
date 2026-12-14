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

async function openPack(p, quick = false, auto = false) {
  await p.waitForSelector("#pack-modal[open]");
  if (!quick && !auto) {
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

async function gate(b, {saved, reduce, desktop} = {}) {
  const p = await visit(b, {saved, reduce, desktop});
  assert.equal(await p.locator("#enable-openings").count(), 0);
  const options = await prefs(p);
  assert.ok(options.packAnimation && options.mapAnimation);
  assert.ok(!options.autoOpen);
  assert.equal(options.reduced, saved?.reduced);
  if (saved) {
    assert.ok(!("fast" in options) && !("openings" in options));
    assert.equal(options.music, saved.music);
    assert.equal(options.subdued, saved.subdued);
  }
  assert.equal(await p.isVisible("body.reduced"), !!(saved?.reduced ?? reduce));
  await watch(p);
  if (desktop) {
    await p.click("#btn-start");
    await p.waitForFunction(() => journey.some(f => f.ring > .5));
    await p.click("#road-travel");
  } else {
    // A tap as soon as the map appears should still allow the knight to arrive.
    await p.tap("#btn-start");
    await p.tap("#road-travel");
  }
  travel(await openPack(p));
  await p.close();
}

// Check the actual pixels. WebKit can report hue-rotate on an SVG image
// while it still paints the original orange flame inside a violet halo.
async function voidFlame(p) {
  const seal = await p.locator("#pack-svg").screenshot();
  const counts = await p.evaluate(async source => {
    const img = new Image();
    img.src = source;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const pixels = g.getImageData(c.width * .65, c.height * .12, c.width * .27, c.height * .24).data;
    let orange = 0, violet = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > 180 && r > b + 80 && g < 165) orange++;
      if (b > 180 && b > g + 45 && b > r + 20) violet++;
    }
    return { orange, violet };
  }, "data:image/png;base64," + seal.toString("base64"));
  assert.ok(counts.violet > 50 && counts.orange < 20, JSON.stringify(counts));
}

async function switches(b, map, pack) {
  // The old shared link must also respect choices made on this device.
  const p = await visit(b, {preview: true, reduce: true});
  await p.tap("#title-settings");
  await shot(p, "animation-settings");
  assert.ok(await p.isChecked("#setting-mapAnimation"));
  assert.ok(await p.isChecked("#setting-packAnimation"));
  await p.setChecked("#setting-mapAnimation", map);
  await p.setChecked("#setting-packAnimation", pack);
  if (map && pack) await p.tap('input[name="flame"][value="void"]');
  assert.equal(await p.isEnabled("#setting-autoOpen"), pack);
  assert.equal(await p.isEnabled("#effect-preview"), map || pack);
  await p.tap("#resume");
  await p.reload({waitUntil: "domcontentloaded"});
  await p.waitForSelector("#title-screen:not([inert])");
  const options = await prefs(p);
  assert.equal(options.mapAnimation, map);
  assert.equal(options.packAnimation, pack);
  assert.equal(options.reduced, undefined);
  await watch(p);
  await p.tap("#btn-start");
  await p.waitForFunction(() => journey.length > 1);
  assert.equal(await p.locator("#pilgrimage").evaluate(el => getComputedStyle(el).animationName), map ? "unveil" : "none");
  await p.tap("#road-travel");
  if (map && pack) await voidFlame(p);
  const frames = await openPack(p, !pack);
  if (map) travel(frames);
  else assert.ok(frames.length && frames.every(f => !f.walking && !f.route && !f.ring));
  await p.close();
}

async function personalize(b) {
  const p = await visit(b, {reduce:true});
  const night = retrieve(398, 2, "vigil")[1];
  await p.evaluate(dawn => {
    localStorage.setItem("grimpack-road-v1-vigil", dawn);
    dispatchEvent(new Event("storage"));
  }, night.dawn);
  await p.tap("#title-settings");
  await p.tap("#setting-autoOpen");
  await p.tap('input[name="pace"][value="1.6"]');
  await p.tap('input[name="flame"][value="frost"]');
  await p.tap("#effect-preview");
  assert.equal(await p.locator(".sample-line").evaluate(el => getComputedStyle(el).animationName), "thread-road");
  await p.focus("#tab-animations");
  await p.keyboard.press("ArrowRight");
  assert.ok(await p.isVisible("#setting-reduced"));
  assert.ok(await p.isChecked("#setting-reduced"));
  await p.keyboard.press("ArrowRight");
  await p.tap('input[name="instrument"][value="bell"]');
  await p.tap("#listen-chord");
  await p.tap("#setting-packSounds");
  assert.ok(await p.isDisabled("#listen-chord"));
  await p.tap("#resume");
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil")), night.dawn);
  await p.reload({waitUntil:"domcontentloaded"});
  const options = await prefs(p);
  assert.ok(options.autoOpen && !options.packSounds);
  assert.deepEqual([options.pace, options.flame, options.instrument], [1.6, "frost", "bell"]);
  await p.tap("#resume-road");
  await p.locator("#fork button").nth(night.fork).tap();
  assert.equal(await p.locator("#roads .toward path").last().evaluate(el => getComputedStyle(el).stroke),
    "rgb(193, 246, 255)");
  await watch(p);
  await p.tap("#road-travel");
  // Leave the wrapper entirely alone. The saved choice must do the work.
  const moving = (await openPack(p, false, true)).filter(f => f.walking);
  travel(moving);
  assert.deepEqual(await p.locator(".cname").allTextContents(), ["Hellfire Rounds", "Bone Spire", "Piercing Sigil"]);
  assert.match(await p.locator(".crar").nth(1).textContent(), /Legendary/i);
  await p.tap(".gcard:nth-child(2)");
  await p.waitForSelector("#pack-modal", {state:"hidden"});
  await p.tap("#btn-pause");
  await p.tap("#reset-animations");
  const reset = await prefs(p);
  assert.ok(reset.mapAnimation && reset.packAnimation && !reset.autoOpen);
  assert.deepEqual([reset.flame, reset.pace, reset.packSounds, reset.instrument], ["ember", 1, false, "bell"]);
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
    await gate(b);
    await gate(b, {reduce: true});
    await gate(b, {desktop: true, saved: {fast: true, reduced: true, openings: false, subdued: true, music: .3}});
    console.log(browser, "both animations on by default for new, reduced-motion and returning players");
    await switches(b, true, true);
    await switches(b, true, false);
    await switches(b, false, true);
    await switches(b, false, false);
    console.log(browser, "independent map and pack choices survive reload");
    await personalize(b);
    console.log(browser, "preview, color, speed, sound, automatic Legendary deal and reset OK");
    await fork(b);
    assert.deepEqual(errors, []);
    console.log(browser, "fork preview, knight, company, fade and pack OK");
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
