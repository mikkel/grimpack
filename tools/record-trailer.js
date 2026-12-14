/* Record the actual game page in Chromium at game speed, including its
   controls, damage indicators, music and sound effects. Offline audio
   and a manual frame clock keep overdubs out of the capture. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { retrieve } = require("./road/reel.js");
const scenes = {
  thief: [255, 2, 6.5, 7],
  fork: [255, 3, 0, 9],
  abbot: [255, 5, 13.5, 11],
  ice: [255, 8, 14.5, 11],
  vesper: [255, 10, 25.5, 17],
};
const fps = 60,
  rate = 48000;
const root = path.resolve(__dirname, "..");

// Installed only in the recording tab. Do not put the renderer, combat
// engine or controller on different clocks. Run the real RAF callback.
function offlineClock({ rate, seconds, fork = false }) {
  localStorage.setItem("grimpack-settings", JSON.stringify({ packAnimation: fork }));
  const rawRAF = requestAnimationFrame.bind(window),
    rawNow = performance.now.bind(performance);
  const rawSet = window.setTimeout.bind(window),
    rawClear = window.clearTimeout.bind(window);
  let now = null,
    id = -1;
  const timers = new Map(),
    animations = new WeakMap(),
    callbacks = new Map();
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
    if (fork && now !== null) {
      callbacks.set(id--, fn);
      return id + 1;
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
    for (const [n, cb] of [...callbacks]) {
      callbacks.delete(n);
      cb(ms);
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
async function openScene({ seed, wave, seek, pre, seconds, fps, shot, fork }) {
  const { ctx, decoded, draw, rawRAF, rawSet } = window.offline;
  const byID = (id) => document.getElementById(id);
  const controller = RoadPlayer.create("double", "counsel");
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
  const verify = () => {
    const reference = shot.timeline[s.tick];
    if (
      !reference ||
      s.phase !== "wave" ||
      s.wave !== wave ||
      reference[1] !== Math.ceil(s.player.hp) ||
      reference[2] !== s.kills ||
      reference[3] !== s.enemies.length ||
      reference[4] !== s.ebolts.length ||
      reference[5] !== s.player.x ||
      reference[6] !== s.player.y ||
      reference[7] !== s.lights.map(Number).join("") ||
      reference[8] !== s.volley.launches
    )
      throw Error(
        "Playback drift " +
          JSON.stringify([
            s.phase,
            s.wave,
            s.tick,
            Math.ceil(s.player.hp),
            s.kills,
            s.enemies.length,
            s.ebolts.length,
            s.player.x,
            s.player.y,
            s.lights.map(Number).join(""),
            s.volley.launches,
            reference,
          ]),
      );
  };
  GrimEngine.create = (opts) => {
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
        )
          events.push([s.tick, data.name, Math.ceil(s.player.hp)]);
        opts.emit(type, data);
      },
    });
    if (s.seed !== seed || s.difficulty !== "torment" || s.horde !== "hunt" || !s.road)
      throw Error("Wrong seed, difficulty or pack");
    step = s.step;
    s.step = tick;
    return s;
  };
  // Let the title page restore the real dawn. Both local storage and
  // the accelerated clock belong only to this isolated browser context.
  await Promise.all(["Cinzel", "Source", "CinzelDecorative"].map((f) => document.fonts.load("700 24px " + f)));
  localStorage.setItem("grimpack-road-v1-torment", fork ? shot.dawn : shot.prepared);
  dispatchEvent(new Event("storage"));
  byID("resume-road").click();
  if (!s) throw Error("The recorded dawn could not be loaded");
  const start = performance.now();
  const banks = document.body.classList.contains("ashglass") ? 3 : 2;
  while (decoded.length < banks && performance.now() - start < 40000) await new Promise((ok) => rawSet(ok, 25));
  if (decoded.length !== banks) throw Error("Sound banks missing");
  await Promise.all(decoded);
  await new Promise((ok) => rawRAF(() => rawRAF(ok)));
  window.scout = s;
  live = seek === pre;
  const base = Math.round((seek - pre) * fps);
  if (fork) {
    if (!byID("pilgrimage").open || s.road.offers.length !== 2) throw Error("This is not a fork");
    const preview = s.road.offers[1 - shot.fork];
    if (!preview) throw Error("No alternate");
    byID("fork").children[1 - shot.fork].click();
    byID("roads").pauseAnimations();
  } else {
    byID("btn-begin").click();
    // These shots seek directly into combat, past the opening camera move.
    for (const motion of byID("stage").getAnimations()) motion.finish();
    verify();
    while (s.phase === "wave" && s.tick < base) tick();
    verify();
  }
  live = true;
  const preload = (src) => {
    const image = new Image();
    image.src = src;
    return image.decode();
  };
  await Promise.all(
    [
      "assets/road/" + shot.region + ".webp",
      "assets/road/sigils.webp",
      ...shot.actions.filter((a) => a[0] === "takeCard").flatMap((a) => a[4].map((id) => GRIM.CARD[id].art)),
    ].map(preload),
  );
  await new Promise((ok) => rawRAF(() => rawRAF(ok)));
  await document.fonts.ready;
  const card = shot.actions.find((a) => a[0] === "takeCard");
  const placement = shot.actions.find((a) => a[0] === "place" && a[4]);
  const atFork = (frame) => {
    // The same choices as the Double. The tap on the wrapper is a
    // physical pointer event from Playwright, so it gets pointer capture.
    const roads = byID("roads");
    if (frame <= 198) roads.setCurrentTime((frame + first) / fps);
    if (frame === 64) byID("fork").children[shot.fork].click();
    if (shot.called && frame === 109) byID("summon").click();
    if (frame === 145) byID("road-travel").click();
    if (frame === 205) {
      if (!byID("pack-modal").open || s.pack?.[card[1]]?.id !== card[2] || s.map.name !== shot.site)
        throw Error("The fork changed the draw");
    }
    if (frame === 377) {
      const button = byID("pack-cards").children[card[1]];
      if (!button || button.disabled) throw Error("Card didn't turn");
      button.click();
    }
    if (((frame >= 410 && frame <= 482) || frame === 495) && placement) {
      if (!s.hand.some((t) => t.type === placement[1])) throw Error("No tower in hand");
      const board = byID("game"),
        rect = board.getBoundingClientRect();
      const k = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (frame - 410) / 72));
      const clientX = rect.left + ((placement[2] + (510 - placement[2]) * k) * rect.width) / 960;
      const clientY = rect.top + ((placement[3] + (425 - placement[3]) * k) * rect.height) / 640;
      const opts = { clientX, clientY, pointerType: "mouse", bubbles: true };
      if (frame < 495) board.dispatchEvent(new PointerEvent("pointermove", opts));
      if (frame === 495) board.dispatchEvent(new MouseEvent("click", opts));
    }
    if (frame === 500 && (!placement || s.hand.length || !s.towers.some((t) => t.type === placement[1])))
      throw Error("Missed the new tower");
  };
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
      if (fork) atFork(frame - first);
      draw(clock());
      if (!fork) verify();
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
    // Enter the fork after the game’s own curtain has lifted.
    pre = key === "fork" ? 0.75 : Math.min(3, seek);
  const fork = key === "fork";
  const spec = { key, seed, wave, seek, seconds, pre, rate, fps, fork };
  const shot = retrieve(seed, wave)[wave - 1];
  if (!shot) throw Error("The Double did not reach " + wave + " on " + seed);
  if (fork) {
    const card = shot.actions.find((a) => a[0] === "takeCard");
    const post = shot.actions.find((a) => a[0] === "place" && a[4]);
    if (!card || !post || card[2] !== post[1])
      throw Error("Choose a fork where the first pack supplies the new tower");
  }
  if (!fork && shot.timeline.length <= Math.round((seek + seconds) * fps))
    throw Error("Short scene for " + key);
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
  await p.addInitScript(offlineClock, { rate, seconds: pre + seconds, fork });
  await p.addInitScript(() => {
    let make;
    Object.defineProperty(window, "GrimArena", { get: () => make, set: (create) => {
      make = (...args) => {
        const arena = create(...args);
        if (args[0].id === "game") window.castReady = arena.studyReady;
        return arena;
      };
    }});
  });
  await p.goto(options.url + "?seed=" + seed + "&mode=torment", { waitUntil: "networkidle", timeout: 90000 });
  await p.waitForFunction(() => window.RoadPlayer && !document.getElementById("title-screen").inert);
  await p.evaluate(async () => {
    await window.castReady;
    if (document.body.classList.contains("nave")) {
      if (document.getElementById("game").dataset.layers !== "live") throw Error("Missing Nanoodle layers");
      const {volume} = await import("./ashglass/living.mjs?v=25.1.0");
      await Promise.all([volume("walk-fine"), volume("idle-fine")]);
    }
  });
  const opening = await p.evaluate(openScene, { ...spec, shot });
  console.log(new Date().toISOString(), spec, opening);
  if (!fork)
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
      // A larger surface can reset the scroll position of the atlas.
      captureBeyondViewport: false,
    });
    const bytes = Buffer.from(img.data, "base64");
    assert.equal(bytes.readUInt32BE(16), 1440);
    assert.equal(bytes.readUInt32BE(20), 1080);
    fs.writeFileSync(path.join(dest, String(i).padStart(5, "0") + ".png"), bytes);
    if (fork && i === 210) {
      const box = await p.locator("#pack-svg").boundingBox();
      if (!box) throw Error("The wrapper is not visible");
      await p.mouse.click(box.x + 0.5 * box.width, box.y + 0.45 * box.height);
    }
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
