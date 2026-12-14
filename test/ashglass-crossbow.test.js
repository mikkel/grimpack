"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {gunzipSync} = require("node:zlib");
const armory = import("../ashglass/crossbow.mjs");
const motion = import("../ashglass/haunt.mjs");
const relief = import("../ashglass/relief.mjs");
const near = (a,b)=>assert(Math.abs(a-b)<1e-6, a+" != "+b);
const player = ()=>({x:480,y:382,walkPh:0,vx:0,vy:0,fireCd:0,firedAt:-100});
async function model(name){
  const {readPlates}=await relief;
  return readPlates(gunzipSync(readFileSync(require.resolve("../assets/ashglass/"+name+".agz"))));
}

test("Ashglass · the visible gate precedes the lift, the shot owns the release",async()=>{
  const {createTracker}=await armory;
  const tracker=createTracker(),p=player();
  const gate={x:480,y:590,t:.7},s={player:p,phase:"wave",wave:1,tick:18,
    pending:[gate],enemies:[{x:475,y:396,hiddenNow:true},{x:500,y:382,dead:true}]};
  assert.equal(tracker.pose(s).ready,0);
  s.tick=43;gate.t=.28;
  const half=tracker.pose(s);
  assert(half.ready>0&&half.ready<1);
  near(half.direction,Math.PI/2);
  s.tick=59;gate.t=1/60;
  assert.equal(tracker.pose(s).ready,1);
  p.firedAt=++s.tick;p.fireAngle=-.74;s.aim={x:212,y:295};s.pending=[];
  const shot=tracker.pose(s);
  assert.equal(shot.ready,1);
  near(shot.direction,p.fireAngle);
  s.tick++;s.aim={x:100,y:90};
  near(tracker.pose(s).direction,p.fireAngle);
  s.tick+=90;s.aim=null;
  assert.equal(tracker.pose(s).ready,0);
  s.enemies=[{x:450,y:400}];s.map={blocked:()=>true};
  assert.equal(tracker.pose(s).ready,0);
});

test("Ashglass · each step uses the original cast, two raised hands and a depth-tested bow",async()=>{
  const [{equip,createTracker},{createGesture,vestment},{makeRenderer}]=await Promise.all([armory,motion,relief]);
  const draw=makeRenderer(192,1);
  for(const density of ["","-fine"]){
    const idle=await model("idle"+density),walk=await model("walk"+density);
    for(const [kind,cast] of [["idle",idle],["walk",walk]]){
      for(let frame=0;frame<12;frame++){
        const p=player(),tracker=createTracker();
        p.fireAngle=(frame-6)*Math.PI/6;p.firedAt=60;p.walkPh=frame*Math.PI/6;
        const snapshot=cast.frames[frame].slice();
        const state=tracker.pose({player:p,phase:"wave",tick:60});
        const m=createGesture().pose({time:1,p,aim:state.focus,fired:0,moving:kind==="walk"});
        tracker.shoulder(m,state);
        const option={...vestment(m,1.30),frame};
        const bow=equip(cast,idle,kind,option,m,state);
        near(Math.cos(bow.theta-p.fireAngle),1);
        assert(bow.tip[1]<-7,"Point fell below the rib cage");
        assert(bow.palms.every(a=>a[1]>12));
        assert(bow.coat.length<snapshot.length&&bow.coat.length>snapshot.length*.7);
        const first=draw(cast,option).slice();
        assert.equal(bow.elbows.length,2);
        assert(bow.elbows.flat().every(Number.isFinite));
        // Redrawing the same pose cannot accumulate a transform or erase
        // samples from the unaltered cast available in the gallery.
        assert.deepEqual(draw(cast,option),first);
        const unarmed=draw(cast,{...option,equipment:null});
        assert.notDeepEqual(unarmed,first);
        assert.deepEqual(cast.frames[frame],snapshot);
      }
    }
  }
});

test("Ashglass · the point and both horns stay inside the frame through a lateral dash",async()=>{
  const [{equip,createTracker},{createGesture,vestment}]=await Promise.all([armory,motion]);
  const walk=await model("walk"),idle=await model("idle");
  for(const side of [-1,1])for(const angle of [0,Math.PI/2,Math.PI]){
    for(let frame=0;frame<12;frame++){
      const p={...player(),vx:side*212,dashDx:side,dashDy:0,walkPh:frame*Math.PI/6,
        fireAngle:angle,firedAt:100};
      const tracker=createTracker(),hold=tracker.pose({player:p,phase:"wave",tick:100});
      const m=createGesture().pose({time:1,p,moving:true,dash:true,cut:.11,fired:0,aim:hold.focus});
      tracker.shoulder(m,hold);
      const options={...vestment(m,1.3),frame};
      const bow=equip(walk,idle,"walk",options,m,hold);
      const tilt=options.pitch*Math.PI/180;
      let edge=0;
      bow.stamp((x,y,z,color,part,r)=>{
        const py=z*Math.sin(tilt)-y*Math.cos(tilt);
        edge=Math.max(edge,Math.max(Math.abs(x),Math.abs(py))+r);
      });
      assert(edge*options.scale<95,"Dash cropped the silhouette at step "+frame);
    }
  }
});

test("Ashglass · bolt positions leave one point and converge on the original flight",async()=>{
  const {flight,inFlight}=await armory;
  const tip={x:518,y:330},dt=1/60;
  for(const angle of [-.3,0,.3]){
    const vx=675*Math.cos(angle),vy=675*Math.sin(angle);
    const at=t=>Object.freeze({age:t,flight:.4,vx,vy,x:480+vx*t,y:382+vy*t});
    const a=flight(at(dt),tip),b=flight(at(3*dt),tip);
    const start=inFlight(at(dt),a);
    near(start.x,tip.x);near(start.y,tip.y);near(start.travel,0);
    for(const time of [3*dt,.15,.35,.4,.43]){
      const bolt=at(time),point=inFlight(bolt,a),late=inFlight(bolt,b);
      near(point.x,late.x);near(point.y,late.y);
      if(time>=bolt.flight){
        near(point.x,bolt.x);near(point.y,bolt.y);near(point.angle,angle);
      }
    }
  }
});
