/* Exercise the post-run screen, rewind, handoff and spectator on the
   real page. Only the passage of time and test player's commands are
   accelerated. Rewind still has to reconstruct exactly the same fight. */
"use strict";
const pw = require("playwright"),
  assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  path = require("node:path");
const { pathToFileURL } = require("node:url");
const browser = process.env.BROWSER || "chromium",
  shots = process.env.SHOTS;
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const url = new URL("?mode=torment&seed=75", base);
const errors = [];
async function shot(p, id) {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, browser + "-echo-" + id + ".jpg"), quality: 93 });
}
async function storage(p) {
  return await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
}
async function makePage(browser, touch) {
  const p = await browser.newPage({
    hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1230, height: 788 },
  });
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 45000);
  p.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e.message);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.error(m.text());
    }
  });
  await p.goto(url.href, { waitUntil: "domcontentloaded" });
  await p.evaluate(() => {
    const s = GrimEngine.create({ seed: 75, campaign: true, difficulty: "torment" });
    RoadPlayer.create("bare").build(s, (cmd, ...args) => {
      if (cmd !== "begin" && !s[cmd](...args)) throw Error(cmd);
    });
    localStorage.setItem("grimpack-road-v1-torment", s.checkpoint());
    localStorage.setItem("grimpack-settings", JSON.stringify({ muted: true, reduced: true, mapAnimation: false, packAnimation: false }));
  });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => {
    const record = RoadEcho.remember;
    RoadEcho.remember = (saved, s) => {
      const m = (window.memory = record(saved, s));
      const { step, tryAgain } = m;
      m.step = () => {
        for (let i = 0; i < 90 && s.phase === "wave"; i++) {
          const t = s.tick;
          if (t === 102) {
            let ok = false;
            for (let j = 0; j < 360 && !ok; j++) ok = m.raise(j % 24, Math.floor(j / 24));
            if (!ok) throw Error("test needs a free stake");
          }
          step({ aim: { x: t % 935, y: 50 }, dash: t === 25 || t === 237, knell: t === 433 });
        }
        if (s.phase === "dying") for (let i = 0; i < 120 && s.phase === "dying"; i++) s.step();
      };
      const create = m.changePost;
      m.changePost = (...args) => {
        const alt = (window.moved = create(...args));
        const advance = alt.advance;
        alt.advance = (n) => {
          if (!advance(n)) return false;
          const again = alt.recording.tryAgain;
          alt.recording.tryAgain = (...args) => (window.alternate = again(...args));
          return true;
        };
        return alt;
      };
      m.tryAgain = (...args) => {
        const trial = (window.attempt = tryAgain(...args));
        const { step } = trial;
        trial.step = (input) => {
          for (let i = 0; i < (window.hurry ? 90 : 1) && trial.game.phase === "wave"; i++) step(input);
        };
        return trial;
      };
      return m;
    };
  });
  await p.click("#resume-road");
  await p.click("#btn-begin");
  await p.waitForSelector("#end-screen[open]");
  assert.equal(await p.evaluate(() => memory.first.won), false);
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-torment")), null);
  await p.evaluate(() => localStorage.setItem("grimpack-road-v1-vigil", "foreign tab"));
  await shot(p, touch ? "fall-phone" : "fall");
  return p;
}
async function returnToReview(p) {
  // A branch can be within a single frame of death. If the game
  // reaches the review screen before pause lands, leave it open.
  if (!(await p.isVisible("#menu"))) await p.keyboard.press("p");
  await p.waitForSelector("#rehearsal[open], #end-practice:visible");
  if (await p.isVisible("#rehearsal")) return;
  assert.equal(await p.locator("#rest-here, #abandon, [data-page=leave]").count(), 0);
  await p.click("#end-practice");
  await p.waitForSelector("#rehearsal[open]");
}
async function newPost(p, touch) {
  const spec = await p.evaluate(() => {
    const s = memory.scene(),
      t = s.towers[0];
    const spot = s.map.seats.find((o) => Math.hypot(o.x - t.x, o.y - t.y) > 120 && !s.towerError(t, o.x, o.y));
    return { x: t.x, y: t.y, next: [spot.x, spot.y], base: memory.first };
  });
  await p.click("#echo-move");
  await p.waitForSelector("#road-inspect.choosing[open]");
  const b = await p.locator("#road-inspect canvas").boundingBox();
  const pos = [b.x + (b.width * spec.next[0]) / 960, b.y + (b.height * spec.next[1]) / 640];
  if (touch) await p.touchscreen.tap(...pos);
  else await p.mouse.click(...pos);
  await p.click("#post-use");
  try {
    await p.waitForSelector("#rehearsal[open][data-altered]");
  } catch (error) {
    console.error(
      await p.evaluate(() => [
        document.querySelector("#echo-state").textContent,
        window.moved?.tick,
        window.moved?.until,
        document.querySelector("dialog[open]:last-of-type")?.id,
      ]),
    );
    await shot(p, "missing-post");
    throw error;
  }
  console.log(await p.innerText("#echo-summary"));
  await shot(p, touch ? "new-post-touch" : "new-post");
  const res = await p.evaluate(() => moved.recording.first);
  assert.ok(res.standing || res.ticks <= spec.base.ticks);
  assert.equal(res.standing, (await p.innerText("#echo-branch")) === "Take over here");
  await p.click("#echo-branch");
  await p.waitForSelector("#echo-ready:visible");
  const out = await p.evaluate(() => {
    const s = alternate.game,
      t = s.towers[0];
    return { post: [t.x, t.y], tick: s.tick, hp: Math.round(s.player.hp) };
  });
  assert.deepEqual(out.post, spec.next);
  if (res.standing) assert.equal(out.tick, spec.base.ticks);
  else assert.ok(out.tick < res.ticks);
  await p.click("#echo-ready");
  await p.waitForFunction((t) => alternate.game.tick > t, out.tick);
  if (!(await p.isVisible("#rehearsal"))) await returnToReview(p);
  await p.click("#echo-undo");
  await p.waitForSelector("#rehearsal[open]:not([data-altered])");
  assert.ok(await p.isHidden("#echo-undo"));
  assert.deepEqual(
    await p.evaluate(() => {
      const t = memory.scene().towers[0];
      return [t.x, t.y];
    }),
    [spec.x, spec.y],
  );
  assert.deepEqual(await p.evaluate(() => memory.first), spec.base);
  assert.equal(await p.evaluate(() => memory.previous.pilot), "knight");
}
async function check(p, touch) {
  const before = await storage(p);
  const initial = await p.locator("#end-stats").innerText();
  await p.click("#end-echo");
  await p.waitForSelector("#rehearsal[open]");
  assert.equal(await p.locator("#echo-summary>div").count(), 1);
  assert.ok(await p.locator("#echo-notches i").count());
  const clock = await p.inputValue("#echo-seek");
  await p.click("#echo-vision");
  await p.waitForSelector("#rehearsal[data-vision]");
  assert.match(await p.innerText("#echo-copy"), /red eye/i);
  assert.match(await p.innerText("#echo-event"), /tiles? off/i);
  const target = await p.inputValue("#echo-seek");
  await p.click("#echo-prev");
  assert.ok(Number(await p.inputValue("#echo-seek")) < Number(target));
  await p.click("#echo-next");
  assert.equal(await p.inputValue("#echo-seek"), target);
  await shot(p, touch ? "their-eyes-touch" : "their-eyes");
  await p.click("#echo-vision");
  assert.ok(!(await p.isVisible("#rehearsal[data-vision]")));
  await p.locator("#echo-seek").press("End");
  assert.equal(await p.inputValue("#echo-seek"), clock);
  await p.click("#echo-prev");
  const tick = Number(await p.inputValue("#echo-seek"));
  assert.ok(tick > 0);
  await shot(p, touch ? "moment-phone" : "moment");
  await p.click("#echo-branch");
  await p.waitForSelector("#echo-ready:visible");
  assert.equal(await p.evaluate(() => attempt.game.tick), tick);
  if (touch) await p.tap("#echo-ready");
  else await p.keyboard.press("ArrowDown");
  await p.waitForFunction((t) => attempt.game.tick > t, tick);
  if ((await p.isVisible("#btn-pause")) && !(await p.isVisible("#rehearsal"))) await returnToReview(p);
  await p.waitForSelector("#rehearsal[open]");
  await p.click("#echo-watch");
  await p.waitForSelector("#app[data-practice=watch]");
  await p.waitForFunction(() => attempt.game.tick > 15);
  assert.equal(await p.locator("#barrier-label").textContent(), "Take control");
  if (touch) await p.tap("#game");
  else await p.keyboard.press("b");
  await p.waitForSelector("#app[data-practice=play]");
  assert.equal(await p.evaluate(() => attempt.watching), false);
  await returnToReview(p);
  await p.click("#echo-restart");
  await p.waitForSelector("#app[data-practice=play]");
  await p.waitForFunction(() => !attempt.watching && attempt.game.tick > 1);
  await returnToReview(p);
  await p.evaluate(() => {
    window.hurry = true;
  });
  await p.click("#echo-watch");
  await p.waitForFunction(() => memory.previous?.pilot === "knight");
  await p.waitForSelector("#rehearsal[open]");
  assert.equal(await p.locator("#echo-summary>div").count(), 2);
  assert.equal(await p.evaluate(() => memory.previous.won), true);
  console.log(await p.locator("#echo-summary").innerText());
  await newPost(p, touch);
  for (const [width, height] of touch
    ? [
        [390, 844],
        [320, 568],
        [568, 320],
        [844, 390],
        [390, 844],
      ]
    : [
        [1230, 788],
        [768, 650],
      ]) {
    await p.setViewportSize({ width, height });
    const dims = await p
      .locator("#rehearsal")
      .evaluate((d) => [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight]);
    console.log(width, dims);
    assert.ok(dims[0] <= 1);
    await shot(p, "compare-" + width);
  }
  await p.click("#echo-close");
  assert.equal(await p.locator("#end-stats").innerText(), initial);
  await p.click("#end-echo");
  if (!touch) {
    await p.click("#echo-branch");
    await p.waitForSelector("#echo-ready");
    assert.equal(await p.evaluate(() => memory.first.ticks - attempt.game.tick), 240);
    await p.click("#echo-ready");
    await p.waitForFunction(() => memory.previous?.pilot === "self");
    await p.waitForSelector("#rehearsal[open]");
  }
  await p.keyboard.press("Escape");
  await p.waitForSelector("#rehearsal", { state: "hidden" });
  assert.equal(await storage(p), before);
  assert.equal(await p.locator("#end-stats").innerText(), initial);
  await p.click("#btn-title");
  assert.ok(await p.locator("#title-screen").isVisible());
  await p.close();
}
module.exports = { makePage, storage, shot, errors };
if (require.main === module) (async () => {
  const b = await pw[browser].launch();
  try {
    for (const touch of [false, true]) await check(await makePage(b, touch), touch);
    assert.deepEqual(errors, []);
    console.log(browser + " echo, rewind, handoff and save isolation passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
