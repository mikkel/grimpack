/* Walk out of a live spectator replay into the main game's Practice.
   No test-only state enters the link. The harness can see each engine
   and hurry the clock after the player has taken control. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { storage, shot, errors } = require("./check-echo.js");
const browser = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const spectator = new URL("road/index.html?seed=100&mode=vigil&way=3&posts=31&night=2&tick=405", base);
async function inspect(p) {
  return p.evaluate(() => {
    const s = (window.attempt || window.witness).game;
    return {
      seed: s.seed,
      tick: s.tick,
      night: s.wave,
      place: s.map.name,
      hp: s.player.hp,
      x: s.player.x,
      y: s.player.y,
      cards: s.collection.map((c) => c.id),
      towers: s.towers.map((t) => [t.type, t.level, t.x, t.y]),
      stakes: s.map.barriers.map((t) => [t.c, t.r, t.hp]),
      kills: s.kills,
      foes: s.enemies.map((e) => [e.x, e.y, e.hp]),
      fires: s.lights,
      damage: s.stats.received,
    };
  });
}
async function run(b, touch) {
  const size = touch ? { width: 390, height: 844 } : { width: 1320, height: 925 };
  const p = await b.newPage({ viewport: size, hasTouch: touch });
  const name = touch ? "phone" : "desk";
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 90000);
  const workers = [];
  p.on("pageerror", (e) => {
    console.error(e.stack);
    errors.push(e.stack);
  });
  // Rendering the knight's strides is independent of replaying a dawn.
  p.on("worker", (w) => {
    if (!new URL(w.url()).pathname.endsWith("/ashglass/strides.mjs")) workers.push(w.url());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  await p.addInitScript((fallback) => {
    if (fallback) {
      Object.defineProperty(window, "Worker", { value: undefined });
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw Error("disabled");
        },
      });
    }
    let w, launch;
    Object.defineProperty(window, "RoadWitness", {
      configurable: true,
      get: () => w,
      set: (v) => {
        w = {
          ...v,
          create(...args) {
            return (window.witness = v.create(...args));
          },
        };
      },
    });
    Object.defineProperty(window, "RoadEncounter", {
      configurable: true,
      get: () => launch,
      set: (v) => {
        launch = (query, seed, mode, emit, enter) =>
          v(query, seed, mode, emit, (attempt, ...args) => {
            window.attempt = attempt;
            const step = attempt.step;
            attempt.step = (input) => {
              for (let n = 0; n < (window.hurry ? 90 : 1) && attempt.game.phase === "wave"; n++) step(input);
            };
            enter(attempt, ...args);
          });
      },
    });
  }, touch);
  await p.goto(base.href);
  await p.waitForSelector("#title-screen:not([inert]) #btn-start");
  await p.evaluate(() => {
    const s = GrimEngine.create({ seed: 19, difficulty: "vigil", campaign: true });
    localStorage.setItem("grimpack-road-v1-vigil", s.checkpoint());
    localStorage.setItem(
      "grimpack-settings",
      JSON.stringify({ ...JSON.parse(localStorage.getItem("grimpack-settings")), muted: true }),
    );
  });
  const before = await storage(p);
  await p.goto(spectator.href);
  await p.waitForFunction(
    () => window.witness?.game.tick === 405 && document.getElementById("status").textContent === "Paused",
  );
  const last = await inspect(p);
  assert.equal(last.night, 2);
  await p.evaluate(() => document.fonts.ready);
  await shot(p, "step-in-" + name);
  if (touch) await p.tap("#step-in");
  else await p.keyboard.press("t");
  await p.waitForSelector("#echo-ready");
  const url = new URL(p.url());
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    seed: "100",
    mode: "vigil",
    take: "2",
    tick: "405",
    way: "3",
    posts: "31",
  });
  if (!touch && url.protocol !== "file:") {
    assert.equal(workers.length, 0, "A warm handoff should reuse the current dawn");
    assert.equal(await p.evaluate(() => sessionStorage.getItem("grimpack-double")), null);
    // A refresh loses the one-way handoff. Rebuild the public fight
    // from the link alone, this time using the comparison worker.
    await p.reload();
    await p.waitForSelector("#echo-ready");
    assert.ok(workers.some((x) => x.includes("run-trials.js")));
  }
  assert.deepEqual(await inspect(p), last);
  await p.evaluate(() => document.fonts.ready);
  await shot(p, "held-" + name);
  // The engine cannot advance behind the prompt, including when
  // rotating the phone or opening the pause menu.
  if (touch) {
    await p.setViewportSize({ width: 568, height: 320 });
    await shot(p, "held-wide");
    await p.setViewportSize(size);
  }
  await p.click("#btn-pause");
  assert.ok(await p.isVisible("#end-practice"));
  assert.ok(!(await p.isVisible("#rest-here")));
  await p.keyboard.press("Escape");
  await p.waitForSelector("#menu", { state: "hidden" });
  assert.deepEqual(await inspect(p), last);
  await p.evaluate(() => (window.hurry = true));
  if (touch) await p.tap("#echo-ready");
  else await p.keyboard.press("ArrowLeft");
  await p.waitForSelector("#rehearsal[open]");
  assert.deepEqual(await p.locator("#echo-summary b").allTextContents(), ["Double", "Practice"]);
  assert.equal(await p.inputValue("#echo-seek"), "405");
  await shot(p, "step-back-" + name);
  assert.equal(await storage(p), before);
  await p.click("#echo-branch");
  await p.waitForSelector("#echo-ready");
  await p.click("#btn-pause");
  await p.click("#end-practice");
  await p.waitForSelector("#rehearsal[open]");
  await p.click("#echo-close");
  await p.waitForSelector("#title-screen:not([hidden])");
  if (base.protocol !== "file:") assert.equal(new URL(p.url()).search, "?seed=100&mode=vigil");
  assert.equal(await storage(p), before);
  assert.ok(await p.isVisible("#resume-road"));
  await p.close();
}
async function main() {
  const b = await pw[browser].launch({ args: browser === "chromium" ? ["--no-sandbox"] : [] });
  try {
    await run(b, false);
    await run(b, true);
    assert.deepEqual(errors, []);
    console.log(browser, "took control at the exact tick, replayed and left the saved road alone");
  } finally {
    await b.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
