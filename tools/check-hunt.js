/* Exercise the public two-pack spectator with real typed controls, on
   desktop and mobile widths, without injecting any combat decisions. */
"use strict";
const assert = require("node:assert/strict");
const browser = process.env.BROWSER || "chromium";
const root = new URL(process.env.GAME_URL || "http://127.0.0.1:8000/");
const viewports = [
  [320, 568],
  [360, 760],
  [375, 667],
  [390, 844],
  [414, 896],
  [540, 720],
  [566, 756],
  [768, 1024],
  [568, 320],
  [640, 360],
  [667, 375],
  [844, 390],
  [915, 412],
  [1024, 540],
  [870, 655],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];

async function compareCampaigns() {
  const logs = { dual: { hunt: [], classic: [] }, solo: { hunt: [], classic: [] } };
  // Check the complete draft at each transition as well as the
  // outcome. The recorded kill must also reproduce in this browser.
  function capture(s, log) {
    if (s.phase === "wave" || log.length === s.wave) return;
    log.push({
      night: s.wave,
      tick: s.tick,
      hp: s.player.hp,
      hits: s.stats.hits,
      kills: s.kills,
      cause: s.stats.cause,
      lights: s.lights.join(""),
      ash: s.ashes,
      towers: s.towers.map((t) => [t.type, t.level, t.x, t.y]),
      cards: s.collection.map((c) => [c.id, c.rarityIdx]),
      taken: { ...s.stats.received },
    });
  }
  const { seed, difficulty } = race.games.hunt;
  const pair = GrimDuel.create(seed, difficulty);
  let ticks = 0;
  while (!pair.over()) {
    pair.step();
    for (const h of GrimDuel.sides) capture(pair.games[h], logs.dual[h]);
    if (++ticks > 100000) throw Error("Timed out");
    if (ticks % 800 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  for (const horde of GrimDuel.sides) {
    const s = GrimEngine.create({ seed, difficulty, horde });
    const controller = Tactician.create({ weights: ParticleKnight, recover: true });
    while (s.phase === "build") {
      controller.build(s);
      let cmd;
      while (s.phase === "wave") {
        if (s.tick >= 9600) throw Error("Timed out");
        if (s.tick % controller.interval === 0) cmd = controller.steer(s);
        s.step(cmd);
        cmd.dash = cmd.knell = false;
        if (s.tick % 1200 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      capture(s, logs.solo[horde]);
    }
  }
  return logs;
}

async function checkTrials(p) {
  const report = require("../docs/run-reports/v23-mobile.json");
  const { names } = require("../cathedral.js");
  const { rng } = require("../balance.js");
  const first = p.locator("#trial-list a").first();
  const totals = async (lineup) => {
    const expected = ["hunt", "classic"].map((key) => {
      const r = lineup[key];
      return [r.killed, r.lights, r.won, r.meanHits.toFixed(1)].map(String);
    });
    const got = await p
      .locator("#trial-totals tr")
      .evaluateAll((rows) => rows.map((r) => Array.from(r.querySelectorAll("td"), (e) => e.textContent)));
    assert.deepEqual(got, expected);
  };
  const base = new URL("hunt/?seed=19&horde=classic&mode=vigil#trials", root);
  await p.goto(base.href);
  await first.waitFor();
  await totals(report.primary);
  assert.equal(await p.innerText("#trial-page"), "1–4 of 320 seeds");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    const fit = await p.locator("#trials-window").evaluate((d) => {
      const width = d.clientWidth;
      return (
        d.scrollWidth <= width + 1 &&
        [...d.querySelectorAll("button,a,select")].every((el) => el.getBoundingClientRect().width >= 32)
      );
    });
    assert.ok(fit, "trials overflow " + width + "x" + height);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  for (const map of names) {
    await p.selectOption("#trial-map", map);
    await totals(report.byMap[map]);
    assert.equal(await p.innerText("#trial-page"), "1–4 of 80 seeds");
    assert.ok((await p.locator("#trial-list strong").allTextContents()).every((s) => s.startsWith(map)));
  }
  await p.selectOption("#trial-map", "");
  const seeds = () =>
    p
      .locator("#trial-list li a:first-of-type")
      .evaluateAll((links) => links.map((a) => +new URL(a.href).searchParams.get("seed")));
  const cases = report.records.hunt.map(([seed, done, hits], i) => {
    const other = report.records.classic[i];
    const fire = report.records.hunt[i][3] === "Last light";
    const rank = fire ? 2 : done < 10 ? (other[1] === 10 ? 4 : 3) : Number(other[1] < 10);
    return { seed, hits, diff: hits - other[2], rank };
  });
  const ranks = {
    hunt: (r) => r.hits,
    few: (r) => -r.hits,
    lead: (r) => r.diff,
    behind: (r) => -r.diff,
    fall: (r) => r.hits + r.rank * 10000,
    seed: (r) => -r.seed,
  };
  for (const [sort, value] of Object.entries(ranks)) {
    await p.selectOption("#trial-sort", sort);
    const order = cases
      .slice()
      .sort((a, b) => value(b) - value(a) || a.seed - b.seed)
      .map((r) => r.seed);
    assert.deepEqual(await seeds(), order.slice(0, 4));
  }
  await p.tap("#next-page");
  assert.equal(await p.innerText("#trial-page"), "5–8 of 320 seeds");
  await p.tap("#prev-page");
  assert.ok(await p.isDisabled("#prev-page"));
  const aim = new URL(await first.getAttribute("href"));
  const seed = +aim.searchParams.get("seed");
  const i = report.records.hunt.findIndex((r) => r[0] === seed);
  const night = String(report.spotlight[i]);
  assert.equal(aim.searchParams.get("night"), night);
  const manual = new URL(await p.locator("#trial-list li a:last-child").first().getAttribute("href"), root);
  assert.equal(manual.pathname, root.pathname);
  assert.deepEqual(Object.fromEntries(manual.searchParams), { mode: "torment", seed: String(seed) });
  await first.tap();
  await p.waitForFunction(() => location.hash === "");
  assert.equal(await p.inputValue("#seed"), String(seed));
  assert.equal(await p.inputValue("#mode"), "torment");
  assert.equal(await p.inputValue("#jump"), night);
  assert.equal(await p.getAttribute("#hunt", "aria-pressed"), "true");
  assert.equal(await p.textContent("#place"), names[Math.floor(rng(seed)() * names.length)]);
}

async function check(b) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  const errors = [];
  const movies = [],
    results = [];
  p.on("request", (r) => {
    if (r.url().includes("v23-mobile.json")) results.push(r.url());
    if (/\/hunt\/(duel\.(mp4|jpg)|small\.webm|sounds\.vtt|hex\.(mp4|webm|vtt|jpg))/.test(r.url()))
      movies.push(r.url());
  });
  p.setDefaultTimeout(90000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  // Observe both clocks. This is the only test hook, installed before
  // the factory is assigned. The deployed viewer exposes no live state.
  await p.addInitScript(() => {
    let duel;
    Object.defineProperty(window, "GrimDuel", {
      get: () => duel,
      set: (value) => {
        duel = {
          ...value,
          create(...args) {
            return (window.race = value.create(...args));
          },
        };
      },
    });
  });
  await p.goto(new URL("?journey=0",root).href);
  await p.waitForSelector("#title-screen:not([inert]) #btn-hunt");
  await p.tap("#btn-hunt");
  await p.waitForSelector('#toggle[aria-label="Play"]');
  assert.equal(await p.getAttribute("#hunt", "aria-pressed"), "true");
  assert.equal(await p.getAttribute("#classic", "aria-pressed"), "false");
  assert.equal(await p.getAttribute("#audio", "aria-pressed"), "false");
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height] of viewports) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => {
      const inline = matchMedia("(max-width: 560px) and (orientation: portrait)").matches;
      return !!document.querySelector(".intro #show-clip") === inline;
    });
    const fit = await p.evaluate(() => {
      const controls = [
        ...document.querySelectorAll(
          ".controls > *, .choices button,form input,form select,form button,#challenge,#step,#show-clip",
        ),
      ];
      const bad = controls.filter((el) => {
        const box = el.getBoundingClientRect();
        return box.left < -0.5 || box.right > innerWidth + 0.5 || box.width < 32 || box.height < 32;
      });
      if (innerWidth > innerHeight && innerHeight <= 544) {
        const field = document.querySelector(".field");
        if (field.getBoundingClientRect().bottom > innerHeight + 1) bad.push({ id: "watch field" });
      }
      const rows = [".controls", "form", ".choices", ".scene-info"];
      for (const row of rows) {
        const rects = [...document.querySelector(row).children].map((el) => el.getBoundingClientRect());
        for (let i = 1; i < rects.length; i++) {
          const a = rects[i - 1],
            b = rects[i];
          if (a.right > b.left + 1 && a.bottom > b.top + 1) bad.push({ id: row });
        }
      }
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, bad: bad.map((el) => el.id) };
    });
    assert.deepEqual(fit, { overflow: false, bad: [] }, width + "x" + height + " " + JSON.stringify(fit));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const read = () =>
    p.evaluate(() =>
      Object.values(race.games).map((s) => [
        s.horde,
        s.wave,
        s.tick,
        s.player.hp,
        s.stats.hits,
        s.kills,
        s.lights.join(""),
        s.towers.map((t) => [t.type, t.x, t.y, t.level]),
      ]),
    );
  const start = await read();
  const seed = await p.inputValue("#seed");
  assert.equal(start[0][2], 0);
  assert.deepEqual(movies, [], "the recording should stay unloaded");
  assert.deepEqual(results, [], "the study should stay unloaded");
  await p.tap("#browse");
  await p.waitForSelector("#trial-list a");
  await p.keyboard.press("ArrowRight");
  assert.deepEqual(await read(), start);
  await p.tap("#leave-trials");
  await p.waitForFunction(() => !location.hash);
  assert.deepEqual(movies, []);
  assert.equal(results.length, 1);
  await p.tap("#show-clip");
  await p.waitForSelector("#replay-window[open]");
  await p.waitForFunction(() => document.querySelector("#clip").currentTime > 0.12);
  assert.ok(movies.length);
  const recording = await p.evaluate(() => {
    const v = document.querySelector("#clip");
    v.textTracks[0].mode = "showing";
    v.currentTime = v.duration - 1.25;
    return [v.videoWidth, v.videoHeight, v.duration];
  });
  assert.equal(recording[0] * 1728, recording[1] * 1024);
  assert.ok(recording[2] > 4 && recording[2] < 21);
  await p.waitForFunction(() => {
    const v = document.querySelector("#clip");
    return !v.seeking && v.textTracks[0].cues?.length && v.currentTime >= v.duration - 0.9;
  });
  assert.ok(!movies.some((url) => url.includes("/hex.")));
  await p.tap("#one-hex");
  await p.waitForFunction(() => {
    const v = document.querySelector("#clip");
    return v.currentSrc.includes("/hex.") && v.currentTime > 0.12 && v.textTracks[0].cues?.length;
  });
  assert.ok(new URL(p.url()).hash === "#hex");
  assert.equal(await p.getAttribute("#one-hex", "aria-pressed"), "true");
  assert.match(await p.getAttribute("#clip-file", "href"), /hex\.mp4/);
  await p.evaluate(() => {
    const f = document.querySelector("#clip");
    f.pause();
    f.currentTime = 8;
  });
  await p.waitForFunction(() => document.querySelector("#clip-desc").textContent.includes("14 damage"));
  assert.ok(
    await p.evaluate(() => {
      const d = document.querySelector("#replay-window");
      const v = document.querySelector("#clip");
      return (
        d.scrollWidth <= d.clientWidth &&
        d.scrollHeight <= d.clientHeight + 1 &&
        v.textTracks[0].cues[0].text.includes("slow down") &&
        Math.abs(v.duration - 18) < 0.1
      );
    }),
  );
  await p.tap("#two-packs");
  await p.waitForFunction(() => {
    const v = document.querySelector("#clip");
    return (
      !v.currentSrc.includes("/hex.") && v.currentTime > 0.12 && v.textTracks[0].cues?.[0]?.text.includes("Grasp")
    );
  });
  await p.tap("#dismiss");
  await p.waitForFunction(() => document.querySelector("#clip").paused && !location.hash);
  assert.deepEqual(await read(), start);
  await p.tap("#toggle");
  await p.waitForFunction(() => race.games.hunt.tick > 110 && race.games.hunt.hunt.counts.forecasts > 0);
  await p.tap("#show-clip");
  const parked = await read();
  await p.waitForFunction(() => {
    const v = document.querySelector("#clip");
    return v.currentTime > 0.18 && v.currentTime < 4;
  });
  assert.deepEqual(await read(), parked);
  await p.keyboard.press("Escape");
  await p.waitForFunction((t) => race.games.hunt.tick > t, parked[0][2]);
  await p.tap("#toggle");
  const moment = await read();
  assert.equal(moment[0][2], moment[1][2]);
  for (const id of ["#vision", "#classic", "#hunt", "#vision"]) await p.tap(id);
  assert.deepEqual(await read(), moment);
  await p.tap("#step");
  const stepped = await read();
  assert.equal(stepped[0][2], moment[0][2] + 10);
  assert.equal(stepped[1][2], stepped[0][2]);
  assert.equal(await p.getAttribute("#toggle", "aria-label"), "Play");
  await p.keyboard.press("ArrowRight");
  assert.equal((await read())[0][2], moment[0][2] + 20);
  assert.match(await p.textContent("#clock"), /\.\d$/);
  for (let i = 0; i < 100 && (await p.isDisabled("#pin")); i++) await p.tap("#step");
  const forecast = await p.evaluate(() => ({ ...race.games.hunt.hunt.forecast }));
  await p.tap("#pin");
  await p.waitForFunction(() => document.querySelector("#place").textContent.endsWith(" px off"));
  const check = await p.evaluate(({ x, y }) => {
    const s = race.games.hunt;
    return { when: s.tick, error: Math.round(Math.hypot(s.player.x - x, s.player.y - y)) };
  }, forecast);
  assert.equal(check.when, forecast.at + 60);
  assert.equal(await p.innerText("#decision"), check.error + " px off target");
  assert.equal(await p.getAttribute("#toggle", "aria-label"), "Play");
  const stopped = await read();
  await p.tap("#pin");
  assert.deepEqual(await read(), stopped);
  assert.equal(await p.getAttribute("#pin", "aria-pressed"), "false");
  await p.tap("#audio");
  assert.equal(await p.getAttribute("#audio", "aria-pressed"), "true");
  await p.selectOption("#speed", "2");
  assert.equal(await p.getAttribute("#audio", "aria-pressed"), "false");
  await p.selectOption("#jump", "2");
  await p.waitForFunction(
    () => race.night === 2 && document.querySelector("#stage").getAttribute("aria-busy") === "false",
  );
  const second = await read();
  assert.equal(second[0][2], 0);
  await p.tap("#replay");
  await p.waitForFunction(
    () => race.night === 2 && document.querySelector("#stage").getAttribute("aria-busy") === "false",
  );
  assert.deepEqual(await read(), second);
  // Compare to two independently played controls. Do not assume the
  // underlying physics rounds identically across different browsers.
  const controls = await p.evaluate(() => {
    const rows = [];
    for (const horde of ["hunt", "classic"]) {
      const ctl = Tactician.create({ weights: ParticleKnight, recover: true });
      const s = GrimEngine.create({ seed: race.games.hunt.seed, difficulty: "torment", horde });
      ctl.build(s);
      let cmd;
      while (s.phase === "wave" && s.tick < 9600) {
        if (s.tick % ctl.interval === 0) cmd = ctl.steer(s);
        s.step(cmd);
        cmd.dash = cmd.knell = false;
      }
      if (s.phase === "build") ctl.build(s);
      rows.push([
        s.horde,
        s.wave,
        s.tick,
        s.player.hp,
        s.stats.hits,
        s.kills,
        s.lights.join(""),
        s.towers.map((t) => [t.type, t.x, t.y, t.level]),
      ]);
    }
    return rows;
  });
  assert.deepEqual(second, controls);
  if (process.env.FULL) {
    const { dual, solo } = await p.evaluate(compareCampaigns);
    assert.deepEqual(dual, solo);
    const take = require("../docs/run-reports/v23-duel.json");
    assert.equal(Number(seed), take.seed);
    const death = dual.hunt.at(-1),
      winner = dual.classic.at(-1);
    assert.deepEqual([death.night, death.tick, death.cause], take.result.death);
    assert.deepEqual([death.hits, winner.hits], take.hits);
    assert.ok(winner.night === 10 && !winner.cause);
    for (const [pack, log] of Object.entries(dual)) {
      const r = log.at(-1);
      assert.ok(r.cause || r.night === 10);
      console.log(browser, pack, seed, "matched", log.length, "nights ·", r.hits, "hits ·", r.cause || "won");
    }
    // A pack can finish before the other one. The night picker and
    // URL should always describe the selected camera after a seek.
    await p.selectOption("#jump", "10");
    await p.waitForFunction(() => document.querySelector("#stage").getAttribute("aria-busy") === "false");
    for (const pack of ["classic", "hunt"]) {
      await p.tap("#" + pack);
      const last = dual[pack].at(-1);
      assert.equal(await p.inputValue("#jump"), String(last.night));
      assert.equal(new URL(p.url()).searchParams.get("night") || "1", String(last.night));
      if (last.night < 10) {
        assert.equal(await p.innerText("#" + pack + "-state"), "Fallen");
        assert.ok((await p.textContent("#result")).includes(last.cause));
      }
    }
  }
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-records")), null);
  await p.fill("#seed", "4294967296");
  await p.tap("#match button");
  assert.equal(await p.evaluate(() => document.querySelector("#seed").validity.valid), false);
  await p.fill("#seed", "0");
  await p.selectOption("#mode", "vigil");
  await p.tap("#match button");
  await p.waitForFunction(() => race.games.hunt.seed === 0 && race.games.hunt.tick > 20);
  await p.tap("#toggle");
  await p.tap("#classic");
  const href = new URL(await p.locator("#challenge").evaluate((el) => el.href));
  assert.deepEqual(Object.fromEntries(href.searchParams), { seed: "0", mode: "vigil", horde: "classic" });
  await p.tap("#challenge");
  await p.waitForSelector("#title-screen:not([inert]) #btn-start:enabled");
  assert.equal(await p.textContent("#pack-name"), "Classic monsters");
  assert.match(await p.textContent("#diff-detail"), /seed 0$/);
  const watchURL = async () => new URL(await p.getAttribute("#btn-hunt", "href")).searchParams;
  const seeded = await watchURL();
  assert.equal(seeded.get("seed"), "0");
  assert.equal(seeded.get("mode"), "vigil");
  assert.equal(seeded.get("horde"), "classic");
  await p.evaluate(() =>
    localStorage.setItem(
      "grimpack-records",
      JSON.stringify({
        vigil: {
          attempts: 14,
          wins: 4,
          nights: 10,
          kills: 880,
          time: 363,
          lastSeed: 192,
          lastNight: 7,
          lastHorde: "classic",
          hunt: { runs: 3, wins: 1 },
          classic: { runs: 4, wins: 2 },
        },
      }),
    ),
  );
  await p.reload();
  await p.waitForSelector("#title-screen:not([inert]) #btn-start:enabled");
  await p.tap("#title-settings");
  await p.click("#tab-game");
  assert.ok(await p.isChecked("#setting-classic"));
  await p.uncheck("#setting-classic");
  assert.equal((await watchURL()).get("horde"), null);
  await p.tap("#resume");
  await p.tap("#btn-records");
  const ledger = await p.textContent("#menu-content");
  for (const part of ["4 wins in 14 runs", "Hunting pack · 1 of 3 won", "Classic pack · 2 of 4 won"])
    assert.ok(ledger.includes(part));
  const last = new URL(await p.getAttribute("#last-duel", "href"));
  assert.deepEqual(Object.fromEntries(last.searchParams), {
    v: require("../package.json").version,
    seed: "192",
    mode: "vigil",
    horde: "classic",
    night: "7",
  });
  await p.tap("#resume");
  await p.tap("#btn-start");
  assert.equal(await p.getAttribute("#app", "data-horde"), "hunt");
  await p.tap("#btn-book");
  assert.match(await p.textContent("#menu-content"), /trained against the ParticleGAN knight/);
  await checkTrials(p);
  for (const hash of ["hex", "duel"]) {
    await p.goto(new URL("hunt/?seed=" + (hash === "hex" ? 464361 : 464362) + "#" + hash, root).href);
    await p.waitForSelector("#replay-window[open]");
    const linked = await p.evaluate(async () => {
      const f = document.querySelector("#clip");
      const poster = new Image();
      poster.src = f.poster;
      await poster.decode();
      return [
        f.muted,
        f.paused,
        poster.naturalWidth,
        f.poster.split("/").pop().split("?")[0],
        race.games.hunt.tick,
      ];
    });
    assert.deepEqual(linked, [true, true, 640, hash + ".jpg", 0]);
    if (hash === "hex") {
      await p.tap("#inspect-cast");
      await p.waitForFunction(
        () =>
          window.race?.games.hunt.tick === 1142 &&
          document.querySelector("#stage").getAttribute("aria-busy") === "false",
      );
      assert.match(await p.innerText("#decision"), /65\.4°/);
      assert.equal(await p.getAttribute("#toggle", "aria-label"), "Play");
      assert.equal(new URL(p.url()).searchParams.get("tick"), "1142");
      const challenged = new URL(await p.locator("#challenge").evaluate((el) => el.href));
      assert.deepEqual(Object.fromEntries(challenged.searchParams), { seed: "464361", mode: "torment", journey:"0" });
      await p.tap("#pin");
      await p.waitForFunction(
        () =>
          window.race.games.hunt.tick === 1190 && document.querySelector("#place").textContent.endsWith(" px off"),
      );
      assert.equal(new URL(p.url()).searchParams.get("tick"), "1190");
      await p.tap("#step");
      await p.tap("#step");
      assert.equal(new URL(p.url()).searchParams.get("tick"), "1210");
      assert.equal(await p.evaluate(() => Math.ceil(race.games.hunt.player.hp)), 13);
    } else {
      await p.tap("#dismiss");
      await p.waitForFunction(() => !location.hash);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    browser,
    viewports.length,
    "layouts, 320 seed trials, split-screen recording, captions, pause, camera, audio, same-seed replay and Night 2 controls matched on",
    seed,
    "· both rulesets OK",
  );
}

(async () => {
  const b = await require("playwright")[browser].launch();
  try {
    await check(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
