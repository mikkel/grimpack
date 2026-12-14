/* Replay a pause immediately before the knight spends a dash or a toll.
   Changing the overlay must never advance the held fight or take over. */
"use strict";
const { shot, errors } = require("./check-echo.js");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const pw = require("playwright");
const assert = require("node:assert/strict");
const W = require("../road/witness.js");
const P = require("./road/player.js");
const browser = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
function choices() {
  const m = W.create({ seed: 100, mode: "vigil" }),
    driver = P.create("double"),
    out = {};
  const s = m.game;
  while (s.phase === "wave" && (!out.knell || !out.dash)) {
    if (s.tick % driver.interval === 0 && !s.player.dashT) {
      const { x, y, dash, knell } = driver.steer(s);
      const action = knell ? "knell" : dash ? "dash" : null;
      if (action && (x || y) && !out[action])
        out[action] = { tick: s.tick, x, y, dash: !!dash, knell: !!knell };
    }
    m.step();
  }
  assert.ok(out.dash && out.knell);
  return out;
}
async function check(b, action, result, touch) {
  const p = await b.newPage({
    hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1300, height: 850 },
  });
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 120000);
  p.on("pageerror", (e) => errors.push(e.stack));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(new URL("?seed=100&mode=vigil&take=1&tick=" + result.tick, base).href);
  await p.waitForSelector("#echo-ready");
  await p.evaluate(() => {
    const draw = RoadSteps.draw;
    RoadSteps.draw = (ctx, player, order, small) => {
      window.mark = { ...order };
      draw(ctx, player, order, small);
    };
  });
  const title = await p.textContent("#echo-ready");
  assert.equal(await p.locator(".double-cue").count(), 0);
  if (touch) {
    await p.tap("#btn-pause");
    await p.click("#tab-game");
    await p.check("#setting-steps");
    await p.tap("#resume");
  } else await p.keyboard.press("h");
  await p.waitForFunction(() => !!window.mark);
  const { tick, ...cmd } = result;
  assert.deepEqual(await p.evaluate(() => mark), cmd);
  const key = (touch ? "#touch-" : "#btn-") + action;
  assert.ok(await p.isVisible(key + ".double-cue"));
  assert.equal(await p.textContent("#echo-ready"), title);
  assert.match(await p.getAttribute("#echo-ready", "data-suggest"), action === "knell" ? /Ring/ : /Dash/);
  await p.waitForFunction(() => !document.getElementById("toast").classList.contains("show"));
  await shot(p, "advice-" + action);
  await p.keyboard.press("h");
  assert.equal(await p.locator(".double-cue").count(), 0);
  assert.ok(await p.isVisible("#echo-ready"));
  await p.click("#btn-pause");
  await p.click("#tab-game");
  assert.equal(await p.isChecked("#setting-steps"), false);
  await p.click("#end-practice");
  await p.waitForSelector("#rehearsal[open]");
  assert.equal(await p.inputValue("#echo-seek"), String(tick));
  await p.close();
}
async function main() {
  const sample = choices();
  const b = await pw[browser].launch();
  try {
    await check(b, "dash", sample.dash, false);
    await check(b, "knell", sample.knell, true);
    assert.deepEqual(errors, []);
    console.log(
      browser,
      "Double's dash and bell confirmed with keyboard and touch",
      sample.dash.tick,
      sample.knell.tick,
    );
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
