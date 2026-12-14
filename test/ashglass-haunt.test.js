"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {gunzipSync} = require("node:zlib");

const step = (i,extra={}) => ({
  time:i/60,p:{x:300,y:300,vx:220,vy:0,walkPh:i*.18,fireAngle:.24,dashDx:1,dashDy:0},
  moving:false,dash:false,fired:9,hurt:9,bell:9,reply:9,cut:9,charged:true,...extra
});
const deg = n=>(n%360+360)%360;
const model = async id=>{
  const {readPlates}=await import("../ashglass/relief.mjs");
  return readPlates(gunzipSync(readFileSync(require.resolve("../assets/ashglass/"+id+".agz"))));
};

test("Ashglass · quiet iron stays intact and keeps its bearing while the visor breathes",async()=>{
  const {createGesture,vestment}=await import("../ashglass/haunt.mjs");
  const g=createGesture();
  const rest=Array.from({length:720},(_,i)=>g.pose(step(i)));
  const angles=new Set(rest.map(m=>m.angle));
  assert.equal(angles.size,1);
  assert(rest.every(m=>m.open===0));
  assert(rest.some(m=>m.look>2.7)&&rest.some(m=>m.look< -2.7));
  for(const m of rest){
    const opt=vestment(m,1.3);
    assert(!opt.iron.bands.some(Boolean));
    assert(!("interior" in opt));
  }
});

test("Ashglass · feet take the path, helmet tracks the fight and a dash commits to its line",async()=>{
  const {createGesture,bearing}=await import("../ashglass/haunt.mjs");
  const g=createGesture();
  const error=(a,b)=>Math.abs(deg(a-b+180)-180);
  let last=g.pose(step(0)),i=0,turn=0;
  function advance(n,data){
    for(let j=0;j<n;j++){
      const next=g.pose(step(++i,data));
      assert(error(last.angle,next.angle)<23,"Skipped a facing");
      turn+=error(last.angle,next.angle);
      last=next;
    }
  }
  advance(38,{moving:true});
  assert(error(last.angle,bearing(1,0))<4);
  assert(error(last.hipYaw,bearing(1,0))<1);
  advance(33,{moving:true,aim:{x:300,y:690}});
  assert(error(last.hipYaw,bearing(1,0))<.1);
  assert(error(last.angle+last.look,bearing(0,1))<6);
  advance(13,{moving:true,dash:true,aim:{x:300,y:690}});
  assert(error(last.angle,bearing(1,0))<5);
  advance(38,{aim:{x:500,y:490}});
  turn=0;
  advance(38,{aim:{x:490,y:500}});
  assert(turn<5,"A small correction crossed the long side of the seam");
  advance(42,{fired:.21});
  assert(error(last.angle,.24*180/Math.PI-45)<2);
  const settled=last.angle;
  advance(330,{});
  assert(error(last.angle,settled)<2&&last.open===0);
});

test("Ashglass · the sight follows a change of aim, ignores hidden foes and predicts actual answers",async()=>{
  const {echoTarget}=await import("../ashglass/haunt.mjs");
  const {create}=require("../ritual.js");
  const a={x:40,y:32},b={x:320,y:40},c={x:5,y:8,dead:true},d={x:30,y:18,hiddenNow:true};
  const s={player:{x:10,y:8},enemies:[a,b,c,d],tick:0,phase:"wave",wave:1};
  const hits=[];
  const ritual=create(s,{hurt(){},cue:(name,o,m)=>hits.push([name,o,m.empty])});
  function strike(left,target){
    s.knell.left=left;s.knell.next=++s.tick;
    assert.equal(echoTarget(s),target);
    ritual.step({});
    assert.deepEqual(hits.pop(),["answer",target||s.player,!target]);
  }
  strike(3,a);
  s.aim={x:319,y:73};
  strike(2,b);
  a.dead=b.dead=true;
  strike(1,undefined);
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

test("Ashglass · each Knell stroke spends one lit band and a hit bends the same armor",async()=>{
  const {createGesture,vestment}=await import("../ashglass/haunt.mjs");
  const g=createGesture();
  for(let j=0;j<=3;j++){
    const m=g.pose(step(25+30*j,{bell:.42+j*.5,reply:j?.26:9,echoes:3-j}));
    const position=vestment(m,1.3);
    assert.deepEqual(Array.from(position.iron.bands.keys()).filter(i=>position.iron.bands[i]),[3,5,7].slice(0,3-j));
    assert(m.open<.25);
    assert.equal(m.open>0,j<3);
    assert(Math.abs(position.joint(9,112).u)<.1);
  }
  const h=g.pose(step(133,{hurt:.052,hurtAngle:0}));
  assert(h.recoilX< -9&&h.sting>.95&&h.open===0);
  assert(g.pose(step(150,{impact:.052})).contact>.99);
  assert(g.pose(step(167,{counter:.048})).contact>.99);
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
        bell:t<.7?9:t-.7,echoes:t<.7?0:t<1?3:t<1.5?2:t<2?1:0,counter:t<.25?9:t-.25,cut:t<.15?9:t-.15,dash:t>.15&&t<.27,reply:t<1?8:(t-1)%.5}));
      const pose=vestment(m,1.3*n/192);
      pose.iron.field=true;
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

test("Ashglass · the whole board keeps aim registered at every density and during impact shake",async()=>{
  const {createDolly}=await import("../ashglass/dolly.mjs");
  const view=createDolly();
  for(const d of [.5,1,1.5,2,3]){
    for(const [x,y] of [[0,0],[960,640],[217,56],[639,567]]){
      const z=1.004,dx=3.4,dy=-4.1;
      view.remember({a:z*d,e:dx*d,f:dy*d},d);
      const aim=view.world(x*z+dx,y*z+dy);
      assert(Math.hypot(aim.x-x,aim.y-y)<1e-9);
      view.reset();
      assert.deepEqual(view.world(x,y),{x,y});
    }
  }
});
