/* Exercise the real deal at game speed. Compare the displayed cards and
   the chosen reward with an independent play of the same checkpoint. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const Engine = require("../engine.js");
const { retrieve } = require("./road/reel.js");
const { shot } = require("./check-road.js");
const base = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
const browser = process.env.BROWSER || "chromium";
const errors = [];

async function page(b, width, height, settings = {}, road = false) {
  const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 900 });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 30000);
  await p.addInitScript((settings) => {
    localStorage.setItem("grimpack-settings", JSON.stringify(settings));
    // Observe the real cues without changing playback or the frame clock.
    window.sounds = [];
    Object.defineProperty(window, "GrimAudio", { configurable: true, set(factory) {
      Object.defineProperty(window, "GrimAudio", { value: (...args) => {
        const audio = factory(...args), cue = audio.cue;
        audio.cue = (event) => { sounds.push(event); cue(event); };
        return audio;
      } });
    } });
  }, settings);
  await p.goto(new URL("?mode=vigil&seed=398&journey=" + Number(road), base).href,
    { waitUntil: "domcontentloaded", timeout: 60000 });
  await p.evaluate(() => {
    const create = GrimEngine.create;
    GrimEngine.create = (opts) => {
      const s = create(opts);
      if (opts.emit) window.live = s;
      return s;
    };
  });
  if (!road) await p.click("#btn-start");
  return p;
}

async function observe(p) {
  await p.waitForSelector('#pack-modal[data-state="sealed"] #pack-closed');
  assert.ok(await p.isHidden("#pack-cards"));
  await p.evaluate(() => {
    const dialog = document.getElementById("pack-modal"), tray = document.getElementById("pack-cards");
    const core = document.getElementById("front-core"), bits = document.getElementById("pack-fx");
    const frames = window.framesSeen = [];
    window.sounds.length = 0;
    function sample() {
      if (!dialog.open) return;
      const cards = [...tray.children];
      const state = dialog.dataset.state;
      frames.push({
        state,
        seam: core.getAttribute("cx"),
        sparks: !bits.hidden,
        emerging: !document.getElementById("pack-closed").hidden && cards[0].style.opacity > .5,
        flipped: cards.flatMap((el, i) => el.classList.contains("flipped") ? [i] : []),
        locked: cards.every((el) => el.disabled),
      });
      if (state !== "ready") requestAnimationFrame(sample);
    }
    sample();
  });
}

async function finish(p, order) {
  await p.waitForFunction(() => framesSeen.at(-1).state === "ready");
  const { frames, cues } = await p.evaluate(() => ({ frames: framesSeen, cues: sounds }));
  assert.deepEqual([...new Set(frames.map(f => f.state))], ["sealed", "tearing", "dealing", "ready"]);
  assert.ok(new Set(frames.map(f => f.seam)).size > 3, "the tear must travel across the wrapper");
  assert.ok(frames.some(f => f.sparks && f.emerging), "the cards must emerge as the wrapper falls");
  assert.ok(frames.slice(0, -1).every(f => f.locked), "cards must be locked until the last flip");
  assert.deepEqual([...new Set(frames.flatMap(f => f.flipped))], order);
  assert.equal(cues.filter(c => c.name === "unsealPack").length, 1);
  const notes = cues.filter(c => c.name === "face");
  assert.deepEqual(notes.map(c => c.order), order.map((_, i) => i));
  assert.equal(await p.locator(".gcard.flipped:enabled").count(), order.length);
  assert.equal(await p.evaluate(() => document.activeElement.id), "pack-cards");
  return notes;
}

async function legendary(b) {
  const night = retrieve(398, 2, "vigil")[1];
  const model = Engine.create({ checkpoint: night.dawn });
  model.travel(model.road.offers[night.fork].site.id, night.called);
  const hand = model.openPack();
  assert.equal(hand[1].rarityIdx, 4);
  const p = await page(b, 1366, 830, {}, true);
  await p.evaluate((dawn) => {
    localStorage.setItem("grimpack-road-v1-vigil", dawn);
    dispatchEvent(new Event("storage"));
  }, night.dawn);
  await p.click("#resume-road");
  await p.locator("#fork button").nth(night.fork).click();
  if (night.called) await p.click("#summon");
  await p.click("#road-travel");
  await observe(p);
  assert.equal(await p.evaluate(() => document.activeElement.id), "pack-closed");
  assert.deepEqual(await p.evaluate(() => live.pack), hand);
  await shot(p, "pack-sealed");
  await p.keyboard.down("Space");
  await p.keyboard.down("Space"); // a held key cannot skip the pull
  await p.keyboard.up("Space");
  await p.waitForSelector('#pack-modal[data-state="dealing"]');
  await p.keyboard.press("2");
  await p.keyboard.press("g");
  assert.ok(await p.isHidden("#menu"));
  const notes = await finish(p, [0, 2, 1]);
  assert.deepEqual(notes.map(n => n.rarity), [0, 2, 4]);
  assert.deepEqual(await p.evaluate(() => live.pack), hand);
  await shot(p, "pack-legendary");
  await p.keyboard.press("2");
  await p.keyboard.press("1");
  await p.waitForSelector("#pack-modal", { state: "hidden" });
  model.takeCard(1);
  assert.deepEqual(await p.evaluate(() => [live.collection, live.packsOpened, live.ashes]),
    [model.collection, model.packsOpened, model.ashes]);
  await p.close();
  console.log(browser, "Space, held key, Legendary last, original number keys and single reward OK");
}

async function repeated(b) {
  const p = await page(b, 390, 844, { muted: true });
  const actions = ["tap", "drag", "Enter", "skip", "drift"];
  await p.evaluate(n => { live.freePacks = n; }, actions.length);
  for (const [round, action] of actions.entries()) {
    if (action === "Enter") await p.setViewportSize({ width: 320, height: 568 });
    await p.evaluate(n => { live.bonusCards = n % 3; }, round);
    await p.tap("#btn-pack");
    await observe(p);
    const hand = await p.evaluate(() => live.pack);
    assert.equal(hand.length, 3 + round % 3);
    if (action === "tap") await p.tap("#pack-closed");
    if (action === "drag" || action === "drift") {
      const r = await p.locator("#pack-svg").boundingBox();
      const x = r.x + r.width * .7, y = r.y + r.height / 3;
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x - 40, y);
      await p.mouse.up();
      await p.waitForFunction(() => +document.getElementById("front-core").getAttribute("cx") < 350);
      assert.ok(await p.isHidden("#pack-cards"));
      if (action === "drag") {
        await p.mouse.down();
        await p.mouse.move(x - 200, y + 70);
        await p.mouse.up();
      }
    }
    if (action === "Enter") await p.keyboard.press("Enter");
    if (action === "skip") {
      await p.tap("#pack-closed");
      await p.waitForSelector('#pack-modal[data-state="dealing"]');
      await p.keyboard.press("Escape");
      await p.waitForSelector(".instant .gcard:enabled");
      assert.ok(await p.isHidden("#pack-fx"));
    } else {
      const order = hand.map((_, i) => i), top = Math.max(...hand.map(c => c.rarityIdx));
      if (top >= 2) order.push(...order.splice(hand.findLastIndex(c => c.rarityIdx === top), 1));
      const notes = await finish(p, order);
      assert.ok(notes.every(n => n.foil === (round >= 2)));
      assert.ok(await p.locator(".gcard").last().evaluate(el =>
        el.getBoundingClientRect().bottom <= innerHeight + 1), "the last card must be on screen");
      await shot(p, "pack-" + action);
    }
    await p.locator(".gcard").last().tap();
    await p.waitForSelector("#pack-modal", { state: "hidden" });
    assert.deepEqual(await p.evaluate(() => live.collection.at(-1)), hand.at(-1));
  }
  assert.deepEqual(await p.evaluate(() => [live.collection.length, live.freePacks]), [actions.length, 0]);
  await p.close();
  console.log(browser, "tap, partial drag, swipe, drift, Enter, foil, mid-deal skip and consecutive packs OK");
}

async function bypass(b, settings) {
  const p = await page(b, 320, 568, settings);
  await p.tap("#btn-pack");
  if (settings.packAnimation !== false) await p.tap("#quick-reveal");
  await p.waitForSelector(".instant .gcard:enabled");
  assert.ok(await p.isHidden("#pack-closed"));
  assert.ok(await p.isHidden("#pack-fx"));
  assert.equal(await p.evaluate(() => sounds.filter(s => s.name === "face").length), 0);
  await p.tap(".gcard");
  await p.waitForSelector("#pack-modal", { state: "hidden" });
  assert.equal(await p.evaluate(() => live.collection.length), 1);
  await p.close();
}

async function skipAuto(b) {
  const p = await page(b, 390, 844, { autoOpen: true, pace: .75, packSounds: false });
  // Skip before the automatic tear starts, then let the next pack run.
  await p.evaluate(() => {
    live.freePacks = 2;
    document.getElementById("btn-pack").click();
    document.getElementById("quick-reveal").click();
  });
  await p.tap(".instant .gcard");
  await p.waitForSelector("#pack-modal", { state: "hidden" });
  await p.tap("#btn-pack");
  await p.waitForSelector("#pack-modal[data-auto][data-state=sealed]");
  const duration = await p.locator(".seal-art").evaluate(el => parseFloat(getComputedStyle(el).animationDuration));
  assert.ok(Math.abs(duration - .64) < .001);
  await p.waitForSelector("#pack-modal[data-state=dealing]");
  await p.tap(".gcard:enabled");
  await p.waitForSelector("#pack-modal", { state: "hidden" });
  assert.deepEqual(await p.evaluate(() => [live.collection.length, live.freePacks, live.packsOpened]), [2, 0, 2]);
  assert.deepEqual(await p.evaluate(() => sounds.filter(s =>
    ["seal", "crinkle", "unsealPack", "turn", "face", "flip", "toll"].includes(s.name))), []);
  await p.close();
  console.log(browser, "skipping the first auto-open preserves the next slow, silent deal");
}

(async () => {
  const b = await pw[browser].launch();
  try {
    await legendary(b);
    await repeated(b);
    await skipAuto(b);
    for (const settings of [{ packAnimation: false }, { packAnimation: false, autoOpen: true }, { reduced: true }, {}]) await bypass(b, settings);
    assert.deepEqual(errors, []);
    console.log(browser, "Instant cards, auto-open override, reduced combat motion and Skip OK");
  } finally {
    await b.close();
  }
})().catch((err) => { console.error(err); process.exitCode = 1; });
