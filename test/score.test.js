"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const G = require("../balance.js");
const Score = require("../score.js");
const Engine = require("../engine.js");

function readBank(id) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../assets/choir/" + id + ".js"), "utf8"), { window });
  const [[name, table, data]] = window.GrimSounds;
  assert.equal(id, name);
  assert.ok(Buffer.from(data, "base64").length > 50000);
  return table;
}
const sounds = { ...readBank("orchestra"), ...readBank("foley") };

test("the written score and attacks share one tempo, including rests and boss variations", () => {
  assert.equal(Score.STEP, G.BEAT * Engine.dt / 2);
  const phrases = new Set();
  for (let wave = 1; wave <= 10; wave++) {
    const part = [];
    for (let i = 0; i < 256; i++) {
      function play(key, pitch, gain, len, pan = 0, delay = 0) {
        assert.ok(sounds[key], key);
        assert.ok(Number.isFinite(pitch) && gain > 0 && gain <= 1 && len > .05 && Math.abs(pan) <= 1);
        assert.ok(delay >= 0 && delay < Score.STEP);
        part.push(key, pitch);
      }
      Score.night(i, { wave, pressure: 0 }, play);
      Score.night(i, { wave, pressure: 1, boss: G.waveSpec(wave).boss, enraged: true, grasp: 1 }, play);
      Score.rest(i, play);
    }
    phrases.add(part.join(":"));
  }
  assert.equal(phrases.size, 10);
});

test("every sound referenced by an action is packed, with a silent guard between samples", () => {
  for (const fn of ["hit", "distant", "answer", "voice", "play"]) {
    const script = fs.readFileSync(require.resolve("../audio.js"), "utf8");
    for (const [, key] of script.matchAll(new RegExp('\\b' + fn + '\\("([^"]+)"', "g"))) assert.ok(sounds[key], key);
  }
  for (const id of ["orchestra", "foley"]) {
    let end = 0;
    for (const [start, duration] of Object.values(readBank(id))) {
      assert.ok(duration > .1 && start - end >= .03);
      end = start + duration;
    }
  }
});

test("An approaching hit can enter the score without covering a Knell or the Grasp", () => {
  const voice = (index,extra) => {
    const sounds = [];
    Score.night(index,{wave:2,pressure:.38,...extra},(k,p,g,len)=>sounds.push([k,p,g,len]));
    return sounds;
  };
  const warned=voice(3,{swell:.94}),quiet=voice(3,{});
  assert.ok(warned.find(v=>v[0]==="shiver"&&v[3]===1.43));
  assert.ok(warned.find(v=>v[0]==="choir"&&v[3]===1.8));
  assert.equal(warned.length,quiet.length+2);
  for(const state of [{bells:1},{grasp:1}])assert.deepEqual(voice(3,state),voice(3,{...state,swell:.94}));
  for(const i of [0,1,2,4,5,6,7])assert.deepEqual(voice(i,{}),voice(i,{swell:.94}));
});
