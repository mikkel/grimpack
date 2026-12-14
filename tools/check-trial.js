/* Traverse both fights with ordinary legal actions. The test controller
   issues movement through the replay recorder, including the final blow. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const engine = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const folder = process.env.SHOTS,
  errors = [];
const stored = (p) =>
  p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k !== "grimpack-settings")));
async function shot(p, label) {
  if (!folder) return;
  await fs.mkdir(folder, { recursive: true });
  await p.screenshot({ path: path.join(folder, engine + "-" + label + ".jpg"), quality: 91 });
}
async function setup(p) {
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 150000);
  p.on("pageerror", (e) => {
    errors.push(e);
    console.error(String(e));
  });
  await p.addInitScript(() => {
    localStorage.setItem("grimpack-settings", JSON.stringify({ mapAnimation: false, packAnimation: false, reduced: true, muted: true }));
  });
}
async function fit(p, label) {
  await p.waitForSelector("#bell-trial[open]");
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1200, 820],
    [390, 844],
    [320, 568],
    [568, 320],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await shot(p, label + "-" + width);
    const size = await p
      .locator("#bell-trial")
      .evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
    console.log(label, width, size);
    assert.ok(size[0] <= 1, label + " wider than dialog " + width);
  }
  await p.setViewportSize({ width: 1200, height: 820 });
}
async function guide(p) {
  await p.goto(new URL("?guide=bell&mode=vigil", base).href, { waitUntil: "domcontentloaded" });
  await fit(p, "due");
  await pilot(p);
  await lesson(p);
}
async function pilot(p) {
  await p.evaluate(() => {
    const create = GrimEngine.create;
    localStorage.setItem("grimpack-road-v1-vigil", RoadBridge.vigil);
    for (const k of [
      "grimpack-road-v1-vigil-forks",
      "grimpack-road-v1-torment",
      "grimpack-shade-vigil",
      "grimpack-shade-torment",
    ])
      localStorage.setItem(k, "unrelated journey");
    localStorage.setItem(
      "grimpack-records",
      JSON.stringify({ vigil: { attempts: 7, nights: 9, wins: 0, kills: 99, time: 0 } }),
    );
    GrimEngine.create = (opts) => {
      const s = create(opts);
      if (opts.checkpoint && opts.emit) window.live = s;
      return s;
    };
    const remember = RoadEcho.remember;
    RoadEcho.remember = (text, s) => {
      const tape = remember(text, s),
        act = tape.step;
      const pilot = RoadPlayer.create("double", "counsel");
      let move;
      tape.step = () => {
        for (let i = 0; i < 96 && s.phase === "wave"; i++) {
          if (s.tick % pilot.interval === 0) move = pilot.steer(s);
          act(move);
          move.dash = move.knell = false;
        }
      };
      return tape;
    };
  });
}
async function fight(p, before, n, crowd = false) {
  await p.click("#road-travel");
  await p.waitForSelector(".gcard:enabled");
  await p.evaluate((crowd) => {
    window.drafter = RoadPlayer.create(
      "double",
      "counsel",
      crowd ? { suggest: RoadPlayer.profiles.skull.suggest, reconsider: null } : {},
    );
  }, crowd);
  const at = await p.evaluate(() => {
    let index;
    try {
      drafter.build(live, (cmd, i) => {
        if (cmd !== "takeCard") throw Error(cmd);
        index = i;
        throw 1;
      });
    } catch (e) {
      if (e !== 1) throw e;
    }
    return index;
  });
  await p.locator(".gcard").nth(at).click();
  await p.waitForFunction(() => live.phase === "build");
  await p.evaluate(() => {
    drafter.build(live, (cmd, ...args) => {
      if (cmd !== "begin" && !live[cmd](...args)) throw Error("Cannot " + cmd);
    });
    const b = document.getElementById("btn-barrier");
    b.click();
    b.click();
  });
  await p.click("#btn-begin");
  await p.waitForSelector("#pilgrimage[open],#bell-trial[open]");
  assert.equal(await p.evaluate(() => live.wave), n);
  assert.deepEqual(await stored(p), before);
}
async function lesson(p) {
  const before = await stored(p);
  let dawn;
  for (const early of [false, true]) {
    await p.click("#trial-go");
    await p.waitForSelector("#pilgrimage[open]");
    const actual = await p.evaluate(() => live.checkpoint());
    if (dawn) assert.equal(actual, dawn);
    else dawn = actual;
    assert.equal(await p.innerText("#road-label").then((t) => t.toLowerCase()), "practice · 4–5");
    await p.locator("#fork button").nth(1).click();
    if (early) await p.click("#summon");
    await shot(p, "first-" + Number(early));
    for (const n of [4, 5]) {
      await fight(p, before, n);
    }
    await p.waitForSelector("#bell-trial[open]");
    assert.equal(await p.locator("#bell-trial tbody tr").count(), 4);
    const row = p.locator("#bell-trial tr[aria-current=true]");
    assert.match(await row.innerText(), /Clear/);
    assert.equal(await row.nth(0).evaluate((el) => el.rowIndex), early ? 4 : 3);
    assert.equal((await row.locator("td").first().innerText()) === "+0", early);
    console.log(engine, "Night 5", await row.textContent());
  }
  await fit(p, "toll");
  await p.click("#trial-match");
  await p.waitForSelector("#bell-trial tbody tr:nth-child(2)");
  assert.equal(await p.locator("#trial-label").textContent(), "Even match");
  const rows = await p
    .locator("#bell-trial tbody tr")
    .evaluateAll((items) => items.map((el) => Array.from(el.cells, (c) => c.innerText)));
  assert.deepEqual(rows, [
    ["You", "Clear", "0", "0", "18"],
    ["Double", "Clear", "0", "0", "18"],
  ]);
  await fit(p, "rival");
  await p.click("#trial-match");
  assert.equal(await p.locator("#bell-trial tbody tr").filter({ hasText: "Clear" }).count(), 2);
  await p.click("#trial-exit");
  await p.waitForSelector("#lesson-fork [aria-label=Completed]");
  assert.equal(new URL(p.url()).searchParams.has("guide"), false);
  await p.click("#lesson-fork");
  await p.click("#trial-go");
  await p.click("#road-options");
  assert.equal(await p.locator("#rest-here").count(), 0);
  await p.click("#exit-fork");
  await p.waitForSelector("#short-lessons");
  await p.keyboard.press("Escape");
  assert.deepEqual(await stored(p), before);
  await p.click("#resume-road");
  await p.waitForSelector("#pilgrimage[open]");
  assert.equal(await p.innerText("#road-label").then((t) => t.toLowerCase()), "the bell road");
}
async function spectator(p) {
  const before = await stored(p);
  await p.goto(new URL("road/?seed=100&mode=vigil&night=2&tick=0&compare=roads", base).href, {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector("#play-fork");
  await p.click("#defenses");
  await p.waitForSelector("#play-fork", { state: "hidden" });
  await p.click("#roads");
  await p.waitForSelector("#play-fork");
  await shot(p, "transfer");
  const workers = [];
  // Rendering the knight's strides is independent of replaying a dawn.
  p.on("worker", (w) => {
    if (!new URL(w.url()).pathname.endsWith("/ashglass/strides.mjs")) workers.push(w.url());
  });
  await p.click("#play-fork");
  await p.waitForSelector("#trial-go");
  assert.equal(new URL(p.url()).searchParams.get("cross"), "2");
  if (base.protocol !== "file:") assert.equal(workers.length, 0);
  await p.click("#trial-go");
  await p.waitForSelector("#pilgrimage[open]");
  assert.match(await p.innerText("#road-label"), /2–5/);
  await p.click("#road-options");
  await p.click("#exit-fork");
  await p.waitForSelector("#title-screen");
  assert.equal(new URL(p.url()).searchParams.has("cross"), false);
  assert.deepEqual(await stored(p), before);
}
async function challenge(p) {
  await p.goto(new URL("?challenge=graves", base).href, { waitUntil: "domcontentloaded" });
  await fit(p, "graves");
  assert.equal(await p.locator(".four-paths strong").count(), 4);
  await pilot(p);
  const before = await stored(p);
  await p.click("#trial-go");
  await p.waitForSelector("#pilgrimage[open]");
  await p.locator("#fork button").nth(1).click();
  assert.match(await p.textContent("#site-line"), /fell on Night 10/);
  await shot(p, "sepulchre");
  for (const n of [9, 10]) {
    await fight(p, before, n, n === 9);
  }
  assert.match(await p.textContent("#trial-title"), /outlived/);
  assert.equal(await p.evaluate(() => Math.ceil(live.player.hp)), 10);
  await fit(p, "outlived");
  const watch = await p.locator(".watch-clear").getAttribute("href");
  assert.equal(watch, "compare/index.html?case=graves");
  await p.click("#trial-match");
  await p.waitForSelector("#bell-trial tbody tr:nth-child(2)");
  assert.equal(await p.textContent("#trial-label"), "You lead");
  const scores = await p
    .locator("#bell-trial tbody tr")
    .evaluateAll((items) => items.map((el) => Array.from(el.cells, (c) => c.innerText)));
  assert.deepEqual(scores, [
    ["You", "Clear", "1", "60", "154"],
    ["Double", "Fell · 10", "0", "46", "162"],
  ]);
  await p.click("#trial-match");
  assert.equal(await p.locator(".watch-clear").getAttribute("href"), watch);
  await p.click("#trial-exit");
  await p.waitForSelector('[data-challenge="graves"] [aria-label=Completed]');
  await shot(p, "choice");
  assert.equal(new URL(p.url()).searchParams.has("challenge"), false);
  for (const [name, n] of [
    ["narrow", 3],
    ["split", 2],
  ]) {
    await p.click('[data-challenge="' + name + '"]');
    await fit(p, name);
    assert.equal(await p.locator(".four-paths strong").count(), n);
    await p.click("#trial-exit");
  }
  assert.deepEqual(await stored(p), before);
  console.log(engine, "saved the knight at Last Sepulchre with 10 health");
}
(async () => {
  const browser = await pw[engine].launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 820 } });
    await setup(p);
    if (!process.env.DUEL_ONLY) {
      await guide(p);
      await spectator(p);
    }
    await challenge(p);
    assert.deepEqual(errors, []);
    if (!process.env.DUEL_ONLY)
      console.log(engine, "replayed both bells to the Abbot and entered the spectator’s fork");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
