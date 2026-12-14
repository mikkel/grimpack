/* Reach all three endings through the ordinary controller. A snapshot
   before the last battle lets the page play, record and reveal each. */
"use strict";
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs/promises");
const path = require("node:path");
const pw = require("playwright");
const E = require("../engine.js");
const P = require("./road/player.js");
const B = require("../road/bells.js");
const { revision } = require("./road/revision.js");
const store = process.env.BELL_WORK;
const engine = process.env.BROWSER || "chromium";
const folder = process.env.SHOTS;
async function shot(p, name) {
  if (!folder) return;
  await fs.mkdir(folder, { recursive: true });
  await p.screenshot({ path: path.join(folder, engine + "-bells-" + name + ".jpg"), quality: 93 });
}
function seal(path, seed = 100) {
  const s = E.create({ seed, difficulty: "vigil", campaign: true });
  const knight = P.create("double", path === "hand" ? "choir" : path);
  let opening, first;
  for (let night = 1; night <= 10; night++) {
    if (night > 1) {
      if (s.phase !== "road") return;
      if (night === 2) first = s.checkpoint();
      const choice = path === "hand" && night === 3 ? P.choose(s, "silence") : knight.choose(s);
      assert.ok(s.travel(choice.site.id, !!choice.called));
    }
    knight.build(s, (action, ...args) => {
      if (action !== "begin") assert.ok(s[action](...args));
    });
    if (night === 10) opening = s.checkpoint();
    assert.ok(s.begin());
    let input;
    while (s.phase === "wave" && s.tick < 9000) {
      if (s.tick % knight.interval === 0) input = knight.steer(s);
      s.step(input);
      input.dash = input.knell = false;
    }
  }
  if (s.phase !== "win") return;
  assert.equal(B.win(s), path);
  const stat = B.tally(s.road.track);
  assert.equal(stat.gifts + stat.rings, 7);
  return { path, opening, first, seed, ticks: s.tick, kills: s.kills, stolen: s.stats.stolen };
}
async function battles() {
  const file = store && path.join(store, "bells-" + revision().simulationSha256 + ".json");
  if (file) {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch {}
  }
  const rows = [];
  for (const name of Object.keys(B.endings)) {
    const winner = seal(name) || seal(name, 42) || seal(name, 75);
    assert.ok(winner, "No victory for " + name);
    console.log(winner.path, winner.seed, winner.ticks, winner.kills, winner.stolen);
    rows.push(winner);
  }
  if (file) await fs.writeFile(file, JSON.stringify(rows));
  return rows;
}
async function run(b, rows) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url() + " " + r.status());
  });
  p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 90000);
  const base = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html"));
  await p.goto(new URL("?mode=vigil&seed=100", base).href);
  async function resume(text) {
    await p.evaluate((data) => {
      localStorage.setItem("grimpack-settings", JSON.stringify({ muted: true, reduced: true, mapAnimation: false, packAnimation: false }));
      localStorage.setItem("grimpack-road-v1-vigil", data);
    }, text);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.click("#resume-road");
  }
  await resume(rows[0].first);
  await p.waitForSelector("#pilgrimage[open]");
  await p.click("#inspect-guard");
  await p.waitForSelector("#landmark .bell-tally");
  assert.match(await p.innerText("#landmark .bell-tally"), /The Full Choir/);
  await p.click("#muster-bell");
  assert.match(await p.innerText("#landmark .bell-tally"), /The Silent Road/);
  await shot(p, "muster");
  await p.click("#close-scout");
  await p.keyboard.press("c");
  await p.keyboard.press("h");
  await p.waitForSelector("#keep-toll");
  await p.click("#keep-toll");
  for (const early of [true, false]) {
    if (!early) await p.keyboard.press("b");
    await p.waitForFunction(
      (ring) => document.querySelector("#both-early")?.getAttribute("aria-pressed") === String(ring),
      early,
    );
    assert.ok(await p.isChecked("#keep-toll"));
    const names = await p.locator("#road-counsel b").allTextContents();
    assert.equal(names.length, 2);
    for (const word of names) assert.equal(/Ring early/.test(word), early);
    await shot(p, early ? "bound" : "free");
  }
  await p.keyboard.press("Escape");
  for (const row of rows) {
    const { path: key } = row;
    await resume(row.opening);
    await p.evaluate(() => {
      const log = RoadEcho.remember;
      RoadEcho.remember = (opening, s) => {
        const memory = log(opening, s),
          play = memory.step;
        const pilot = RoadPlayer.create("double");
        window.finalNight = s;
        let move;
        memory.step = () => {
          for (let i = 0; i < 100 && s.phase === "wave"; i++) {
            if (s.tick % pilot.interval === 0) move = pilot.steer(s);
            play(move);
            move.dash = move.knell = false;
          }
        };
        return memory;
      };
    });
    await p.click("#btn-begin");
    await p.waitForSelector("#end-screen[open]");
    assert.deepEqual(
      await p.evaluate(() => [finalNight.phase, finalNight.tick, finalNight.kills, finalNight.stats.stolen]),
      ["win", row.ticks, row.kills, row.stolen],
    );
    assert.equal(await p.innerText("#end-title"), B.endings[key].name);
    await p.locator("#end-art").evaluate((img) => img.decode());
    assert.equal(await p.getAttribute("#end-art", "src"), B.endings[key].image);
    assert.equal(await p.locator("#end-stats .inscription").textContent(), B.endings[key].line);
    await shot(p, key);
    await p.click("#btn-title");
  }
  const record = await p.evaluate(() => JSON.parse(localStorage.getItem("grimpack-records")).vigil);
  assert.equal(record.endings, 7);
  assert.equal(record.wins, 3);
  assert.equal(record.unbroken || 0, rows.filter((x) => !x.stolen).length);
  await p.click("#btn-records");
  await p.click("#last-pages summary");
  assert.equal(await p.locator("#last-pages img").count(), 3);
  assert.match(await p.innerText("#last-pages summary"), /3 of 3/);
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [568, 320],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height });
    await p.locator("#last-pages").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await p.waitForFunction(() =>
      [...document.querySelectorAll("#last-pages img")].every((img) => img.naturalWidth),
    );
    assert.ok(await p.locator("#menu").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await shot(p, "ledger" + width);
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const rows = await battles();
  const b = await pw[engine].launch();
  try {
    await run(b, rows);
    console.log(engine + " played all three endings and preserved their records");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
