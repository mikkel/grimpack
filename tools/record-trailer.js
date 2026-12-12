/* Record the actual game page in Chromium at game speed, including its
   controls, damage indicators, music and sound effects. Offline audio
   and a manual frame clock keep overdubs out of the capture. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const scenes = {
  nave: [3010, 4, 9, 10],
  choir: [0, 5, 12.5, 10],
  cloister: [1, 9, 18.5, 12],
  bells: [100, 10, 25.25, 23],
};
const fps = 60,
  rate = 48000;
const root = path.resolve(__dirname, "..");

// Installed only in the recording tab. Do not put the renderer, combat
// engine or controller on different clocks. Run the real RAF callback.
function offlineClock({ rate, seconds }) {
  localStorage.setItem("grimpack-settings", JSON.stringify({ fast: true }));
  const rawRAF = requestAnimationFrame.bind(window),
    rawNow = performance.now.bind(performance);
  const rawSet = window.setTimeout.bind(window),
    rawClear = window.clearTimeout.bind(window);
  let now = null,
    id = -1;
  const timers = new Map(),
    animations = new WeakMap();
  const ctx = new OfflineAudioContext(2, Math.round(rate * (seconds + 0.1)), rate);
  const decoded = [];
  window.AudioContext = class {
    constructor() {
      return new Proxy(ctx, {
        get(target, k) {
          if (k === "state") return "running";
          if (k === "decodeAudioData")
            return (bytes) => {
              const task = ctx.decodeAudioData(bytes);
              decoded.push(task);
              return task;
            };
          const v = ctx[k];
          return typeof v === "function" ? v.bind(ctx) : v;
        },
      });
    }
  };
  window.requestAnimationFrame = (fn) => {
    if (fn.name === "frame") {
      window.gameFrame = fn;
      return 1;
    }
    return rawRAF(fn);
  };
  performance.now = () => now ?? rawNow();
  window.setTimeout = (fn, ms, ...args) => {
    if (now == null) return rawSet(fn, ms, ...args);
    const n = id--;
    timers.set(n, { due: now + ms, call: () => fn(...args) });
    return n;
  };
  window.clearTimeout = (n) => timers.delete(n) || rawClear(n);
  const draw = (ms) => {
    now = ms;
    for (const [n, item] of timers)
      if (item.due <= now) {
        timers.delete(n);
        item.call();
      }
    window.gameFrame(now);
    for (const item of document.getAnimations()) {
      if (!animations.has(item)) {
        animations.set(item, ms);
        item.pause();
      }
      item.currentTime = ms - animations.get(item);
    }
  };
  window.offline = { ctx, decoded, draw, rawRAF, rawSet };
}
async function openScene({ seed, wave, seek, pre, seconds, fps }) {
  const { ctx, decoded, draw, rawRAF, rawSet } = window.offline;
  const byID = (id) => document.getElementById(id);
  const controller = Tactician.create();
  let live = false,
    cmd = {},
    step,
    s;
  const events = [],
    factory = GrimEngine.create;
  const tick = () => {
    if (s.phase === "wave" && s.tick % controller.interval === 0) cmd = controller.steer(s);
    step(cmd);
    cmd.dash = cmd.knell = false;
  };
  GrimEngine.create = (opts) => {
    if (opts.seed !== seed || opts.difficulty !== "torment" || opts.horde !== "classic") throw Error("Wrong seed, difficulty or pack");
    s = factory({
      ...opts,
      emit: (type, data) => {
        if (!live) return;
        if (
          type === "cue" &&
          (!["shoot", "rise", "kill", "tower", "gate", "ash", "hex", "rush", "wind", "chant"].includes(
            data.name,
          ) ||
            data.boss)
        ) {
          events.push([s.tick, data.name, Math.ceil(s.player.hp)]);
        }
        opts.emit(type, data);
      },
    });
    step = s.step;
    // Earn every draft, tower and wound. No spawning or forcing items.
    for (let i = 1; i <= wave; i++) {
      controller.build(s, (action, ...args) => {
        if (i === wave && action === "begin") return;
        if (!s[action](...args)) throw Error("Illegal action " + action);
      });
      if (i === wave) break;
      while (s.phase === "wave" && s.tick < 9600) tick();
      if (s.phase !== "build") throw Error("Failed before scene " + i);
    }
    s.step = tick;
    return s;
  };
  await Promise.all(["Cinzel", "Source", "CinzelDecorative"].map((f) => document.fonts.load("700 24px " + f)));
  byID("btn-start").click();
  const start = performance.now();
  while (decoded.length < 2 && performance.now() - start < 40000) await new Promise((ok) => rawSet(ok, 25));
  if (decoded.length !== 2) throw Error("Sound banks missing");
  await Promise.all(decoded);
  await new Promise((ok) => rawRAF(() => rawRAF(ok)));
  window.scout = s;
  live = seek === pre;
  byID("btn-begin").click();
  if (s.wave !== wave || s.phase !== "wave") throw Error("Did not start");
  const base = Math.round((seek - pre) * fps);
  while (s.phase === "wave" && s.tick < base) tick();
  if (s.phase !== "wave") throw Error("Scene starts after combat");
  live = true;
  await new Promise((ok) => rawRAF(() => rawRAF(ok)));
  await document.fonts.ready;
  let frame = 0;
  const frames = Math.round(seconds * fps),
    first = Math.round(pre * fps);
  const clock = () => 1000 + (frame * 1000) / fps + (frame ? 0.002 : 0);
  draw(clock());
  const head = ctx.suspend(1 / fps),
    render = ctx.startRendering();
  await head;
  const signature = () => [
    s.phase,
    s.wave,
    s.tick,
    Math.ceil(s.player.hp),
    s.kills,
    byID("game").width,
    byID("night-caption").textContent,
  ];
  window.advance = async (n) => {
    for (let j = 0; j < n; j++) {
      frame++;
      draw(clock());
      if (s.phase === "wave" && s.tick !== base + frame)
        throw Error("Frame slip " + s.tick + " wanted " + (base + frame));
      if (s.phase === "over" || s.phase === "dying") throw Error("Player fell on tick " + s.tick);
      if (byID("end-screen").open || byID("dawn").open) throw Error("Scene entered a menu");
      const pending = ctx.suspend((frame + 1) / fps);
      await ctx.resume();
      await pending;
    }
    return signature();
  };
  await advance(first);
  window.finish = async () => {
    if (frame !== frames + first) throw Error("Incomplete clip");
    await ctx.resume();
    const snd = await render;
    const start = pre * snd.sampleRate,
      len = Math.round(seconds * snd.sampleRate);
    const stereo = (window.stereo = new Float32Array(len * 2));
    let peak = 0;
    for (let c = 0; c < 2; c++) {
      const channel = snd.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const val = channel[start + i];
        peak = Math.max(peak, Math.abs(val));
        stereo[2 * i + c] = val;
      }
    }
    return { peak, samples: stereo.length, events, final: signature() };
  };
  const { x, y, width, height } = byID("game").getBoundingClientRect();
  return { initial: signature(), x, y, width, height, map: s.map.name };
}
async function shoot(browser, key, options) {
  const [seed, wave, seek, duration] = scenes[key];
  const seconds = options.length || duration,
    pre = Math.min(3, seek);
  const spec = { key, seed, wave, seek, seconds, pre, rate, fps };
  const dest = path.join(options.out, key);
  fs.mkdirSync(dest, { recursive: true });
  const p = await browser.newPage({ viewport: { width: 1440, height: 1080 }, deviceScaleFactor: 1 });
  const cdp = await p.context().newCDPSession(p);
  const errors = [];
  p.on("pageerror", (error) => {
    errors.push(error);
    console.error(error.stack);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.addInitScript(offlineClock, { rate, seconds: pre + seconds });
  await p.goto(options.url + "?seed=" + seed + "&mode=torment&horde=classic", { waitUntil: "networkidle", timeout: 90000 });
  for (const file of ["bot.js", "tactician.js"]) await p.addScriptTag({ path: path.join(root, "tools", file) });
  const opening = await p.evaluate(openScene, spec);
  console.log(new Date().toISOString(), spec, opening);
  assert.deepEqual(
    [opening.x, opening.y, opening.width, opening.height, opening.initial[5]],
    [0, 60, 1440, 960, 1440],
  );
  const frames = seconds * fps,
    step = options.survey ? 30 : 1;
  for (let i = 0; i < frames; i += step) {
    const img = await cdp.send("Page.captureScreenshot", {
      format: "png",
      optimizeForSpeed: true,
      fromSurface: true,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 1440, height: 1080, scale: 1 },
    });
    const bytes = Buffer.from(img.data, "base64");
    assert.equal(bytes.readUInt32BE(16), 1440);
    assert.equal(bytes.readUInt32BE(20), 1080);
    fs.writeFileSync(path.join(dest, String(i).padStart(5, "0") + ".png"), bytes);
    const info = await p.evaluate((n) => advance(n), Math.min(frames - i, step));
    if (i % 120 === 0) console.log(new Date().toISOString(), key, i, frames, info);
  }
  const info = await p.evaluate(() => finish());
  assert.ok(info.peak > 0.025 && info.peak < 1, "Invalid audio level " + info.peak);
  fs.writeFileSync(
    path.join(dest, "take.json"),
    JSON.stringify({ ...spec, ...opening, ...info, errors }, null, 2),
  );
  const file = fs.openSync(path.join(dest, "stereo.f32"), "w");
  try {
    for (let i = 0; i < info.samples; i += 240000) {
      const chunk = await p.evaluate((i) => {
        let str = "";
        const bytes = new Uint8Array(stereo.slice(i, i + 240000).buffer);
        for (let j = 0; j < bytes.length; j += 16384) str += String.fromCharCode(...bytes.slice(j, j + 16384));
        return btoa(str);
      }, i);
      fs.writeSync(file, Buffer.from(chunk, "base64"));
    }
  } finally {
    fs.closeSync(file);
  }
  console.log(key, info.final, info.peak, info.events.length);
  assert.deepEqual(errors, []);
  await p.close();
}
async function main() {
  const { values, positionals } = parseArgs({
    options: {
      url: { type: "string", default: "http://127.0.0.1:8000/" },
      out: { type: "string", default: "runs/movie" },
      length: { type: "string" },
      survey: { type: "boolean", default: false },
    },
    allowPositionals: true,
  });
  const options = { ...values, length: Number(values.length) || 0 };
  const browser = await require("playwright").chromium.launch();
  try {
    for (const key of positionals.length ? positionals : Object.keys(scenes)) {
      if (!Object.hasOwn(scenes, key)) throw Error(key);
      await shoot(browser, key, options);
    }
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.stack);
    process.exitCode = 1;
  });
module.exports = { scenes, offlineClock };
