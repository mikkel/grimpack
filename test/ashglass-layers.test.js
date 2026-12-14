"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { gunzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const vm = require("node:vm");
const sharp = require("sharp");

const src = name => require.resolve("../assets/" + name);
const art = name => readFileSync(src("ashglass/" + name));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const read = async name => (await import("../ashglass/relief.mjs")).readPlates(gunzipSync(art(name + ".agz")));

test("Ashglass layers · all 276 filmed poses return to the right fight and camera",async()=>{
  const {shots,duration,moment}=await import("../ashglass/sequence.mjs");
  assert.equal(Math.round(60*duration),920);
  let poses=0;
  for(const shot of shots){
    assert.equal(moment(shot.start/60).scene,shot.fight);
    if(!shot.id)continue;
    for(let i=0;i<shot.count;i++){
      const view=moment((shot.start+2*i)/60);
      const p=new URL(view.inspect,"http://localhost").searchParams;
      assert.equal(p.get("fight"),shot.fight);
      assert.equal(p.get("relic"),shot.id);
      const [a,k]=shot.pose(i/(shot.count-1));
      const hand=shot.id==="hand";
      assert.equal(+p.get("split"),Math.round(k*(hand?100:135)));
      if(hand)assert(Math.abs(+p.get("turn")-a)<=1.5);
      else {
        assert.equal(+p.get("yaw"),shot.yaw);
        assert.equal(+p.get("turn"),Math.round(a) || 0);
      }
      assert.equal(view.inspect,moment((shot.start+2*i+1)/60).inspect);
      poses++;
    }
  }
  assert.equal(poses,276);
});

test("Ashglass layers · the new reliefs retain the Nanoodle palette, thickness and section boundaries", async () => {
  const {order} = await import("../ashglass/rig.mjs");
  const palette = (await read("knight")).palette;
  const anchors = JSON.parse(art("anchors.json"));
  assert.deepEqual(Object.keys(anchors), order);
  for (const [id,factor,count] of [["company-play",1,17],["company",2,17],["hand",2,4]]) {
    const b = await read(id);
    assert.equal(b.factor,factor);
    assert.equal(b.frames.length,count);
    assert.deepEqual(b.palette,palette);
    assert.equal(new Set(b.frames.map(hash)).size,count);
    for (const f of b.frames) {
      let min=Infinity,max=-Infinity,bad=0,groups=0;
      for(let i=0;i<f.length;i+=5) {
        const x=f[i],y=f[i+1],z=f[i+2],c=f[i+3],section=f[i+4];
        min=Math.min(z,min);max=Math.max(z,max);
        if(x>=factor*128 || y>=factor*120 || z>=factor*128 || c>=36 || section!==Math.floor(y/(12*factor)))bad++;
        groups |= 1<<section;
      }
      assert.equal(bad,0);
      assert(max-min>factor*7,id+" should have both a back and a front");
      assert(groups.toString(2).replaceAll("0","").length >= (id==="hand"?9:4),id);
    }
  }
});

test("Ashglass layers · both registered hands preserve every original alpha value", async () => {
  for (const [original,repainted,pixels] of [["choir/grasp","grasp",359552],["spr/spr-packhand","packhand",1714688]]) {
    const readAlpha = name => sharp(src(name+".webp")).extractChannel("alpha").raw().toBuffer();
    const [a,b] = await Promise.all([readAlpha(original),readAlpha("ashglass/"+repainted)]);
    assert.equal(a.length,pixels);
    assert.equal(hash(a),hash(b));
    assert.notEqual(hash(art(repainted+".webp")),hash(readFileSync(src(original+".webp"))));
  }
});

test("Ashglass layers · every contact drawing comes from the exact rectangle that was sliced", async () => {
  const {handPoses} = await import("../ashglass/rig.mjs");
  const context = {window:{},GRIM:{BEAT:30,WORLD:{w:960,h:640},rng:()=>()=>.5}};
  vm.runInNewContext(readFileSync(require.resolve("../grasp.js"),"utf8"),context);
  let frame;
  const ctx = new Proxy({
    drawImage: (_,x,y,w,h)=>{frame=[x/848,y/424,w/848,h/424]},
    createLinearGradient:()=>({addColorStop(){}})
  },{get: (o,k)=>o[k]||(()=>{})});
  const grasper = context.window.GrimGrasp(ctx,{},()=>({naturalWidth:848,naturalHeight:424}),()=>{});
  const h={x:60,y:340,dx:1,dy:0,start:0,tick:90,length:580,width:35};
  const run={phase:"wave",hands:[h]};
  for(let i=0;i<4;i++) {
    if(i===3){run.hands=[];grasper.resolve({name:"claw",hand:h,tick:90})}
    grasper.draw({...run,tick:[15,45,89,109][i]});
    for(let j=0;j<4;j++)assert(Math.abs(frame[j]-handPoses[i][j])<1e-8,"pose "+i+", component "+j);
  }
});

test("Ashglass layers · the field camera turns and returns without cropping or drifting", async () => {
  const {galleryPose,layerPulse} = await import("../ashglass/living.mjs");
  const {makeRenderer} = await import("../ashglass/relief.mjs");
  const view = makeRenderer(192,1);
  for(const id of ["knight","idle","walk","vesper","bell","witness"]) {
    const model=await read(id), closed=hash(view(model,galleryPose(id,54,0)));
    const seen=new Set();
    for(let a=0;a<360;a+=30) {
      const rgba=view(model,galleryPose(id,a,id==="witness"?0:1,a/30));
      for(let i=0;i<192;i++)for(const p of [i*192+1,i*192+190,i+192,i+192*190])assert.equal(rgba[p*4+3],0,id+" at "+a);
      seen.add(hash(rgba));
    }
    assert.equal(seen.size,12);
    assert(!seen.has(closed));
    assert.equal(hash(view(model,galleryPose(id,54,0))),closed);
  }
  assert(layerPulse(.12,-1)>.99 && layerPulse(.48,-1)>.99);
  assert.equal(layerPulse(2,1),0);
  assert(layerPulse(1.4,.02)>.35);
});

test("Ashglass layers · the lantern and the face follow the rig before projection", async () => {
  const {carvePose}=await import("../ashglass/living.mjs");
  const {order}=await import("../ashglass/rig.mjs");
  const anchors=JSON.parse(art("anchors.json"));
  const body=await read("company-play");
  for(const id of order.slice(0,7)){
    const {points,pins}=anchors[id];
    assert.equal(points.length,16);
    assert.equal(pins.length,id==="thief"?2:1);
    for(const frame of [0,4,10,15]){
      const a=carvePose(body,id,frame,pins);
      assert.deepEqual(a.marks.map(Math.round),points[frame]);
      const b=carvePose(body,id,frame,pins,24,.45);
      assert.notDeepEqual(b.marks,a.marks);
      assert(b.marks.every(v=>Number.isFinite(v)&&Math.abs(v)<92));
    }
  }
});
