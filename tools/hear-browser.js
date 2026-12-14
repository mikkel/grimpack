/* Instrument a real browser's output. The production page never imports
   this monitor. Works against file://, a local server, or the live game. */
"use strict";
const browsers = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
const engine = process.env.BROWSER || "chromium";
const hosted = /^https?:/.test(url);
const art = new URL(url).searchParams.get("art");
const nave = art === "ashglass" || (hosted && art === null);
const bankCount = hosted && nave ? 3 : 2;

function monitor(mode) {
  const info = window.monitor = { sounds: [], cues: [], decoded: [], levels: [], frames: [], instruments: {} };
  function frame() {
    info.frames.push([performance.now(), info.context?.currentTime]);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const banks = window.GrimSounds = [];
  banks.push = bank => {
    if (bank[1].bell) info.bell = bank[1].bell[0];
    for (const key of ["harp", "bell", "choir"])
      if (bank[1][key]) info.instruments[key] = bank[1][key][0];
    return Array.prototype.push.call(banks,bank);
  };
  try { localStorage.setItem("grimpack-settings", JSON.stringify({packAnimation:false, music:1, effects:1})); } catch {}
  if (mode === "silent") {
    Object.defineProperty(window, "AudioContext", {value:undefined});
    Object.defineProperty(window, "webkitAudioContext", {value:undefined});
    return;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  window.AudioContext = class extends Audio {
    constructor(...args) {
      super(...args); info.context = this;
    }
    decodeAudioData(buffer) {
      return super.decodeAudioData(buffer).then(bank => {
        info.decoded.push(bank.duration);
        return bank;
      });
    }
    createDynamicsCompressor() {
      const master = super.createDynamicsCompressor();
      const tap = this.createAnalyser();
      tap.fftSize = 4096;
      master.connect(tap);
      const samples = new Float32Array(tap.fftSize);
      setInterval(() => {
        tap.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const x of samples) peak = Math.max(peak, Math.abs(x));
        info.levels.push([this.currentTime, peak]);
      }, 35);
      return master;
    }
    createBufferSource() {
      const source = super.createBufferSource(), start = source.start, stop = source.stop;
      let note;
      source.start = (time, offset, ...rest) => {
        const length = source.buffer.duration;
        const bell = length < 2 ? Math.abs(length-1.4)<.001 : Math.abs(offset-info.bell)<.06;
        note = {at:time, offset, now:this.currentTime, length, rate:source.playbackRate.value, cue:info.cue, bell};
        info.sounds.push(note);
        return start.call(source, time, offset, ...rest);
      };
      source.stop = time => { note.end = time; return stop.call(source,time); };
      return source;
    }
  };
}

async function trial(browser, mode) {
  const page = await browser.newPage({viewport:{width:1280,height:760}});
  const failures = [], offline = mode === "fallback";
  page.on("pageerror", e => failures.push(e.message));
  page.setDefaultTimeout(20000);
  if (offline) {
    // Intercept the banks and the extra recorded toll on the hosted game.
    await page.route(/\/ashglass\/toll\.mp3/, route => route.abort());
    await page.route(/\/choir\/(foley|orchestra)\.js/, route =>
      route.fulfill({status:200,contentType:"text/javascript",body:"/* offline */"}));
  }
  await page.addInitScript(monitor, mode);
  await page.goto(url + (url.includes("?") ? "&" : "?") + "seed=100&journey=0", {timeout:60000});
  await page.addScriptTag({path:path.join(__dirname,"bot.js")});
  await page.evaluate(() => {
    const create = GrimEngine.create;
    GrimEngine.create = opts => {
      const emit = (kind, data) => {
        if (kind === "cue") {
          monitor.cue = data.name;
          monitor.cues.push({name:data.name, when:monitor.context?.currentTime, tick:data.tick, wall:performance.now()});
        }
        opts.emit(kind, data);
        monitor.cue = null;
      };
      const s = window.testRun = create({...opts, emit});
      for (let i = 0; i < 8; i++) {
        const [cmd, ...args] = TestPlayer.decide(s,"kite");
        if (cmd === "begin") break;
        if (!s[cmd](...args)) throw Error("Unreachable build " + cmd);
      }
      return s;
    };
  });
  await page.click("#btn-start");
  if (mode === "full") {
    await page.waitForFunction(count => monitor.decoded.length === count &&
      monitor.sounds.some(n => n.length > 5) && monitor.levels.some(([,peak]) => peak > .001), bankCount);
  }
  await page.click("#btn-begin");
  await page.waitForSelector("#btn-knell:enabled");
  await page.click("#game",{button:"right"});
  await page.waitForFunction(() => monitor.cues.filter(c => c.name === "answer").length === 3);
  const readings = await page.evaluate(() => ({
    cues:monitor.cues.filter(c=>["knell","answer"].includes(c.name)),
    sounds:monitor.sounds, levels:monitor.levels, decoded:monitor.decoded, state:monitor.context?.state, frames:monitor.frames,
  }));
  assert.equal(readings.cues.length, 4);
  const [,a,b,c] = readings.cues;
  assert.deepEqual([a.tick % 30, b.tick-a.tick, c.tick-b.tick],[0,30,30]);
  const peak = Math.max(0,...readings.levels.map(([,v])=>v));
  if (mode === "silent") assert.equal(readings.sounds.length,0);
  else {
    assert.equal(readings.state, "running");
    assert.ok(peak > .001 && peak < .999, "output peak " + peak);
    assert.equal(readings.decoded.length, offline ? 0 : bankCount);
    assert.ok(readings.sounds.every(n => n.offset >= 0 && n.offset < n.length && n.rate > 0));
    const phrase = readings.sounds.filter(n=>n.bell && n.at>readings.cues[0].when &&
      ((n.cue === "answer") || !n.cue));
    const answers = phrase.filter(n=>n.end>n.at).sort((a,b)=>a.at-b.at);
    assert.equal(answers.length,3,"exactly one bell per echo");
    assert.deepEqual(answers.map(n=>Math.round(Math.log2(n.rate)*12)),
      nave && new URL(url).searchParams.get("impact") !== "0" ? [0,-1,-7] : [7,8,0], "echo melody");
    const planned = phrase.slice(1,3).map((n,i)=>Math.round(1000*(n.at-phrase[i].at)));
    assert.deepEqual(planned,[500,500],"the three-stroke phrase lost time");
    const gaps = answers.slice(1).map((n,i)=>Math.round(1000*(n.at-answers[i].at)));
    const offsets = [a,b,c].map((mark,i)=>Math.round(1000*(answers[i].at-mark.when)));
    const times = readings.frames.filter(([t])=>t >= readings.cues[0].wall - 30 && t <= c.wall);
    const longest = Math.round(Math.max(0,...times.slice(1).map(([t],i)=>t-times[i][0])));
    const skew = Math.round(c.wall - readings.cues[0].wall - 1000*(c.when-readings.cues[0].when));
    console.log(engine,mode,"bell intervals (ms)",gaps,"audio minus frame (ms)",offsets,
      "longest frame (ms)",longest,"wall minus audio clock (ms)",skew,"canceled strokes",phrase.length-3);
    if (!offline) assert.ok(readings.sounds.some(n => n.cue === "knell" && n.length > 5));
    // A renderer can't present a hit inside a missing frame. Measure both
    // the raw gap and any further lag after the first available frame.
    for (const [i,n] of answers.entries()) {
      const first = times.find(([,audio])=>audio>=n.at);
      const delay = first ? Math.max(0,Math.round(1000*(first[1]-n.at))) : 0;
      assert.ok(offsets[i] <= 50, "audio more than 50 ms late");
      assert.ok(-offsets[i] <= 50+delay, "hit over 50 ms behind the first frame after the bell");
    }
    async function checkSilence(label) {
      const start = await page.evaluate(()=>monitor.context.currentTime);
      await page.waitForFunction(start=>monitor.context.currentTime > start + .45, start);
      const peaks = await page.evaluate(t=>monitor.levels.filter(([time])=>time>t+.25).map(([,v])=>v),start);
      assert.ok(peaks.length && Math.max(...peaks)<.0001, label + " peak " + Math.max(...peaks));
    }
    async function checkResumed() {
      const start = await page.evaluate(()=>monitor.context.currentTime);
      await page.waitForFunction(t => monitor.levels.some(([time,v])=>time>t+.18 && v>.002), start);
    }
    await page.click("#btn-pause");
    const tick = await page.evaluate(()=>testRun.tick);
    await checkSilence("pause");
    assert.equal(await page.evaluate(()=>testRun.tick),tick);
    await page.click("#resume");
    await checkResumed();
    await page.keyboard.press("m");
    await checkSilence("mute");
    await page.keyboard.press("m");
    await checkResumed();
  }
  assert.deepEqual(failures, []);
  console.log(engine,mode,"banks",readings.decoded.map(t=>t.toFixed(2)), "peak",peak.toFixed(3),
    "answer ticks", [a.tick,b.tick,c.tick], "wall intervals (ms)",
    mode === "silent" ? "-" : [Math.round(1000*(b.when-a.when)),Math.round(1000*(c.when-b.when))]);
  await page.close();
}

// Render the real, decoded attacks into separate channels on a fixed sample
// clock. This detects decoder padding and leading silence even if all of the
// source.start() timestamps are perfect. The live test checks the master mix.
async function stems(browser) {
  const p = await browser.newPage();
  await p.addInitScript(() => {
    // Let only the conductor under test request the two sound banks.
    for (const k of ["AudioContext","webkitAudioContext"]) {
      Object.defineProperty(window,k,{configurable:true,value:undefined});
    }
  });
  await p.goto(url,{timeout:60000});
  const values = await p.evaluate(async () => {
    const hz = 48000;
    const stems = 9; // Three answer bells, then two sounds per order.
    const context = new OfflineAudioContext(stems, hz * 2, hz);
    const merger = context.createChannelMerger(stems), sink = context.createGain();
    merger.connect(context.destination);
    let decoded = 0, count = 0;
    const recording = new Proxy(context, {
      get(target,key) {
        if (key === "state") return "running";
        if (key === "destination") return sink;
        if (key === "decodeAudioData") return data => target.decodeAudioData(data).then(buffer=>{
          decoded++;
          return buffer;
        });
        if (key === "createBufferSource") return () => {
          const source = target.createBufferSource();
          source.connect(merger,0,count++);
          return source;
        };
        const value = target[key];
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    Object.defineProperty(window,"AudioContext",{value:class { constructor() { return recording; } }});
    const player = GrimAudio({music:0,effects:1,muted:false});
    player.open();
    const start = performance.now();
    while (decoded < 2 && performance.now()-start < 30000) await new Promise(resolve=>setTimeout(resolve,20));
    if (decoded !== 2) throw Error("Missing sound banks");
    const run = GrimEngine.create({seed:100});
    run.phase = "wave"; run.wave = 1;
    run.knell = {left:3,next:30,charge:0};
    player.sync(run,false); player.tick(run);
    if (count !== 3) throw Error("Expected three answer stems, got " + count);
    for (const type of ["Flank", "Rush", "Feint"]) {
      const before = count;
      player.cue({name:"packCall", x:480, type});
      if (count !== before + 2) throw Error("Missing a sound in " + type);
    }
    const data = await context.startRendering();
    return Array.from({ length: stems }, (_, i) => {
      const channel = data.getChannelData(i);
      const onset = channel.findIndex(x=>Math.abs(x)>.002);
      if (onset < 0) throw Error("Silent stem " + i);
      return Math.round(onset*10000/hz)/10;
    });
  });
  console.log(engine,"decoded bell and formation onsets (ms)",values);
  assert.ok(values.slice(0,3).every((ms,i)=>Math.abs(ms-(i+1)*500)<15),"decoded notes are off the beat");
  assert.ok(values.slice(3).every((ms,i)=>Math.abs(ms-[0,198,0,26,0,80][i])<75),"late formation sound");
  await p.close();
}


async function settings(browser) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await p.addInitScript(monitor, "full");
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await p.tap("#title-settings");
  await p.tap("#tab-audio");
  await p.waitForFunction(count => monitor.decoded.length === count, bankCount);
  assert.equal(await p.evaluate(() => monitor.sounds.length), 0, "opening the tab must be silent");
  for (const key of ["choir", "bell", "harp"]) {
    await p.tap(`input[name="instrument"][value="${key}"]`);
    await p.keyboard.press("m");
    assert.ok(await p.isDisabled("#listen-chord"));
    assert.ok(await p.isChecked("#setting-mute"));
    await p.keyboard.press("m");
    await p.evaluate(() => { monitor.sounds.length = monitor.levels.length = 0; });
    await p.tap("#listen-chord");
    await p.waitForFunction(() => monitor.levels.some(([,peak]) => peak > .001));
    const notes = await p.evaluate(k => monitor.sounds.map(s =>
      [Math.abs(s.offset - monitor.instruments[k]) < .06, Math.round(Math.log2(s.rate) * 12)]), key);
    assert.deepEqual(notes, [[true, 0], [true, 3], [true, 7]]);
  }
  console.log(engine, "Audio tab, mute shortcut and three recorded reveal chords OK");
  await p.close();
}

async function main() {
  const b = await browsers[engine].launch({executablePath: engine === "chromium" ? process.env.CHROMIUM_PATH : undefined});
  try {
    await settings(b);
    await stems(b);
    for (const mode of ["full","fallback","silent"]) await trial(b, mode);
  } finally { await b.close(); }
}
main().catch(e=>{console.error(e); process.exitCode=1;});
