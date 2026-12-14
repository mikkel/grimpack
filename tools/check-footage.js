/* Pause the encoded film inside each shot, follow its link with a real
   tap, and match the resulting browser fight to the recorder's clock. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scenes } = require("./record-trailer.js");
const { retrieve } = require("./road/reel.js");
const engine = process.env.BROWSER || "chromium";
const trailer = new URL("trailer/", process.env.GAME_URL || "http://127.0.0.1:8000/");
if (process.env.LITE) trailer.searchParams.set("lite", "1");

async function inspect(p, name, cut, start, row) {
  const [seed, night, seek, duration] = cut;
  const at = start + Math.floor(duration * 0.53);
  const workers = [];
  // Rendering the knight's strides is independent of replaying a dawn.
  p.on("worker", (w) => {
    if (!new URL(w.url()).pathname.endsWith("/ashglass/strides.mjs")) workers.push(w.url());
  });
  await p.addInitScript(() => {
    let run;
    Object.defineProperty(window, "RoadEncounter", {
      configurable: true,
      get: () => run,
      set: (f) => {
        run = (query, seed, mode, emit, enter, fork) =>
          f(query, seed, mode, emit, (attempt, ...args) => {
            window.held = attempt.game;
            enter(attempt, ...args);
          }, fork);
      },
    });
  });
  await p.goto(trailer.href);
  await p.waitForFunction(() => document.querySelector("video").readyState >= 1 && !!window.RoadFilm);
  await p.locator("video").evaluate(async (v, t) => {
    v.pause();
    const pending = new Promise((resolve) => v.addEventListener("seeked", () => resolve(), { once: true }));
    v.currentTime = t;
    await pending;
  }, at);
  await p.waitForFunction(
    (start) => +document.querySelector('[aria-current="time"]')?.dataset.start === start,
    start,
  );
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  const link = new URL(await p.locator(".take").evaluate((a) => a.href));
  const tick = Number(link.searchParams.get("tick"));
  const target = seek ? Math.round(60 * (seek + at - start)) : 0;
  assert.ok(Math.abs(tick - target) <= 2, "Wrong clock at " + at + " on " + link);
  assert.equal(link.searchParams.get("seed"), String(seed));
  assert.equal(link.searchParams.get(seek ? "take" : "cross"), String(night));
  await p.tap(".take");
  if (!seek) {
    await p.waitForSelector("#trial-go");
    assert.equal(p.url(),link.href);
    assert.equal(workers.length,0);
    await p.evaluate(()=>{
      const create=GrimEngine.create;
      GrimEngine.create=opts=>{
        const s=create(opts);
        if(opts.emit&&opts.checkpoint)window.held=s;
        return s;
      };
    });
    await p.tap("#trial-go");
    await p.waitForSelector("#pilgrimage[open]");
    assert.equal(await p.evaluate(()=>window.held.checkpoint()),row.dawn);
    assert.equal(await p.locator("#fork button").count(),2);
    if(process.env.SHOTS) {
      fs.mkdirSync(process.env.SHOTS,{recursive:true});
      await p.screenshot({path:path.join(process.env.SHOTS,engine+"-"+name+"-play.jpg"),quality:92});
    }
    await p.locator("#fork button").nth(1-row.fork).tap();
    await p.tap("#road-travel");
    await p.waitForSelector("#pack-modal[open]");
    assert.notEqual(await p.evaluate(()=>window.held.map.name),row.site);
    assert.equal(await p.evaluate(()=>localStorage.getItem("grimpack-road-v1-torment")),null);
    console.log(engine,name,"opened the other road on Night",night);
    return;
  }
  await p.waitForSelector("#echo-ready");
  assert.equal(p.url(), link.href);
  assert.equal(workers.length, 0, "An installed trailer should reuse its public dawn");
  const state = await p.evaluate(() => {
    const s = window.held;
    return [
      s.map.name,
      s.wave,
      s.seed,
      s.difficulty,
      [
        s.tick,
        Math.ceil(s.player.hp),
        s.kills,
        s.enemies.length,
        s.ebolts.length,
        s.player.x,
        s.player.y,
        s.lights.map(Number).join(""),
        s.volley.launches,
      ],
    ];
  });
  assert.deepEqual(state, [row.site, night, seed, "torment", row.timeline[tick]]);
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-torment")), null);
  if (process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.screenshot({ path: path.join(process.env.SHOTS, engine + "-" + name + "-play.jpg"), quality: 92 });
  }
  await p.tap("#echo-ready");
  await p.waitForFunction((t) => window.held.tick > t, tick);
  console.log(engine, name, "entered", row.site, "on tick", tick);
}

async function main() {
  const b = await require("playwright")[engine].launch();
  try {
    const wanted = new Set((process.env.TAKES || Object.keys(scenes).join(",")).split(","));
    const campaigns = new Map();
    for (const [name, [seed, n]] of Object.entries(scenes))
      if (wanted.has(name)) campaigns.set(seed, Math.max(campaigns.get(seed) || 0, n));
    assert.ok(campaigns.size, "No chapter selected");
    for (const [seed, n] of campaigns) campaigns.set(seed, retrieve(seed, n));
    let start = 0;
    for (const [name, cut] of Object.entries(scenes)) {
      const [seed, n, , seconds] = cut;
      if (wanted.has(name)) {
        const p = await b.newPage({ viewport: { width: 1130, height: 740 }, hasTouch: true });
        p.setDefaultTimeout(Number(process.env.PW_TIMEOUT) || 90000);
        const errors = [];
        p.on("pageerror", (e) => {
          console.error(e.stack);
          errors.push(e.message);
        });
        p.on("response", (r) => {
          if (r.status() >= 400) errors.push(r.status() + " " + r.url());
        });
        await inspect(p, name, cut, start, campaigns.get(seed)[n - 1]);
        assert.deepEqual(errors, []);
        await p.close();
      }
      start += seconds;
    }
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
