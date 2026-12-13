/* Compare two live branches, then hand an exact instant to Practice.
   Inspect the public match and practice objects without driving either
   engine. Every tick runs through the same page controls as a player. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const name = process.env.BROWSER || "chromium";
const folder = process.env.SHOTS;
const errors = [];
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const address = new URL("compare/index.html?case=graves", base);
async function capture(p, title) {
  if (!folder) return;
  await fs.mkdir(folder, { recursive: true });
  await p.screenshot({ path: path.join(folder, name + "-" + title + ".jpg"), quality: 90, fullPage: true });
}
const stored = (p) =>
  p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k !== "grimpack-settings")));
async function layout(p, title) {
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 568],
    [568, 320],
    [844, 390],
    [736, 416],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
    });
    const gaps = await p.evaluate(() => {
      const fields = Array.from(document.querySelectorAll("canvas"), (el) => el.getBoundingClientRect());
      const overlap = fields[0].right > fields[1].left + 1 && fields[0].bottom > fields[1].top + 1;
      const crowd = Array.from(
        document.querySelectorAll("#towers button,.top,.read,.score,#controls,.choice,body"),
        (el) => [el.dataset.type || el.id || el.className, el.scrollWidth - el.clientWidth],
      ).filter(([, v]) => v > 2);
      return { overlap, crowd };
    });
    assert.deepEqual(gaps, { overlap: false, crowd: [] }, title + " at " + width + " " + JSON.stringify(gaps));
    if ([1366, 390, 844].includes(width)) await capture(p, title + "-" + width);
  }
  await p.setViewportSize({ width: 1366, height: 820 });
}
function inspect(p, side) {
  return p.evaluate((i) => {
    const s = i == null ? window.taken.game : window.pair.last(i).game;
    return [
      s.seed,
      s.wave,
      s.tick,
      s.phase,
      s.player.hp,
      s.player.x,
      s.player.y,
      s.kills,
      s.map.name,
      s.lights,
      s.collection.map((t) => t.id),
      s.towers.map((t) => [t.type, t.level, t.x, t.y, t.bound]),
      s.enemies.map((e) => [e.x, e.y, e.hp]),
      s.bolts.map((t) => [t.x, t.y]),
      s.stats.damage,
      s.stats.received,
    ];
  }, side);
}
const idle = (p) => p.waitForSelector('#controls[aria-busy="false"]');
async function act(p, id) {
  await p.click("#" + id);
  await idle(p);
}
async function transfer(p, side, workers, save) {
  const expected = await inspect(p, side);
  assert.ok(expected[2] > 0);
  await p.click(side ? "#take-B" : "#take-A");
  await p.waitForSelector("#echo-ready");
  const url = new URL(p.url());
  assert.equal(Number(url.searchParams.get("tick")), expected[2]);
  assert.equal(Number(url.searchParams.get("take")), expected[1]);
  assert.deepEqual(await inspect(p), expected);
  assert.deepEqual(await stored(p), save);
  if (url.protocol !== "file:") {
    assert.equal(workers.filter((x) => x.includes("run-trials")).length, 0, "Warm handoff missed its dawn");
    assert.equal(await p.evaluate(() => sessionStorage.getItem("grimpack-double")), null);
  }
  console.log(name, "handed", side ? "B" : "A", "to Practice", expected.slice(0, 5));
}
async function run(b) {
  const workers = [];
  const p = await b.newPage({ viewport: { width: 1366, height: 824 }, hasTouch: true });
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 150000);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.stack);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("worker", (w) => workers.push(w.url()));
  await p.addInitScript(() => {
    let M, encounter;
    Object.defineProperty(window, "TwinWatch", {
      configurable: true,
      get: () => M,
      set: (v) => {
        M = { ...v, create: (...args) => (window.pair = v.create(...args)) };
      },
    });
    Object.defineProperty(window, "RoadEncounter", {
      configurable: true,
      get: () => encounter,
      set: (v) => {
        encounter = (query, seed, mode, emit, enter, ...rest) =>
          v(
            query,
            seed,
            mode,
            emit,
            (attempt, ...args) => {
              window.taken = attempt;
              enter(attempt, ...args);
            },
            ...rest,
          );
      },
    });
  });
  await p.goto(address.href);
  await idle(p);
  await p.evaluate(() => {
    for (const item of [
      "grimpack-road-v1-vigil",
      "grimpack-road-v1-torment",
      "grimpack-shade-torment",
      "grimpack-road-v1-torment-forks",
    ])
      localStorage.setItem(item, "another journey");
    localStorage.setItem(
      "grimpack-records",
      JSON.stringify({ torment: { nights: 8, time: 83, wins: 0, attempts: 2, kills: 810 } }),
    );
  });
  const save = await stored(p);
  assert.equal(await p.textContent("#place"), "Last Sepulchre");
  assert.equal(await p.textContent("#moved"), "5 towers moved");
  assert.equal(await p.textContent("#order-B"), "Hunt the crowd");
  assert.equal(new URL(await p.getAttribute("#solo", "href"), base).searchParams.get("posts"), "000000002");
  assert.equal(await p.getAttribute("#trial", "href"), "index.html?challenge=graves");
  await p.click("#help");
  await p.waitForSelector("#rules[open]");
  await p.keyboard.press("Escape");
  await p.selectOption("#challenge", "narrow");
  await layout(p, "posts");
  assert.equal(await p.textContent("#moved"), "2 towers moved");
  assert.match(await p.textContent("#effect-A"), /84% of thief path/);
  assert.match(await p.textContent("#effect-B"), / 0% of thief path/);
  await p.selectOption("#challenge", "split");
  assert.equal(await p.textContent("#order-B"), "Guard the fire");
  assert.equal(await p.textContent("#place"), "The Iron Vein");
  await p.selectOption("#change", "1");
  assert.equal(await p.textContent("#order-B"), "Hold position");
  assert.equal(new URL(await p.getAttribute("#solo", "href"), base).searchParams.get("posts"), "00000001");
  await p.selectOption("#challenge", "graves");
  await p.tap('[data-type="font"]');
  assert.match(await p.textContent("#effect-A"), /HP\/s/);
  await p.evaluate(() => window.scrollTo(0, 0));
  const rect = await p.locator("#floor-A").boundingBox();
  await p.tap("#floor-A", { position: { x: (740 * rect.width) / 960, y: (340 * rect.height) / 640 } });
  assert.match(await p.textContent("#card-B"), /Gallows Tree/);
  await act(p, "next");
  assert.match(await p.textContent("#effect-A"), /^312 dealt/);
  assert.match(await p.textContent("#effect-B"), /^208 dealt/);
  const state = await inspect(p, 0);
  await act(p, "back");
  assert.equal(await p.textContent("#time"), "0:00");
  await act(p, "next");
  assert.deepEqual(await inspect(p, 0), state);
  await p.click("#speed");
  assert.ok(await p.isDisabled("#audio"));
  await p.click("#run");
  await p.waitForFunction(() => window.pair.round.tick > 350);
  await p.click("#run");
  await act(p, "thief");
  assert.equal(await p.textContent("#time"), "0:15");
  await capture(p, "approach");
  await transfer(p, 0, workers, save);
  await p.goto(address.href);
  await idle(p);
  await act(p, "hit");
  const instant = await p.evaluate(() => window.pair.round.tick);
  await act(p, "end");
  const first = await p.evaluate(() => Math.min(...window.pair.round.lanes.map((l) => l.firstHit ?? Infinity)));
  assert.equal(instant, Math.max(0, first - 120));
  console.log(name, "first hit", first);
  assert.equal(await p.textContent("#run"), "Next night");
  await act(p, "run");
  assert.equal(await p.inputValue("#night"), "10");
  await layout(p, "boss");
  await act(p, "end");
  assert.match(await p.textContent("#state-A"), /Fell/);
  assert.equal(await p.textContent("#state-B"), "Survived");
  assert.equal(await p.textContent("#hp-B"), "10 HP");
  assert.equal(await p.textContent("#run"), "Replay");
  await capture(p, "verdict");
  await p.selectOption("#night", "9");
  assert.equal(await p.textContent("#time"), "0:00");
  assert.equal(await p.textContent("#moved"), "5 towers moved");
  await p.setViewportSize({ width: 390, height: 844 });
  await act(p, "next");
  await transfer(p, 1, workers, save);
  assert.deepEqual(errors, []);
  console.log(name, "completed both branches and returned to their first dawn");
}
(async () => {
  const b = await pw[name].launch({ headless: true });
  try {
    await run(b);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
