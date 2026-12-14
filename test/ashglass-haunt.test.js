"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {gunzipSync} = require("node:zlib");

const step = (i,extra={}) => ({
  time:i/60,p:{vx:220,vy:0,walkPh:i*.18,fireAngle:.24,dashDx:1,dashDy:0},
  moving:false,dash:false,fired:9,hurt:9,bell:9,reply:9,cut:9,charged:true,...extra
});
const deg = n=>(n%360+360)%360;
const model = async id=>{
  const {readPlates}=await import("../ashglass/relief.mjs");
  return readPlates(gunzipSync(readFileSync(require.resolve("../assets/ashglass/"+id+".agz"))));
};

test("Ashglass · standing still gives the mask an intact profile and a continuous full turn",async()=>{
  const {createGesture,procession,turnPeriod}=await import("../ashglass/haunt.mjs");
  const g=createGesture();
  const still=Array.from({length:430},(_,i)=>g.pose(step(i)));
  const seen=new Set(still.map(m=>Math.floor(deg(m.angle)/15)));
  assert.equal(seen.size,24);
  assert(still.some(m=>deg(m.angle)>113&&deg(m.angle)<142&&m.open<.08));
  assert(still.some(m=>m.open>.52));
  assert(still.some(m=>m.open<.02&&Math.abs(m.look)>4));
  for(let i=1;i<still.length;i++)assert(Math.abs(still[i].angle-still[i-1].angle)<5);
  assert(turnPeriod<=5);
  assert(Math.abs(procession(turnPeriod)-360)<.01);
  assert(Math.abs(procession(turnPeriod+.001)-procession(turnPeriod-.001))<.3);
  for(let i=60;i<still.length;i++)
    assert(still[i].angle-still[i-60].angle>42,"The armor stalled at the front");
  g.reset();
  assert.deepEqual(g.pose(step(0)),still[0]);
});

test("Ashglass · the back, ribs and shroud stay in the turn while strafing or changing course",async()=>{
  const {createGesture,turnPeriod,vestment}=await import("../ashglass/haunt.mjs");
  for(const mode of ["strafe","weave","stop and start"]){
    const g=createGesture(),poses=[];
    for(let i=0;i<600;i++){
      const {p}=step(i);
      if(mode!=="strafe")p.vx*=i%83<41?1:-1;
      const moving=mode!=="stop and start"||i%42<29;
      poses.push(g.pose(step(i,{moving,p,fired:(i%25)/60})));
    }
    const span=Math.round(60*turnPeriod);
    for(let start=0;start+span<poses.length;start+=31){
      const cycle=poses.slice(start,start+span);
      assert.equal(new Set(cycle.map(m=>Math.floor(deg(m.angle)/30))).size,12,mode);
      assert(cycle.some(m=>deg(m.angle)>175&&deg(m.angle)<231&&m.open<.11),mode);
      assert(cycle.some(m=>m.open>.58),mode);
      assert(poses[start+span].angle-poses[start].angle>318,mode);
    }
    const ribs=poses.filter(m=>m.open>.41).map(m=>vestment(m,1).joint(5,66));
    assert(ribs.some(b=>b.w>13)&&ribs.some(b=>b.w< -13),"The ribs never passed around the shroud");
  }
});

test("Ashglass · a step out of a held plate neither locks the shell nor snaps it shut",async()=>{
  const {createGesture}=await import("../ashglass/haunt.mjs");
  const g=createGesture();
  g.release(358,.94);
  let last=g.pose(step(0,{moving:true}));
  assert(Math.abs(deg(last.angle)-358)<.001);
  assert.equal(last.open,.94);
  let worst=0;
  for(let i=1;i<300;i++){
    const current=g.pose(step(i,{moving:i<61||i>=167&&i<201}));
    worst=Math.max(worst,Math.abs(last.open-current.open));
    if(i===64)assert(current.open<.06);
    last=current;
  }
  assert(worst<.065,"Opening jumped by "+worst);
});

test("Ashglass · the peal exchanges near and far iron around a fixed interior",async()=>{
  const {createGesture,vestment}=await import("../ashglass/haunt.mjs");
  const g=createGesture(),cross=[];
  for(let i=0;i<140;i++){
    const m=g.pose(step(i,{bell:i/60,reply:(i%30)/60}));
    const section=vestment(m,1).joint(5,69);
    cross.push([section.u,section.w]);
    if(i===13)assert(m.open>.98);
  }
  assert(cross.some(([x])=>x>30)&&cross.some(([x])=>x< -20));
  assert(cross.some(([,z])=>z>17)&&cross.some(([,z])=>z< -17));
  const {makeRenderer}=await import("../ashglass/relief.mjs");
  const draw=makeRenderer(48,1),iron=await model("knight");
  const sheet={...iron,frames:[new Uint8Array([64,60,64,3,5])]};
  const pixels=new Uint8ClampedArray(48*48*4),depth=new Int16Array(48*48);
  const p=23*48+24;
  pixels.set([253,249,226,255],p*4);
  const interior={pixels,depth,opacity:1,bias:0};
  const read=()=>Array.from(draw(sheet,{pitch:0,yaw:0,scale:1,interior}).subarray(4*p,4*p+4));
  depth[p]=-900;
  const behind=read();
  depth[p]=900;
  assert.deepEqual(read(),[253,249,226,255]);
  assert.notDeepEqual(behind,[253,249,226,255]);
});

test("Ashglass · walking, counter and toll fit both combat surfaces",async()=>{
  const {createGesture,vestment}=await import("../ashglass/haunt.mjs");
  const {makeRenderer}=await import("../ashglass/relief.mjs");
  for(const [id,n] of [["walk",192],["walk-fine",256]]){
    const data=await model(id),draw=makeRenderer(n,1),g=createGesture();
    const frames=new Set();
    for(let i=0;i<192;i++){
      const t=i/60,a=i/11;
      const m=g.pose(step(i,{moving:true,p:{vx:225*Math.cos(a),vy:225*Math.sin(a),dashDx:Math.cos(a),dashDy:Math.sin(a),walkPh:a},
        bell:t<.7?9:t-.7,cut:t<.15?9:t-.15,dash:t>.15&&t<.27,reply:t<1?8:(t-1)%.5}));
      const s=Math.min(1,Math.max(0,(m.open-.24)/.76)),k=s*s*(3-2*s);
      const pose=vestment(m,(1.3-.32*k)*n/192);
      const bytes=draw(data,{...pose,frame:i%12});
      frames.add(pose.yaw.toFixed(1));
      for(let x=0;x<n;x++){
        const border=[x*n+1,x*n+n-2,x+n,x+n*(n-2)];
        assert(!border.some(p=>bytes[p*4+3]),id+" tick "+i);
      }
    }
    assert(frames.size>160);
  }
});

test("Ashglass · a moving camera keeps feet visible and world aim exact at every backing ratio",async()=>{
  const {createDolly}=await import("../ashglass/dolly.mjs");
  const d=createDolly(960,640);
  const s={player:{x:480,y:382,vx:0,vy:0},tick:0,enemies:[],hands:[],ebolts:[]};
  const start=d.follow(s,0);
  assert(start.z>2.2);
  s.hands.push({});
  for(let i=1;i<360;i++){
    s.tick=i;
    const p=s.player;
    p.x=480+421*Math.sin(i/36);p.y=320+262*Math.sin(i/19);
    p.vx=225*Math.cos(i/36);p.vy=225*Math.cos(i/19);
    const {x,y,z}=d.follow(s,i/60);
    const tx=480-z*x,ty=320-z*y;
    assert(p.x*z+tx>62&&p.x*z+tx<898);
    assert(p.y*z+ty>=111*z-.001&&p.y*z+ty<=640-40*z+.001);
    for(const r of [1,1.225,1.7]){
      d.remember({a:r*z,e:r*tx,f:r*ty},r);
      const aim=d.world(216*z+tx,77*z+ty);
      assert(Math.hypot(aim.x-216,aim.y-77)<1e-9);
    }
  }
  assert(d.follow(s,6).z<1.35);
  d.reset();
  assert.deepEqual(d.world(311,245),{x:311,y:245});
});
