"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const G = require("../balance.js");
const Engine = require("../engine.js");
const Score = require("../score.js");

// A deterministic audio clock tests starts, cancellation and overload.
// tools/hear-browser.js checks the decoded waveform in a real browser.
function theatre(options) {
  const sources = [], banks = [], table = {}, gains = [], requests = [];
  for (const name of ["foley","orchestra"]) {
    const window = {};
    vm.runInNewContext(fs.readFileSync(require.resolve("../assets/choir/" + name + ".js"),"utf8"), {window});
    const [,items] = window.GrimSounds[0];
    for (const [key,[at]] of Object.entries(items)) table[name + " " + at] = key;
    banks.push([name,items,btoa(name)]);
  }
  const param = () => ({
    value:1, cancelScheduledValues() {},
    setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(n) { this.value = n; },
  });
  const node = () => ({ connect(){}, disconnect(){} });
  let clock;
  class Audio {
    constructor() {
      this.currentTime = 0; this.sampleRate = 1000;
      this.state = "running"; clock = this;
    }
    createGain() { const target = {...node(),gain:param()}; gains.push(target); return target; }
    createDynamicsCompressor() { return {...node(),threshold:{},ratio:{},knee:{},attack:{},release:{}}; }
    createBuffer() { return {getChannelData:()=>new Float32Array(2000)}; }
    decodeAudioData(bytes) {
      const data = new Float32Array(200);
      data[60] = 1;
      const bank = String.fromCharCode(...new Uint8Array(bytes));
      return Promise.resolve({bank,sampleRate:1000,getChannelData:()=>data});
    }
    createBufferSource() {
      return {
        ...node(), playbackRate:{}, start(at, offset) {
          this.key = table[this.buffer.bank + " " + offset];
          this.at = at; sources.push(this);
        },
        stop(at) { this.end = at; },
      };
    }
  }
  const settings = {effects:.8, music:0, muted:false};
  const window = { AudioContext: Audio, GrimSounds: banks };
  const document = {hidden:false, addEventListener(){}, createElement:()=>({}), head:{appendChild(tag){ requests.push(tag.src); }}};
  const scene = {window,document, GRIM:G, GrimEngine:Engine, GrimScore:Score, GrimRitual:{pressure:()=>0},
    atob, Uint8Array};
  vm.runInNewContext(fs.readFileSync(require.resolve("../audio.js"),"utf8"), scene);
  const audio = window.GrimAudio(settings,options);
  const run = {wave:1, phase:"wave", tick:0, waveTime:0, enemies:[{}], towers:[], bolts:[], blasts:[], hands:[],
    player:{hp:100,maxHp:100,x:480,y:320}, knell:{left:0,next:0}};
  audio.open(); audio.sync(run,false);
  function tick(n, time=n/60) {
    run.tick=n; run.waveTime=n/60; clock.currentTime=time; audio.tick(run);
  }
  return {audio,run,tick,settings,gains,sources,clock,requests, bells:()=>sources.filter(s=>s.key==="bell")};
}

test("the audio device can open before the cast loads without fetching banks twice", () => {
  const {audio,run,clock,requests,settings}=theatre({deferSamples:true});
  assert.equal(clock.state, "running");
  assert.equal(requests.length, 0);
  settings.muted=true;
  audio.preload();
  assert.equal(requests.length, 0);
  settings.muted=false;
  audio.sync(run,false);
  audio.preload();
  assert.deepEqual(requests.map(src=>src.split("?")[0]), ["assets/choir/foley.js","assets/choir/orchestra.js"]);
});

test("the answering bells keep time through video jitter and never double on a hit", async () => {
  const {audio,run,tick,bells,sources}=theatre();
  await Promise.resolve();
  run.knell={left:3,next:30};
  tick(19);
  assert.deepEqual(bells().map(n=>n.at),[.5,1,1.5]);
  for (const [i,time] of [.536,.964,1.57].entries()) {
    const due=(i+1)*30;
    run.knell={left:2-i,next:due+30};
    tick(due,time);
    audio.cue({name:"answer",tick:due,n:i+1});
  }
  assert.equal(bells().length,3);
  assert.equal(sources.filter(n=>n.key==="frame").length,3);
  assert.ok(sources.every(s=>s.key && s.at < s.end));
});

test("a pause cancels future bell attacks and resume only plays the remaining strokes", async () => {
  const {audio,run,tick,bells,clock,gains}=theatre();
  await Promise.resolve();
  run.knell={left:3,next:30};
  tick(10);
  clock.currentTime=.5;
  audio.cue({name:"answer",tick:30,n:1});
  run.knell={left:2,next:60};
  tick(37);
  audio.sync(run,true);
  assert.ok(bells().every(s=>s.end<=clock.currentTime+.026));
  assert.equal(gains[0].gain.value,0);
  clock.currentTime+=5;
  audio.sync(run,false); audio.tick(run);
  assert.deepEqual(bells().slice(3).map(s=>s.at),[6,6.5]);
  assert.ok(gains[0].gain.value>0);
});

test("a packed sound field cannot steal an active warning for a future bell", async () => {
  const {audio,run,tick,bells,sources}=theatre();
  await Promise.resolve();
  audio.cue({name:"inhale",delay:.8});
  const breath = sources.find(v=>v.key==="inhale");
  assert.ok(breath && breath.end>.5);
  for (let i=0;i<50;i++) audio.cue({name:"dash",dx:1});
  assert.equal(sources.filter(s=>s.end>.03).length,44);
  run.knell={left:3,next:30};
  tick(1);
  assert.equal(bells().length,3);
  assert.ok(breath.end>.5);
  assert.ok(bells().every(s=>s.end>s.at));
});

test("the four aisles fall silent when Vesper dies or the game mutes", async () => {
  for (const mute of [false,true]) {
    const {audio,run,tick,bells,settings}=theatre();
    await Promise.resolve();
    run.blasts=[60,90,120,150].map(due=>({kind:"chorus",due,x:480,y:40}));
    tick(0);
    assert.deepEqual(bells().map(b=>b.at),[1,1.5,2,2.5]);
    if (mute) { settings.muted=true; audio.sync(run,false); }
    else audio.cue({name:"kill",boss:true,type:"vesper"});
    assert.ok(bells().every(v=>v.end<v.at));
  }
});

test("a stalled audio device cannot leave a second hit ringing after the first", async () => {
  const {audio,run,tick,bells,clock}=theatre();
  await Promise.resolve();
  run.knell={left:3,next:30};
  tick(10);
  // The simulation has reached the impact, but the device lost 120 ms.
  clock.currentTime=.38;
  run.knell={left:2,next:60};
  audio.cue({name:"answer",tick:30,n:1});
  tick(30, .38);
  const audible = bells().filter(v=>v.at<v.end).map(v=>Math.round(v.at*1000));
  assert.deepEqual(audible,[380,880,1380]);
  assert.ok(bells().slice(0,3).every(v=>v.end<v.at));
});

test("after a frozen picture, realign only the strokes which are still silent", async () => {
  const {audio,run,tick,bells,clock}=theatre();
  await Promise.resolve();
  run.knell={left:3,next:30};
  tick(10);
  // A render stall. The first bell was already played by the audio thread.
  clock.currentTime=.83;
  run.knell={left:2,next:60};
  audio.cue({name:"answer",tick:30,n:1});
  tick(30,.83);
  const audible = bells().filter(v=>v.at<v.end).map(v=>Math.round(v.at*1000));
  assert.deepEqual(audible,[500,1330,1830]);
  assert.equal(bells().length,5);
});

test("auditioning a reveal uses the chosen instrument without unpausing the score", async () => {
  for (const instrument of ["harp", "bell", "choir"]) {
    const {audio, run, sources, settings, gains} = theatre();
    await Promise.resolve();
    Object.assign(settings, {instrument, packSounds: true, pace: 1.6});
    audio.sync(run, true);
    audio.previewChord();
    assert.equal(gains[0].gain.value, 0, "the paused score must stay silent");
    assert.deepEqual(sources.map(s => s.key), [instrument, instrument, instrument]);
    assert.deepEqual(sources.map(s => Math.round(s.at * 1000)), [30, 146, 262]);
    const pitches = sources.map(s => s.playbackRate.value);
    audio.sync(run, false);
    audio.previewChord();
    assert.equal(sources.length, 3, "preview during play");
    for (let order = 0; order < 3; order++) {
      const start = sources.length;
      audio.cue({name:"face", order, rarity:0});
      const voice = sources.slice(start).find(s => s.key === instrument);
      assert.equal(voice.playbackRate.value, pitches[order]);
    }
    audio.sync(run, true);
    const before = sources.length;
    settings.muted = true;
    audio.previewChord();
    settings.muted = false;
    settings.packSounds = false;
    audio.previewChord();
    audio.sync(run, false);
    audio.cue({name:"take", rarity:1});
    assert.equal(sources.length, before, "muted packs must stay silent");
  }
});
