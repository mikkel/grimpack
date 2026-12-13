/* A first visit at game speed. No injected controls, clock, storage,
   browser hooks in the page or engine access. Use the seal and menu
   as they are presented to a new player. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const { shot } = require("./check-road.js");
const name = process.env.BROWSER || "chromium";
const base = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
const url = new URL("?mode=vigil&seed=255", base);
const timeout = +process.env.PW_TIMEOUT || 120000;

async function visit(b, phone) {
  const form = phone ? "touch" : "mouse";
  const p = await b.newPage({
    hasTouch: phone,
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()]);
  });
  p.setDefaultTimeout(timeout);
  const press = (sel) => (phone ? p.tap(sel) : p.click(sel));
  const capture = (tag) => shot(p, "visit-" + form + "-" + tag);
  async function dawn() {
    await p.waitForSelector("#pilgrimage[open] #fork button:nth-child(2)");
    return {
      night: await p.textContent("#road-night"),
      health: await p.textContent("#road-vitals .vital-health"),
      ash: await p.textContent("#road-vitals > span:last-child"),
      fires: await p.getAttribute("#road-vitals [role=img]", "aria-label"),
      options: await p.locator("#fork button").allInnerTexts(),
    };
  }
  try {
    await p.goto(url.href, { waitUntil: "domcontentloaded" });
    await press("#btn-start");
    await p.waitForSelector("#pilgrimage[open]");
    assert.equal(await p.textContent("#site-name"), "Cinder Gate");
    await press("#road-travel");
    await press("#pack-closed");
    await p.waitForSelector(".gcard:enabled");
    assert.equal(await p.locator(".gcard").count(), 3);
    await press("#pack-ask");
    await p.waitForSelector(".gcard.favored");
    await capture("first-pack");
    await press(".gcard.favored");
    await press("#find-post");
    const thief = "#field-choices button:nth-child(2)";
    await press(thief);
    assert.equal(await p.getAttribute(thief, "aria-pressed"), "true");
    await capture("post");
    await press("#post-use");
    await press("#btn-begin");
    await p.waitForSelector("#app[data-phase=wave]");
    await press("#btn-pause");
    await press("#close-menu");
    await capture("battle");

    // The same tower can mind the fire while the knight holds the ring.
    // A different hit can change one of the blessings. Read both offers
    // directly before reloading and check them against the saved dawn.
    const first = await dawn();
    assert.equal(first.night, "Night 2 of 10");
    assert.ok(Number(first.health) > 0);
    assert.match(first.ash, /^\d+ ash$/);
    assert.match(first.fires, /^[1-4] fires lit$/);
    assert.match(first.options[0], /Drowned Parish/);
    assert.match(first.options[1], /The Bell Kiln/);
    await capture("dawn");
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#resume-road:visible");
    assert.match(await p.innerText("#resume-road"), /Night 2/);
    await press("#resume-road");
    assert.deepEqual(await dawn(), first);
    await press("#fork button:nth-child(2)");
    assert.equal(await p.textContent("#site-name"), "The Bell Kiln");
    await press("#summon");
    assert.equal(await p.getAttribute("#summon", "aria-pressed"), "true");
    assert.match(await p.textContent("#road-travel"), /Call both here/i);
    await capture("bell");
    await press("#road-travel");
    await p.waitForSelector("#pack-modal[open] #pack-closed");
    assert.deepEqual(errors, []);
    console.log(name, form, first, "resumed and rang at the Kiln");
  } catch (e) {
    await capture("failure").catch(() => {});
    console.error(errors);
    throw e;
  } finally {
    await p.close();
  }
}
async function main() {
  const b = await pw[name].launch();
  try {
    await visit(b, true);
    await visit(b, false);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
