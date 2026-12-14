/* Enter through a real defeat, visit the actual place on another
   journey and return from Practice without taking a step on that road. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const { makePage, storage, shot, errors } = require("./check-echo.js");
const browser = process.env.BROWSER || "chromium";
function older() {
  const W = require("../road/witness.js"),
    P = require("./road/player.js"),
    Echo = require("../road/echo.js"),
    Shade = require("../road/shade.js");
  for (const seed of [75, 42, 9151, 345, 100, 3098, 99]) {
    const w = W.create({ seed, mode: "torment", way: "00" });
    const s = w.game;
    while (s.phase === "wave") w.step();
    if (s.phase !== "road") continue;
    w.next();
    while (s.phase === "wave") w.step();
    if (s.phase !== "road") continue;
    s.travel(s.road.offers[0].site.id, true);
    P.create("bare").build(s, (cmd, ...args) => {
      if (cmd !== "begin") assert.ok(s[cmd](...args));
    });
    const opening = s.checkpoint();
    assert.ok(s.begin());
    const copy = Echo.remember(opening, s);
    while (s.phase === "wave" && s.tick < 8000) copy.step({ x: Math.sin(s.tick * 0.02), y: -0.52 });
    if (s.phase === "dying") {
      let data = null;
      const shade = Shade.keep(() => ({
        getItem: () => data,
        setItem: (k, v) => {
          data = v;
        },
      }));
      shade.arrive(s);
      if (!shade.fall(s, copy)) continue;
      assert.equal(shade.shade.id, "3.0");
      return data;
    }
  }
  throw Error("Could not produce a fall");
}
async function check(b) {
  const p = await makePage(b, false);
  const key = "grimpack-shade-torment";
  const current = "grimpack-road-v1-torment";
  const get = (k) => p.evaluate((k) => localStorage.getItem(k), k);
  const shade = JSON.parse(await get(key));
  assert.equal(shade.ticks, await p.evaluate(() => memory.first.ticks));
  assert.equal(shade.opening, await p.evaluate(() => memory.opening));
  assert.match(await p.innerText("#end-stats"), /shade waits at Cinder Gate/);
  await p.reload();
  await p.click("#btn-start");
  await p.waitForSelector("#pilgrimage[open]");
  assert.equal(await p.locator(".haunted").getAttribute("data-point"), "1.0");
  await shot(p, "shade-map");
  const before = await storage(p);
  await p.click("#find-shade");
  await p.waitForSelector("#shade[open]");
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1440, 890],
    [390, 844],
    [320, 568],
    [744, 366],
    [565, 320],
  ]) {
    await p.setViewportSize({ width, height });
    await shot(p, "shade-" + width);
    const dims = await p.evaluate(() =>
      [...["shade", "shade-site", "shade-watch", "find-shade", "shade-field"]].map((id) => {
        const el = document.getElementById(id);
        return [id, el.scrollWidth - el.clientWidth, el.clientWidth];
      }),
    );
    for (const [id, spill, size] of dims)
      assert.ok(size > 0 && spill <= 1, id + " at " + width + " " + JSON.stringify(dims));
  }
  assert.match(await p.innerText("#shade-when"), /75/);
  assert.equal(await p.locator("#shade-field").isVisible(), true);
  await p.keyboard.press("f");
  assert.ok(await p.isVisible("#shade"));
  await p.click("#shade-watch");
  await p.waitForSelector("#app[data-practice=watch]");
  await p.keyboard.down("ArrowRight");
  await p.waitForSelector("#app[data-practice=play]");
  await p.keyboard.up("ArrowRight");
  await p.keyboard.press("p");
  assert.equal(await p.locator("#rest-here").count(), 0);
  await p.click("#end-practice");
  await p.waitForSelector("#shade[open]");
  assert.equal(await storage(p), before);
  await p.keyboard.press("Escape");
  await p.waitForSelector("#shade", { state: "hidden" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.keyboard.press("s");
  await p.waitForSelector("#shade[open]");
  await p.click("#shade-fight");
  await p.waitForSelector("#app[data-practice=play]");
  await p.keyboard.press("p");
  assert.equal(await p.locator("#rest-here").count(), 0);
  await p.click("#end-practice");
  await p.waitForSelector("#shade[open]");
  assert.equal(await storage(p), before);
  await p.click("#shade-route");
  await p.waitForSelector("#shade", { state: "hidden" });
  await p.click("#road-travel");
  await p.waitForSelector("#pack-cards:not([hidden]),#pack-closed:not([hidden])");
  // A separate living campaign is free to clear that site in earnest.
  await p.reload();
  await p.evaluate(([key, opening]) => localStorage.setItem(key, opening), [current, shade.opening]);
  await p.reload();
  await p.evaluate(() => {
    const original = RoadEcho.remember;
    RoadEcho.remember = (seal, s) => {
      const c = RoadPlayer.create("double");
      const m = original(seal, s);
      const step = m.step;
      let move;
      m.step = () => {
        for (let i = 0; i < 90 && s.phase === "wave"; i++) {
          if (s.tick % c.interval === 0) move = c.steer(s);
          step(move);
          move.knell = move.dash = false;
        }
      };
      return m;
    };
  });
  await p.click("#resume-road");
  await p.click("#btn-begin");
  await p.waitForSelector("#pilgrimage[open]");
  assert.equal(await get(key), null);
  assert.match(await p.innerText("#road-last"), /Shade laid to rest/);
  assert.equal(await p.locator(".haunted").count(), 0);
  await shot(p, "laid-to-rest");
  // The third night has a place only the left road can reach. Revisit
  // from a different dawn. Test closed and open approaches, the bell,
  // a completed practice, the original saved fork and touch widths.
  const past = older();
  await p.evaluate(
    ([k, v]) => {
      localStorage.setItem(k, v);
      localStorage.setItem("grimpack-settings", JSON.stringify({ muted: true, reduced: false, packAnimation: false }));
    },
    [key, past],
  );
  await p.reload();
  await p.click("#resume-road");
  await p.waitForSelector("#pilgrimage[open]");
  await p.keyboard.press("2");
  await p.keyboard.press("b");
  const forkState = () =>
    p.evaluate(() => [
      document.querySelector("#site-name").textContent,
      document.querySelector("#summon").getAttribute("aria-pressed"),
    ]);
  const chosen = await forkState();
  assert.equal(chosen[1], "true");
  const untaken = await storage(p);
  await p.click("#find-shade");
  await p.waitForSelector("#shade[open]");
  await p.waitForSelector("#shade-light");
  await shot(p, "old-steps");
  await p.evaluate(() => {
    const play = RoadWitness.revisit;
    RoadWitness.revisit = (...args) => {
      const trial = play(...args),
        f = trial.step;
      trial.step = () => {
        for (let i = 0; i < 100 && trial.game.phase === "wave"; i++) f();
      };
      return trial;
    };
  });
  await p.click("#shade-watch");
  await p.waitForSelector('#app[data-practice="watch"]');
  await p.waitForSelector("#shade[open]");
  assert.match(await p.innerText("#shade-result"), /The Double (cleared|fell)/);
  assert.deepEqual(await forkState(), chosen);
  assert.equal(await storage(p), untaken);
  await p.click("#shade-route");
  await p.waitForSelector("#show-mark.lost");
  assert.equal(JSON.parse(await get(current)).mark, "3.0");
  assert.equal(await get(key), past);
  await shot(p, "shade-mark");
  await p.keyboard.press("1");
  await p.waitForSelector("#show-mark:not(.lost)");
  assert.match(await p.innerText("#show-mark"), /^To /);
  await p.reload();
  await p.click("#resume-road");
  await p.waitForSelector("#pilgrimage[open] #show-mark:not(.lost)");
  await p.click("#find-shade");
  await p.click("#shade-route");
  await p.waitForSelector("#show-mark", { state: "hidden" });
  assert.equal(JSON.parse(await get(current)).mark, undefined);
  await p.close();
}
(async () => {
  const b = await pw[browser].launch();
  try {
    await check(b);
    assert.deepEqual(errors, []);
    console.log(browser + " shade, isolated rehearsal, handoff and release passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
