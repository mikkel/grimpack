/* A portrait cut from two real Torment campaigns, synchronized at dawn.
   Use the shipped arenas, controller, sound banks and score. No saved state,
   forced hits, scripted turns or extra attacks. Only the top game is audible.
   Run with a local game server and FFmpeg. See docs/HUNT.md. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { spawnSync } = require("node:child_process");
const { offlineClock } = require("./record-trailer.js");
const { chromium } = require("playwright");
const fps = 30,
  rate = 48000;
const { values: args } = parseArgs({
  options: {
    url: { type: "string", default: "http://127.0.0.1:8000/" },
    out: { type: "string", default: "runs/duel" },
    seed: { type: "string" },
    survey: { type: "boolean" },
    proof: { type: "boolean" },
    hex: { type: "boolean" },
  },
});

async function survey(seed) {
  const pair = GrimDuel.create(seed, "torment");
  const { hunt, classic } = pair.games;
  let fall = null;
  const steps = [];
  for (let i = 0; !pair.over(); i++) {
    const { wave, phase, player } = hunt;
    const { x, y } = player;
    pair.step();
    if (wave !== hunt.wave) steps.length = 0;
    if (phase === "wave") steps.push(Math.hypot(player.x - x, player.y - y));
    if (hunt.phase === "dying" && !fall)
      fall = {
        night: hunt.wave,
        tick: hunt.tick,
        cause: hunt.stats.cause,
        other: classic.phase,
        health: Math.ceil(classic.player.hp),
        // Record actual movement in the last 7.5 seconds of the
        // encounter. A stuck test player would make a poor example.
        ticks: Math.min(450, steps.length),
        moving: steps.slice(-450).filter((d) => d > 1).length,
        distance: Math.round(steps.slice(-450).reduce((a, b) => a + b, 0)),
        tactics: { ...hunt.hunt.counts },
      };
    if (i > 100000) throw Error("Unresolved fight");
    if (i % 800 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  return {
    seed,
    map: hunt.map.name,
    fall,
    hunt: hunt.phase,
    classic: classic.phase,
    hits: [hunt.stats.hits, classic.stats.hits],
  };
}

async function stage({ seed, night, start, end, fps, rate }) {
  const { ctx, decoded, rawSet } = window.offline;
  const cv = (width = 960, height = 640) => Object.assign(document.createElement("canvas"), { width, height });
  const film = cv(1024, 1728),
    g = film.getContext("2d", { alpha: false });
  const settings = { muted: false, reduced: false, subdued: false, music: 0.52, effects: 0.64 };
  const ui = { mouse: { inside: false }, fps, scout: true },
    arenas = {},
    views = {},
    missing = [];
  const audio = GrimAudio(settings, { deferSamples: true });
  audio.open();
  audio.preload();
  for (const h of GrimDuel.sides) {
    const v = (views[h] = cv());
    const a = (arenas[h] = GrimArena(v, settings, (event) => missing.push(event.target.src)));
    a.prepare();
  }
  const title = new Image();
  title.src = "assets/title-art.jpg";
  await Promise.all([
    title.decode(),
    ...["Cinzel", "Decor", "Source"].map((f) => document.fonts.load("700 32px " + f)),
  ]);
  const now = performance.now();
  while (decoded.length < 2 && performance.now() < now + 40000) await new Promise((r) => rawSet(r, 20));
  if (decoded.length !== 2) throw Error("Missing samples");
  await Promise.all(decoded);
  const cues = [];
  let onAir = false,
    death = null;
  const duel = GrimDuel.create(seed, "torment", (h, type, data, s) => {
    if (!onAir || !s) return;
    if (h === "hunt") {
      if (type === "cue") {
        audio.cue(data);
        if (
          frame >= start &&
          [
            "reach",
            "sever",
            "claw",
            "knell",
            "dash",
            "hurt",
            "ward",
            "death",
            "fall",
            "snatch",
            "stolen",
          ].includes(data.name)
        )
          cues.push([Math.round((1000 * (frame - start)) / 60), data.name]);
      }
      if (type === "sound") audio.cue({ name: data });
    }
    if (!["sound", "banner", "log"].includes(type)) arenas[h].event(type, data, s);
  });
  const { hunt, classic } = duel.games;
  // Every callout after the introduction needs a live event in the
  // recorded fight. Never infer an order from how a hit turned out.
  const explanations = {
    eye: "The eye marks the pack’s one-second prediction.",
    pincer: "Copper fangs mark a hunter breaking away to flank.",
    seals: "A flanker moves to cut off an open escape route.",
    screens: "Gold fangs mark a hunter guarding the flame thief.",
    ambushes: "The pack chose a new breach to ambush the knight.",
    reads: "A hunter aimed for a familiar sidestep.",
    delayed: "One attacker waited for another to commit.",
    cuts: "A hunter adjusted its aim before the line locked.",
    pursuit: "The pack gave chase after a burst of speed.",
  };
  const notes = [{ at: 0, event: "eye", text: explanations.eye }];
  let lastNote = start;
  const lead = Math.max(0, start - 90);
  for (let i = 0; duel.night < night || hunt.tick < lead; i++) {
    if (i > 100000 || duel.over()) throw Error("Unreachable scene");
    duel.step();
    if (i % 1200 === 0) await new Promise((r) => rawSet(r, 0));
  }
  if (hunt.phase !== "wave" || classic.phase !== "wave" || hunt.tick !== classic.tick)
    throw Error("Night mismatch");
  onAir = true;
  let frame = lead;
  audio.sync(hunt, false);
  const stop = ctx.suspend(1 / 60),
    render = ctx.startRendering();
  await stop;
  async function tick() {
    const previous = hunt.phase;
    const reads = hunt.hunt.counts.reads;
    if (duel.night === night) duel.step();
    frame++;
    if (duel.night !== night) throw Error("Clip crossed dawn");
    if (hunt.phase === "dying" && !death) death = [hunt.wave, hunt.tick, hunt.stats.cause];
    if (previous !== hunt.phase) audio.sync(hunt, false);
    if (hunt.phase === "wave") {
      if (hunt.tick !== frame) throw Error("Lost a simulation tick");
      const trace = hunt.hunt.trace;
      if (frame - lastNote >= 186 && frame <= end - 375 && trace?.tick === frame - 1) {
        const event = hunt.hunt.counts.reads > reads ? "reads" : trace.key;
        const visible = trace.id == null || hunt.enemies.some((e) => e.id === trace.id && !e.hiddenNow && !e.dead);
        if (visible && explanations[event] && !notes.some((n) => n.event === event)) {
          notes.push({ at: Math.round((1000 * (frame - start)) / 60), event, text: explanations[event] });
          lastNote = frame;
        }
      }
      audio.tick(hunt, 0);
    }
    for (const a of Object.values(arenas)) a.tick(1 / 60);
    const next = ctx.suspend((frame - lead + 1) / 60);
    await ctx.resume();
    await next;
  }
  const wax = "#ffc780",
    pale = "#faebd5",
    ash = "#d0bda6";
  function text(str, x, y, font, color = pale, align = "left") {
    g.font = "700 " + font;
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(str, x, y);
  }
  const decor = cv(film.width, film.height),
    back = decor.getContext("2d");
  function panel(h, y) {
    const s = duel.games[h],
      p = s.player,
      dead = s.phase === "over" || (s.phase === "dying" && s.dying.t >= 1.65);
    const count = s.lights.filter(Boolean).length;
    const label = h === "hunt" ? "Hunting pack" : "Classic pack";
    const ink = h === "hunt" ? wax : pale;
    text(label, 32, y + 36, "36px Cinzel", ink);
    text(
      Math.ceil(p.hp) +
        " HP   ·   " +
        count +
        (count === 1 ? " fire" : " fires") +
        "   ·   " +
        s.stats.hits +
        (s.stats.hits === 1 ? " hit" : " hits"),
      992,
      y + 35,
      "31px Source",
      pale,
      "right",
    );
    g.fillStyle = "#412521";
    g.fillRect(32, y + 55, 960, 8);
    const meter = g.createLinearGradient(32, 0, 992, 0);
    meter.addColorStop(0, "#832d1f");
    meter.addColorStop(0.8, "#eb6444");
    meter.addColorStop(1, wax);
    g.fillStyle = meter;
    g.fillRect(32, y + 55, Math.max(0, (960 * p.hp) / p.maxHp), 8);
    const t = y + 65;
    arenas[h].render(s, { ...ui, scout: h === "hunt" && s.phase === "wave" });
    g.drawImage(views[h], 32, t);
    g.lineWidth = 1;
    g.strokeStyle = "#946443";
    g.strokeRect(31.5, t - 0.5, 961, 641);
    for (const x of [32, 992])
      for (const v of [t, t + 640]) {
        g.fillStyle = ink;
        g.fillRect(x, v, x === 32 ? 20 : -20, v === t ? 3 : -3);
        g.fillRect(x, v, x === 32 ? 3 : -3, v === t ? 20 : -20);
      }
    if (dead || s.phase === "build" || s.phase === "win") {
      g.fillStyle = "rgba(13,8,6,.85)";
      g.fillRect(33, t + 455, 958, 112);
      text(dead ? "The knight fell" : "The knight survived", 512, t + 502, "38px Cinzel", ink, "center");
      text(
        dead ? "Defeated by " + s.stats.cause : "Night " + s.wave + " cleared",
        512,
        t + 545,
        "30px Source",
        pale,
        "center",
      );
    }
  }
  window.beginCut = async () => {
    if (missing.length) throw Error(missing.join(","));
    g.fillStyle = "#0f0b09";
    g.fillRect(0, 0, 1024, 1728);
    g.globalAlpha = 0.3;
    g.drawImage(title, 0, -175, 1024, (1024 * title.height) / title.width);
    g.globalAlpha = 1;
    const shade = g.createLinearGradient(0, 0, 0, 320);
    shade.addColorStop(0, "#0d090742");
    shade.addColorStop(1, "#0d0907");
    g.fillStyle = shade;
    g.fillRect(0, 0, 1024, 512);
    text("Grimpack", 32, 65, "50px Decor", wax);
    text("The ParticleGAN knight", 32, 117, "35px Cinzel");
    text("Torment  ·  Night " + night, 992, 61, "32px Cinzel", wax, "right");
    text("#" + seed + "   ·   " + hunt.map.name, 992, 110, "29px Source", pale, "right");
    g.fillStyle = "#64442b";
    g.fillRect(32, 139, 960, 1);
    g.strokeStyle = wax;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(36, 1670);
    g.quadraticCurveTo(59, 1644, 82, 1670);
    g.quadraticCurveTo(59, 1696, 36, 1670);
    g.stroke();
    g.fillStyle = wax;
    g.beginPath();
    g.ellipse(59, 1670, 4, 10, 0, 0, Math.PI * 2);
    g.fill();
    back.drawImage(film, 0, 0);
    while (frame < start) await tick();
  };
  window.shot = async (n) => {
    while (frame < n) await tick();
    g.drawImage(decor, 0, 0);
    panel("hunt", 160);
    panel("classic", 898);
    const note = notes.at(-1);
    text(note.text, 102, 1680, "30px Source", note.event === "eye" ? ash : wax);
    if (g.measureText(note.text).width > 890) throw Error("Callout overflows the recording");
    if (death && frame - death[1] >= 100) {
      g.fillStyle = "#0d0907";
      g.fillRect(0, 1624, film.width, 104);
      text(
        "Against the classic pack, the knight survived all ten nights.",
        512,
        1680,
        "30px Source",
        wax,
        "center",
      );
    }
    return film.toDataURL("image/jpeg", 0.965).split(",")[1];
  };
  window.closeCut = async () => {
    while (frame < end) await tick();
    await ctx.resume();
    const buf = await render,
      n = ((end - start) * rate) / 60,
      k = ((start - lead) * rate) / 60;
    const samples = new Float32Array(2 * n);
    let peak = 0;
    for (let c = 0; c < 2; c++) {
      const signal = buf.getChannelData(c);
      for (let i = 0; i < n; i++) {
        samples[2 * i + c] = signal[k + i];
        peak = Math.max(peak, Math.abs(signal[k + i]));
      }
    }
    const data = new Uint8Array(samples.buffer);
    window.audioSlice = (start) => btoa(String.fromCharCode(...data.subarray(start, start + 32768)));
    return {
      cues,
      notes,
      death,
      peak,
      bytes: data.length,
      frames: ((end - start) * fps) / 60,
      other: classic.phase,
    };
  };
}

function encode(out, seconds, name = "duel", stem = "small") {
  // Keep a painted frame visible while a shared link is waiting for
  // permission to play or the visitor prefers reduced motion.
  const poster = spawnSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-y",
      "-i",
      name === "hex" ? "0110.jpg" : "0306.jpg",
      "-vf",
      "scale=640:1080",
      "-q:v",
      "3",
      "-frames:v",
      "1",
      name + ".jpg",
    ],
    { cwd: out, stdio: "inherit" },
  );
  if (poster.error) throw poster.error;
  assert.equal(poster.status, 0);
  for (const small of [false, true]) {
    const filter =
      (small ? "scale=640:1080:" : "scale=") + "in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p";
    const encode = small
      ? [
          "-c:v",
          "libvpx-vp9",
          "-crf",
          "38",
          "-b:v",
          "0",
          "-deadline",
          "good",
          "-cpu-used",
          "4",
          "-row-mt",
          "1",
          "-c:a",
          "libopus",
          "-b:a",
          "96k",
          stem + ".webm",
        ]
      : [
          "-c:v",
          "libx264",
          "-crf",
          "25",
          "-preset",
          "medium",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          "-movflags",
          "+faststart",
          name + ".mp4",
        ];
    const job = spawnSync(
      "ffmpeg",
      [
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-threads",
        "2",
        "-framerate",
        String(fps),
        "-i",
        "%04d.jpg",
        "-f",
        "f32le",
        "-ar",
        String(rate),
        "-ac",
        "2",
        "-i",
        "sound.f32",
        "-filter_threads",
        "2",
        "-vf",
        filter,
        "-t",
        String(seconds),
        "-af",
        "afade=t=in:st=0:d=0.14,afade=t=out:st=" + (seconds - 0.6) + ":d=0.6",
        "-threads",
        "3",
        "-color_primaries",
        "bt709",
        "-colorspace",
        "bt709",
        "-color_trc",
        "bt709",
        ...encode,
      ],
      { cwd: out, stdio: "inherit" },
    );
    if (job.error) throw job.error;
    assert.equal(job.status, 0);
  }
}

async function run() {
  const b = await chromium.launch();
  try {
    const out = path.resolve(args.out);
    const url = new URL("hunt/index.html", args.url);
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(120000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto(url.href, { waitUntil: "networkidle" });
    if (args.hex) {
      const render = require("./record-hex");
      await render(p, out, args.proof, encode);
      assert.deepEqual(errors, []);
      return;
    }
    const seed = Number(args.seed ?? (await p.inputValue("#seed")));
    const r = await p.evaluate(survey, seed);
    console.log(r);
    if (args.survey) return;
    assert.ok(
      r.fall && r.fall.cause !== "Last light" && r.classic === "win" && r.fall.other === "wave",
      "Choose a direct defeat while Classic survives",
    );
    assert.ok(r.fall.distance > 370 && r.fall.moving > 95, "Choose a fight with a mobile knight");
    const { night, tick } = r.fall;
    const start = Math.max(0, Math.floor(tick / 60) - 15) * 60;
    const end = (Math.ceil(tick / 60) + 4) * 60;
    const clip = { seed, night, start, end, rate, fps };
    const seconds = (end - start) / 60;
    fs.mkdirSync(out, { recursive: true });
    await p.addInitScript(offlineClock, { rate, seconds: seconds + 2 });
    await p.reload({ waitUntil: "networkidle" });
    await p.evaluate(stage, clip);
    await p.waitForLoadState("networkidle");
    await p.evaluate(() => beginCut());
    const step = args.proof ? 30 : 60 / fps;
    for (let t = start; t < end; t += step) {
      const image = await p.evaluate((n) => shot(n), t);
      const i = String((t - start) / step).padStart(4, "0");
      fs.writeFileSync(path.join(out, i + ".jpg"), Buffer.from(image, "base64"));
    }
    const result = await p.evaluate(() => closeCut());
    console.log({ ...result, cues: result.cues.length });
    assert.deepEqual(errors, []);
    assert.deepEqual(result.death, [night, tick, r.fall.cause]);
    assert.equal(result.frames, seconds * fps);
    assert.equal(result.bytes, rate * seconds * 8);
    assert.ok(result.peak > 0.01 && Number.isFinite(result.peak));
    const pcm = Buffer.alloc(result.bytes);
    for (let i = 0; i < pcm.length; i += 32768)
      Buffer.from(await p.evaluate((k) => audioSlice(k), i), "base64").copy(pcm, i);
    fs.writeFileSync(path.join(out, "sound.f32"), pcm);
    const receipt = {
      ...r,
      clip,
      result,
      version: require("../package.json").version,
      browser: b.version(),
      proof: !!args.proof,
    };
    fs.writeFileSync(path.join(out, "take.json"), JSON.stringify(receipt, null, 2) + "\n");
    if (args.proof) return;
    encode(out, seconds);
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
