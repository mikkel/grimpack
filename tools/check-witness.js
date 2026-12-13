/* Real game links and the spectator in a browser. Capture the active
   viewer only in the test page. Never issue a controller command to it. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const W = require("../road/witness.js");
const { GAME_URL: base, BROWSER: browser = "chromium", SHOTS: shots } = process.env;
const root = new URL(base || pathToFileURL(path.resolve(__dirname, "../index.html")));
const errors = [],
  worker = [];
const url = (params) => new URL("road/index.html?" + new URLSearchParams(params), root).href;
const shot = async (p, name) => {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, "watch-" + browser + "-" + name + ".jpg"), quality: 90 });
};
function state(w) {
  const s = w.game;
  return {
    tick: s.tick,
    map: s.map.name,
    seed: s.seed,
    night: s.wave,
    x: Math.round(s.player.x * 1000),
    y: Math.round(s.player.y * 1000),
    hp: Math.ceil(s.player.hp),
    opening: w.view.draft,
    site: s.map.site.id,
    fires: s.lights,
    post: w.view.post,
    choice: w.view.pick,
    earlyAdvice: w.view.tonight,
    longAdvice: w.view.auto,
    order: w.view.plan.raid?.form ?? null,
    towers: s.towers.map((t) => [t.type, t.x, t.y, t.level]),
    arrows: s.volley.launches,
    turns: s.volley.turns,
    kills: s.kills,
    active: s.enemies.length,
    shots: s.ebolts.length,
  };
}
function replay(opt, night, tick) {
  const w = W.create(opt);
  while (!w.ended() && w.game.wave < night) if (!w.next()) w.step();
  while (w.game.phase === "wave" && w.game.tick < tick) w.step();
  return w;
}
function answer(gen) {
  for (;;) {
    const next = gen.next();
    if (next.done) return next.value;
  }
}
async function fit(p) {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [768, 1024],
    [960, 620],
    [1024, 635],
    [1380, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    const r = await p.evaluate(() => {
      const out = [...document.querySelectorAll("button,aside,header,select,footer a,canvas")]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return (
            rect.width && (rect.left < -1 || rect.right > innerWidth + 1 || el.scrollWidth > rect.width + 2)
          );
        })
        .map((el) => el.id || el.tagName + el.innerText.slice(0, 30));
      return {
        w: document.documentElement.scrollWidth,
        clip: out,
        bar: document.querySelector(".controls").getBoundingClientRect().bottom,
      };
    });
    const reason = JSON.stringify({ width, height, ...r });
    assert.equal(r.w, width, reason);
    assert.deepEqual(r.clip, [], reason);
    assert.ok(r.bar <= height + 2, reason);
    if ([320, 390, 844, 1380].includes(width)) await shot(p, "size" + width);
  }
}
async function run(b) {
  const p = await b.newPage({
    viewport: { width: 1380, height: 900 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(60000);
  p.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e.stack);
  });
  p.on("worker", (w) => worker.push(w.url()));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("Using local comparison")) {
      errors.push(m.text());
      console.error(m.text());
    }
  });
  await p.addInitScript(() => {
    let witness;
    Object.defineProperty(window, "RoadWitness", {
      configurable: true,
      get: () => witness,
      set: (v) => {
        witness = {
          ...v,
          create(...args) {
            return (window.witness = v.create(...args));
          },
        };
      },
    });
  });
  await p.goto(root.href);
  await p.waitForSelector("#title-screen:not([inert]) #btn-hunt");
  assert.ok((await p.getAttribute("#btn-hunt", "href")).includes("road/index.html"));
  await p.evaluate(() => localStorage.setItem("grimpack-road-v1-vigil", "test spectator isolation"));
  await p.tap("#btn-hunt");
  const pause = (n, tick) =>
    p.waitForFunction(
      ([n, t]) =>
        window.witness?.game.wave === n &&
        document.getElementById("status").textContent === "Paused" &&
        witness.game.tick === t,
      [n, tick],
    );
  await pause(2, 0);
  await p.evaluate(() => document.fonts.ready);
  await fit(p);
  await p.setViewportSize({ width: 1350, height: 920 });
  const verify = async (w) => {
    const live = await p.evaluate("((" + state.toString() + ")(window.witness))");
    assert.deepEqual(live, state(w));
  };
  const opt = { mode: "vigil", seed: 100 };
  const observed = replay(opt, 2, 0);
  await verify(observed);
  await p.tap("#step");
  await pause(2, 1);
  observed.step();
  await verify(observed);
  await p.keyboard.press("ArrowRight");
  await pause(2, 121);
  for (let i = 0; i < 120; i++) observed.step();
  await verify(observed);
  const link = new URL(p.url());
  assert.equal(link.searchParams.get("tick"), "121");
  await p.reload();
  await pause(2, 121);
  await verify(observed);
  // A panel is a lens on the current replay. Toggling or sharing it must
  // neither advance a tick nor count the reference decoder as a live pass.
  await p.keyboard.press("i");
  await p.waitForSelector("#signals");
  assert.equal(new URL(p.url()).searchParams.get("net"), "pursuit");
  const passes = await p.textContent("#passes");
  assert.match(passes, /^[1-9][0-9,]* evaluations?$/);
  assert.match(await p.textContent("#family"), /^E22/);
  assert.match(await p.textContent("#actual"), / px$/);
  await shot(p, "pursuit");
  await p.selectOption("#policy", "masonry");
  assert.match(await p.textContent("#family"), /^V17/);
  assert.match(await p.textContent("#heaviest"), /^Row \d+ of 256$/);
  await shot(p, "masonry");
  await p.selectOption("#policy", "pursuit");
  assert.equal(await p.textContent("#passes"), passes);
  await verify(observed);
  await p.selectOption("#policy", "pitch");
  const decision = await p.textContent("#actual");
  await p.reload();
  await pause(2, 121);
  await p.waitForSelector("#signals");
  assert.equal(await p.inputValue("#policy"), "pitch");
  assert.equal(await p.textContent("#actual"), decision);
  await p.tap("#play-plan");
  assert.equal(new URL(p.url()).searchParams.has("net"), false);
  await verify(observed);
  await p.tap("#eye");
  assert.equal(await p.getAttribute("#eye", "aria-pressed"), "false");
  await p.tap("#back");
  await pause(2, 1);
  await p.tap(observed.view.pick % 2 ? "#left" : "#right");
  await pause(2, 0);
  await p.tap("#ring");
  await p.selectOption("#posts", "3");
  const o = W.change(W.change(opt, 2, "way", observed.view.pick ^ 3), 2, "posts", 3);
  assert.deepEqual(await p.evaluate(() => witness.options), o);
  const alternate = replay(o, 2, 0);
  await verify(alternate);
  await p.tap("#readings summary");
  await shot(p, "readings");
  await p.tap("#readings summary");
  await p.selectOption("#speed", "4");
  await p.tap("#pause");
  await p.waitForFunction(() => witness.game.tick > 70);
  await p.tap("#battle");
  await p.waitForSelector('#pause[aria-label="Play"]');
  const snap = await p.evaluate(() => [witness.game.wave, witness.game.tick]);
  await p.tap("#help");
  await p.waitForSelector("#guide[open]");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#guide[open]", { state: "detached" });
  assert.deepEqual(await p.evaluate(() => [witness.game.wave, witness.game.tick]), snap);
  await p.tap("#compare");
  await p.waitForSelector("#experiment[open]");
  await p.tap("#defenses");
  assert.equal(new URL(p.url()).searchParams.get("compare"), "towers");
  await p.tap("#return");
  await p.waitForSelector("#experiment[open]", { state: "detached" });
  assert.deepEqual(await p.evaluate(() => [witness.game.wave, witness.game.tick]), snap);
  console.log(browser, "replayed", p.url());
  // Force both turn and bell decisions. Verify the fourth night and
  // measure all outcomes with an independent Node run for one choice.
  const third = { ...opt, way: "120", posts: "0012" };
  await p.goto(url({ ...third, night: 4, tick: 618, compare: "roads" }));
  await pause(4, 618);
  const reference = replay(third, 4, 618);
  await verify(reference);
  await p.waitForSelector("#experiment[open]");
  assert.equal(new URL(p.url()).searchParams.get("compare"), "roads");
  for (const [cls, index] of [
    [".omen:not(.climb)", reference.view.tonight],
    [".omen.climb", reference.view.auto],
  ]) {
    assert.equal(await p.locator("#results " + cls).count(), 1);
    assert.equal(await p.locator("#results button:nth-child(" + (index + 1) + ") " + cls).count(), 1);
  }
  await p.waitForFunction(() => document.querySelectorAll("#results button:enabled").length === 4, null, {
    timeout: 190000,
  });
  const expected = answer(W.trial(reference.dawn, reference.options, "way", 1));
  const row = await p.innerText("#results button:nth-child(2)");
  assert.ok(
    row.includes(expected.site) &&
      row.includes(expected.first.hurt + " damage") &&
      row.includes(expected.cleared ? "Survived" : "Fell on " + expected.end),
    row,
  );
  if (root.protocol !== "file:") assert.ok(worker.some((u) => u.includes("/road/run-trials.js")));
  await p.setViewportSize({ width: 360, height: 740 });
  await shot(p, "choices");
  assert.ok(
    await p.evaluate(
      () =>
        document.getElementById("experiment").scrollWidth <=
        document.getElementById("experiment").clientWidth + 1,
    ),
  );
  await p.tap("#results button:nth-child(2)");
  await pause(4, 0);
  await verify(replay(W.change(third, 4, "way", 1), 4, 0));
  assert.ok(!new URL(p.url()).searchParams.has("compare"));
  assert.equal(
    await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil")),
    "test spectator isolation",
  );
  // Test late simulation links, validation, seed zero and the return.
  if (!process.env.SMOKE) {
    await p.goto(url({ ...opt, night: 10, tick: 1899 }));
    await pause(10, 1899);
    await verify(replay(opt, 10, 1899));
    await shot(p, "vesper");
    await p.tap("#compare");
    assert.ok(await p.isDisabled("#roads"));
    await p.waitForFunction(() => document.querySelectorAll("#results button:enabled").length === 4, null, {
      timeout: 190000,
    });
    await p.tap("#return");
  }
  await p.tap("#settings");
  await p.fill("#seed", "4294967296");
  assert.equal(await p.evaluate(() => document.getElementById("seed").validity.valid), false);
  await p.fill("#seed", "0");
  await p.selectOption("#mode", "torment");
  await p.tap("#new button[type=submit]");
  await pause(1, 0);
  assert.equal(await p.evaluate(() => witness.game.seed), 0);
  await p.tap("#play");
  await p.waitForSelector("#title-screen:not([inert])");
  assert.match(await p.innerText("#diff-detail"), /Road seed 0/);
  assert.equal(await p.getAttribute("#diff-torment", "aria-pressed"), "true");
  assert.deepEqual(errors, []);
  console.log(browser, "all witness checks passed");
}
(async () => {
  const b = await pw[browser].launch();
  try {
    await run(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
