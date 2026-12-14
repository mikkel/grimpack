/* An independent rival gets only this seed, mode and horizon. Play a
   reader via the page controls, pass through a real save, and compare
   every reported result with the paired player study. */
"use strict";
const assert = require("node:assert/strict");
const pw = require("playwright");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const name = process.env.BROWSER || "chromium",
  shots = process.env.SHOTS;
const base = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
const errors = [];
// Two full clears, a comeback on points, and Vesper after an earlier rival defeat.
const games = [
  { seed: 6910010, mode: "vigil", outcomes: [1, 1, -1, -1, -1, -1, 0, -1, 1, -1], verdict: /won more nights/ },
  { seed: 6910011, mode: "vigil", outcomes: [0, -1, -1, 1, -1, 1, 1, 1, 1, 1], verdict: /beat the Double/ },
  { seed: 6910036, mode: "torment", outcomes: [-1, 1, -1, -1, 1, 1, 1], verdict: /outlived the Double/ },
];
const slot = (p) => p.evaluate(() => localStorage.getItem("grimpack-road-v1-" + live.difficulty));
const init = (p) =>
  p.waitForFunction(() => window.RoadRace && !document.getElementById("title-screen").hasAttribute("inert"));
async function shot(p, label) {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(shots, name + "-" + label + ".jpg"), quality: 90 });
}
async function sizes(p, label, where) {
  for (const [width, height] of [
    [1366, 820],
    [390, 844],
    [320, 568],
    [667, 375],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(([w, h]) => w === innerWidth && h === innerHeight, [width, height]);
    const bad = await p.evaluate(
      (where) =>
        [...document.querySelectorAll(where)]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            // The primary buttons have a 7 px ornamental diamond on either end.
            const edge = e.classList.contains("primary") ? 8 : 2;
            return (
              r.width > 0 && (r.x < -0.75 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + edge)
            );
          })
          .map((e) => e.id + ":" + [e.getBoundingClientRect().x, e.scrollWidth, e.clientWidth].join("/")),
      where,
    );
    assert.deepEqual(bad, [], JSON.stringify({ label, width, bad }));
    await shot(p, label + "-" + width);
  }
  await p.setViewportSize({ width: 1366, height: 820 });
}
async function open(p, address, again = false) {
  await p.goto(address.href, { waitUntil: "domcontentloaded" });
  await init(p);
  assert.equal(await p.locator("#pack-name").textContent(), "Race the Double");
  await p.evaluate(() => {
    const original = GrimEngine.create;
    GrimEngine.create = (opts) => {
      const s = original(opts);
      if (window.live || !opts.emit) return s;
      window.live = s;
      const step = s.step;
      const player = (window.reader = RoadPlayer.create("reader"));
      let cmd;
      s.step = (action) => {
        if (s.phase !== "wave") return step(action);
        for (let i = 0; i < 320 && s.phase === "wave"; i++) {
          if (s.tick % player.interval === 0) cmd = player.steer(s);
          step(cmd);
          cmd.dash = cmd.knell = false;
        }
      };
      return s;
    };
  });
  if (!again && address.searchParams.get("seed") === String(games[0].seed))
    await sizes(p, "title", "#btn-start,#diff-detail,#pack-name");
  await p.click(again ? "#resume-road" : "#btn-start");
  await p.waitForSelector("#pilgrimage[open]");
  await p.waitForFunction(() => window.live?.road);
}
async function play(p, n) {
  if (n > 1)
    await p.evaluate(() => {
      if (live.road.offers.length < 2) return;
      const plan = reader.choose(live);
      document.querySelectorAll("#fork button")[live.road.offers.indexOf(plan)].click();
    });
  await p.click("#road-travel");
  await p.waitForSelector(".gcard:enabled");
  const at = await p.evaluate(() => {
    let index;
    try {
      reader.build(live, (cmd, i) => {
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
    reader.build(live, (cmd, ...args) => {
      if (cmd !== "begin" && !live[cmd](...args)) throw Error("Failed " + cmd);
    });
    const button = document.querySelector("#btn-barrier");
    button.click();
    button.click();
  });
  await p.click("#btn-begin");
  await p.waitForSelector(n === 10 ? "#end-screen[open]" : "#pilgrimage[open]");
  assert.deepEqual(await p.evaluate(() => [live.wave, live.phase]), [n, n === 10 ? "win" : "road"]);
}
async function inspect(p, n, game) {
  const { seed, outcomes } = game,
    count = Math.min(n, outcomes.length);
  const saved = await slot(p);
  const trigger = n === 10 ? "#end-race" : "#race-open";
  await p.click(trigger);
  await p.waitForSelector("#race[open]");
  if (n > 0) {
    await p.waitForFunction(
      (n) =>
        document.querySelectorAll("#race-nights button").length === n ||
        !document.querySelector("#race-retry").hidden,
      count,
    );
    const mark = outcomes.slice(0, n);
    const values = await p.evaluate(() => [
      +document.querySelector("#race-you").textContent,
      +document.querySelector("#race-them").textContent,
      [...document.querySelectorAll("#race-nights button")].map((b) => b.dataset.won),
    ]);
    console.log(n, values.join(" "), await p.innerText("#race-state"));
    assert.deepEqual(values, [
      mark.filter((v) => v === 1).length,
      mark.filter((v) => v === -1).length,
      mark.map((v) => (v === 1 ? "you" : v === -1 ? "double" : "tie")),
    ]);
    if (n < 10) assert.equal(await p.locator("#rival-line>g:first-of-type>path").count(), count);
    await p.click('#race-nights button[data-night="' + count + '"]');
    const url = new URL(await p.getAttribute("#race-watch", "href"));
    assert.equal(url.searchParams.get("seed"), String(seed));
    assert.equal(url.searchParams.get("mode"), game.mode);
    assert.equal(url.searchParams.get("night"), String(count));
    assert.equal(url.searchParams.get("way"), null);
  } else {
    assert.equal(await p.locator("#race-nights button").count(), 0);
    assert.ok(await p.isVisible("#race-before"));
  }
  if (game === games[0] && [0, 2, 10].includes(n))
    await sizes(
      p,
      "score" + n,
      "#race,#race-title,#race-mode,#race-state,#race-you,#race-them,#race-gold,#race-pale,#race-nights,#race-reason,#race-rules,#race-back",
    );
  if (n === 2 && game === games[0]) {
    assert.match(await p.innerText("#race-gold"), /Drowned Parish/);
    assert.match(await p.innerText("#race-pale"), /Bell Kiln/);
    await p.click("#race-nights button:first-child");
    assert.match(await p.innerText("#race-reason"), /1\.1 s faster/);
    await p.keyboard.press("b");
    await p.keyboard.press("g");
    assert.equal(await p.locator("#menu[open]").count(), 0);
  }
  if (n === 10) {
    assert.match(await p.innerText("#race-state"), game.verdict);
    if (game !== games[0]) await shot(p, "result-" + seed);
  }
  if (n >= count && count < 10 && outcomes.length === count) {
    assert.match(await p.innerText("#race-pale"), /Fell here/);
    if (n < 10) assert.match(await p.innerText("#race-state"), /fell on Night 7/);
  }
  if (n === 10 && game === games[0]) {
    await p.click('[data-night="7"]');
    assert.match(await p.innerText("#race-reason"), /even night/i);
  }
  await p.keyboard.press("Escape");
  await p.waitForSelector("#race[open]", { state: "detached" });
  assert.equal(await slot(p), saved, "race changed the active checkpoint");
}
async function run(b, game) {
  const { seed, mode, outcomes } = game;
  const address = new URL("?" + new URLSearchParams({ seed, mode, race: 1 }), base);
  console.log("Seed", seed, mode);
  const p = await b.newPage({ viewport: { width: 1366, height: 820 }, hasTouch: true });
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 90000);
  p.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await p.addInitScript((fallback) => {
    if (!localStorage.getItem("grimpack-settings"))
      localStorage.setItem("grimpack-settings", JSON.stringify({ mapAnimation: false, packAnimation: false, muted: true, reduced: true }));
    window.sent = [];
    if (fallback) window.Worker = undefined;
    else
      window.Worker = class extends Worker {
        constructor(url, ...opts) {
          super(url, ...opts);
          this.race = String(url).includes("run-race.js");
        }
        postMessage(value, ...extra) {
          if (this.race) window.sent.push(value);
          return super.postMessage(value, ...extra);
        }
      };
  }, !!process.env.NO_WORKER);
  await open(p, address);
  await inspect(p, 0, game);
  for (let n = 1; n <= 10; n++) {
    await play(p, n);
    await inspect(p, n, game);
    if (game === games[0] && (n === 2 || n === 8))
      await sizes(p, "map" + n, "#race-open,#road-side,#road-footer,#road-actions,#read-stone,#road-last");
    if (n === 2) {
      const saved = await slot(p);
      await open(p, address, true);
      await inspect(p, n, game);
      assert.deepEqual(JSON.parse(await slot(p)), JSON.parse(saved));
    }
    if (n === 3 && process.env.SMOKE) break;
  }
  const sent = await p.evaluate(() => window.sent);
  if (address.protocol !== "file:" && !process.env.NO_WORKER) {
    assert.ok(sent.length);
    for (const msg of sent) assert.deepEqual(Object.keys(msg).sort(), ["mode", "seed", "through"]);
    assert.equal(sent.at(-1).through, process.env.SMOKE ? 3 : outcomes.length);
  } else assert.equal(sent.length, 0);
  if (!process.env.SMOKE) {
    assert.equal(await slot(p), null);
    await shot(p, "final-" + seed);
    await p.click("#btn-title");
    await p.click("#title-settings");
    await p.click("#tab-game");
    assert.ok(await p.isChecked("#setting-race"));
    await p.uncheck("#setting-race");
    await p.click("#close-menu");
    assert.equal(await p.locator("#pack-name").textContent(), "The Bell Road");
    await p.click("#btn-guide");
    await p.click("#challenge-list summary");
    await p.click("#offer-race");
    assert.equal(await p.locator("#pack-name").textContent(), "Race the Double");
  }
  await p.close();
  assert.deepEqual(errors, []);
  console.log("Scores and independent roads verified", name);
}
async function posthumous(b) {
  const echo = require("./check-echo.js");
  const p = await echo.makePage(b, true);
  const saved = await echo.storage(p);
  assert.equal(await p.locator("#end-race").textContent(), "Compare with the Double");
  await p.click("#end-race");
  await p.waitForSelector('#race-nights button[data-won="double"]');
  assert.match(await p.innerText("#race-state"), /You fell on Night 1/);
  assert.match(await p.innerText("#race-reason"), /Only survivor/);
  assert.match(await p.innerText("#race-gold"), /Fell here/);
  assert.equal(await p.locator("#race-nights button").count(), 1);
  await shot(p, "posthumous");
  await p.click("#race-back");
  assert.equal(await echo.storage(p), saved, "post-run race wrote to storage");
  assert.deepEqual(echo.errors, []);
  await p.close();
  console.log("Post-run comparison verified", name);
}
(async () => {
  const b = await pw[name].launch();
  try {
    for (const game of process.env.FINALS ? games : games.slice(0, 1)) await run(b, game);
    if (!process.env.SMOKE) await posthumous(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
