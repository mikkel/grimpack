"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {gunzipSync} = require("node:zlib");
const Engine = require("../engine.js");
const bytes = name => readFileSync(require.resolve("../assets/ashglass/fights/"+name));

test("Ashglass fights · the incision follows a crossing dash and stays inside the Grasp",async()=>{
  const {cutPoint}=await import("../ashglass/pressure.mjs");
  const h={x:100,y:250,dx:1,dy:0,length:160};
  const p={x:140,y:220,dashT:.12,dashDx:Math.SQRT1_2,dashDy:Math.SQRT1_2};
  assert.equal(cutPoint(h,p),70);
  assert.equal(cutPoint(h,{...p,dashT:0}),40);
  assert.equal(cutPoint(h,{...p,dashDx:1,dashDy:0}),40);
  assert.equal(cutPoint(h,{x:29,y:242}),0);
  assert.equal(cutPoint(h,{...p,x:255}),160);
  assert.equal(cutPoint({...h,x:260,dx:-1},p),90);
});

test("Ashglass fights · no past cues on entry and all four takes remain playable",async()=>{
  const {retrace}=await import("../ashglass/handoff.mjs");
  const {scenes}=await import("../ashglass/moments.mjs");
  const recordings=JSON.parse(gunzipSync(bytes("takes.agz")));
  const inputs={knell:{knell:true,x:-1},grasp:{dash:true,x:1,y:1},vesper:{x:1,y:1},fall:{knell:true}};
  const expected={knell:"knell",grasp:"sever",vesper:"inhale",fall:"knell"};
  let total=0;
  for (const scene of scenes) {
    const tape=Object.values(recordings).find(t=>t.checks[scene.id]);
    assert(tape);
    const events=[];
    const {advance,attempt}=retrace(Engine,scene,tape,(type,d)=>{if(type==="cue")events.push(d)});
    for(let i=0; !advance(37); i++)assert(i<100);
    const game=attempt.game;
    assert.equal(game.tick,scene.take);
    assert.equal(game.phase,"wave");assert.deepEqual(events,[]);
    attempt.step(inputs[scene.id]);
    assert(events.some(d=>d.name===expected[scene.id]&&d.tick===scene.take+1),scene.id);
    if(scene.id==="knell") {
      for(let i=0;i<80;i++)attempt.step({});
      assert.deepEqual(events.filter(d=>d.name==="answer").map(d=>d.tick),[420,450,480]);
    }
    if(scene.id==="grasp")assert.equal(game.stats.severs>0,true);
    if(scene.id==="vesper")assert.equal(game.boss.volley.length,14);
    for (const [tick] of scene.moments){
      assert(tick>=scene.first && tick<scene.first+scene.length);
      assert.equal(bytes(scene.id+"-"+tick+".webp").toString("ascii",8,12),"WEBP");
    }
    for (const version of ["current","proposed"]){
      const key=scene.id+"-"+version;
      assert.equal(bytes(key+".mp4").toString("ascii",4,8),"ftyp");
      assert.equal(bytes(key+".webm").readUInt32BE(0),0x1a45dfa3);
    }
    total+=scene.length;
  }
  assert.equal(total,720);
  const first=recordings[1];
  first.checks.knell[1]+=1;
  assert.throws(()=>retrace(Engine,scenes[0],first,()=>{}).advance(409),/mismatch/);
});
