/* Take three actual recordings from the paired study back through the
   game controls. Keep play, a search, and a demonstration separate. */
"use strict";
const pw = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { pathToFileURL } = require("node:url");
const { shot } = require("./check-road.js"),
  { storage } = require("./check-echo.js");
const { night } = require("./road/escapes.js");
const Engine = require("../engine.js"),
  Player = require("./road/player.js");
const name = process.env.BROWSER || "chromium",
  base = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
const errors = [];
function opening(seed, difficulty, n, profile) {
  const s = Engine.create({ seed, campaign: true, difficulty }),
    player = Player.create(profile);
  let memory;
  do {
    memory = night(s, player);
  } while (s.wave < n && s.phase === "road");
  assert.equal(s.wave, n);
  return { seal: memory.opening, first: memory.first };
}
async function prepare(b, { seed, diff, n, profile, phone }) {
  const p = await b.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1370, height: 850 },
    hasTouch: phone,
  });
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 100000);
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.stack);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const { seal, first } = opening(seed, diff, n, profile);
  const url = new URL("?mode=" + diff + "&seed=" + seed, base);
  await p.goto(url.href, { waitUntil: "domcontentloaded" });
  await p.evaluate(
    ({ diff, seal }) => {
      localStorage.setItem("grimpack-road-v1-" + diff, seal);
      localStorage.setItem("grimpack-settings", JSON.stringify({ muted: true, reduced: true, mapAnimation: false, packAnimation: false }));
    },
    { diff, seal },
  );
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => window.RoadEscape && window.RoadEcho);
  await p.evaluate((profile) => {
    const remember = RoadEcho.remember;
    RoadEcho.remember = (seal, s, ...other) => {
      const m = remember(seal, s, ...other);
      window.tape = m;
      const { step, tryAgain } = m;
      const pilot = RoadPlayer.create(profile);
      let order;
      m.step = () => {
        for (let i = 0; i < 120 && s.phase === "wave"; i++) {
          if (s.tick % pilot.interval === 0) order = pilot.steer(s);
          step(order);
          order.dash = order.knell = false;
        }
      };
      m.tryAgain = (...args) => {
        const attempt = tryAgain(...args);
        window.lastTry = attempt;
        return attempt;
      };
      return m;
    };
  }, profile);
  await p.click("#resume-road");
  await p.click("#btn-begin");
  if (first.won) {
    await p.waitForSelector("#pilgrimage[open]");
    await p.keyboard.press("g");
    await p.waitForSelector("#menu[open] #report-echo");
    await p.selectOption("#report-night", { label: "Night " + n });
    await p.click("#report-echo");
  } else await p.click("#end-echo");
  await p.waitForSelector("#rehearsal[open]");
  assert.equal(await p.evaluate(() => tape.first.ticks), first.ticks);
  assert.equal(await p.evaluate(() => tape.first.lost), first.lost);
  await p.evaluate(() => document.fonts.ready);
  return p;
}
async function solve(b, case1) {
  const { seed, n, phone, from, end, move } = case1;
  const p = await prepare(b, case1);
  const click = async (sel) => (phone ? p.tap(sel) : p.click(sel));
  const saved = await storage(p);
  const original = await p.evaluate(() => JSON.stringify(tape.first));
  const button = p.locator("#echo-escape");
  if (!phone) {
    // Closing the dialog invalidates the search even if a frame was queued.
    await p.evaluate(() => {
      document.getElementById("echo-escape").click();
      document.getElementById("echo-close").click();
    });
    await p.click("#end-echo");
    assert.ok(await button.isEnabled());
  }
  await shot(p, "before-" + n);
  await click("#echo-escape");
  await p.waitForFunction(() => !document.getElementById("echo-escape").disabled);
  assert.equal(await p.evaluate(() => tape.previous), undefined);
  assert.equal(await storage(p), saved);
  if (from === undefined) {
    assert.ok(!(await button.isVisible()));
    assert.match(await p.textContent("#echo-state"), /No escape in 4 tries/);
    await shot(p, "miss-" + n);
  } else {
    assert.match(await button.textContent(), /Watch escape/);
    assert.equal(+(await p.inputValue("#echo-seek")), from);
    assert.ok((await p.textContent("#echo-copy")).includes(move));
    assert.equal(await p.locator(".way-out").count(), 1);
    await shot(p, "found-" + n);
    for (const [width, height] of [
      [320, 568],
      [667, 375],
      [812, 375],
      [768, 1024],
      [430, 873],
    ]) {
      await p.setViewportSize({ width, height });
      const bad = await p.evaluate(() =>
        [...document.querySelectorAll("#rehearsal,#echo-copy,#echo-escape,#echo-state,#echo-branch,#echo-test")]
          .filter((el) => el.scrollWidth > el.clientWidth + 8)
          .map((e) => e.id),
      );
      assert.deepEqual(bad, []);
      await shot(p, "escape-" + n + "-" + width);
    }
    await p.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1370, height: 850 });
    await p.locator("#echo-seek").press("End");
    assert.match(await button.textContent(), /Back to escape/);
    await click("#echo-escape");
    assert.equal(+(await p.inputValue("#echo-seek")), from);
    await click("#echo-vision");
    await click("#echo-escape");
    assert.ok(!(await p.isVisible("#rehearsal[data-vision]")));
    await click("#echo-escape");
    await p.waitForSelector('#app[data-practice="watch"] #echo-ready');
    assert.equal(await p.evaluate(() => lastTry.game.tick), from);
    assert.equal(await p.getAttribute("#echo-ready", "data-suggest"), "Double · " + move);
    await shot(p, "paused-" + n);
    if (phone) await click("#echo-ready");
    else await p.keyboard.press("Enter");
    await p.waitForSelector("#rehearsal[open]");
    assert.deepEqual(
      await p.evaluate(() => [
        tape.previous.won,
        tape.previous.from,
        tape.previous.ticks,
        tape.previous.lost,
        tape.previous.pilot,
      ]),
      [true, from, end, 0, "knight"],
    );
    await shot(p, "survived-" + n);
    await click("#echo-escape");
    await click("#echo-branch");
    await p.waitForSelector('#app[data-practice="play"] #echo-ready');
    assert.equal(await p.evaluate(() => lastTry.game.tick), from);
    assert.equal(await p.getAttribute("#echo-ready", "data-suggest"), "Double · " + move);
    await p.click("#btn-pause");
    await p.click("#end-practice");
    await p.waitForSelector("#rehearsal[open]");
    assert.equal(await p.evaluate(() => tape.previous.pilot), "knight");
  }
  assert.equal(await p.evaluate(() => JSON.stringify(tape.first)), original);
  await click("#echo-close");
  assert.equal(await storage(p), saved);
  await p.close();
  console.log(name, seed, n, from, end, move || "kept the original");
}
(async () => {
  const b = await pw[name].launch();
  try {
    await solve(b, {
      seed: 6910010,
      n: 5,
      diff: "vigil",
      profile: "walker",
      from: 1584,
      end: 1709,
      move: "Step south",
    });
    await solve(b, {
      seed: 6910011,
      n: 2,
      diff: "torment",
      profile: "touch",
      phone: true,
      from: 420,
      end: 1155,
      move: "Dash southwest",
    });
    await solve(b, { seed: 6910010, n: 9, diff: "torment", profile: "touch", phone: true });
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
