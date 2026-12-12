"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const Ritual = require("../ritual.js");
const Engine = require("../engine.js");
const bot = require("../tools/bot.js");

function room(seed = 100, difficulty = "vigil") {
  const cues = [];
  const s = Engine.create({ seed, difficulty, emit(type, data) { if (type === "cue") cues.push(data); } });
  bot.build(s, "kite");
  s.player.fireCd = s.towers[0].cd = 1000;
  return { s, p: s.player, cues };
}
function ticks(s, n, input = {}) { for (let i = 0; i < n; i++) s.step(input); }
function shot(o, owner) { return { x:o.x, y:o.y, vx:0, vy:0, dmg:50, r:6, wob:0, kind:"hex", owner }; }
function hand(p, tick, y = p.y) {
  return { x:p.x - 190, y, dx:1, dy:0, length:275, width:30, tick, start:0 };
}

test("the first toll is immediate, shields the same tick and answers three times in meter", () => {
  for (const press of [1, 21, 30, 50]) {
    const { s, p, cues } = room();
    s.knell.charge = G.KNELL.cost;
    ticks(s, press - 1);
    s.ebolts.push(shot(p), shot({ x:750, y:382 }));
    s.step({ knell:true });
    assert.equal(s.stats.knells,1);
    assert.equal(s.ebolts.length,1);
    assert.equal(p.hp,100);
    assert.equal(s.knell.charge,0);
    assert.equal(cues.find(c=>c.name==="knell").tick,press);
    const beat = Math.ceil((press + G.KNELL.graceTicks) / G.BEAT) * G.BEAT;
    assert.equal(s.knell.next,beat);
    s.knell.charge = G.KNELL.cost;
    s.step({ knell:true });
    assert.equal(s.stats.knells,1,"no overlap even on immediate refill");
    while (s.tick < beat + 2 * G.BEAT + 5) s.step();
    const strikes = cues.filter(c=>c.name==="answer");
    assert.deepEqual(strikes.map(c=>c.tick), [beat, beat + G.BEAT, beat + 2 * G.BEAT]);
    assert.deepEqual(strikes.map(c=>c.n),[1,2,3]);
    assert.equal(s.knell.left,0);
    assert.ok(s.stats.damage.Knell>0);
  }
});

test("each echo reads the current aim, skips hidden targets and spends an empty beat", () => {
  const left = {x:145,y:326,r:13}, right = {x:816,y:234,r:13};
  const hidden = {x:819,y:234,r:13,hiddenNow:true};
  const p = {x:480,y:320,invuln:0};
  const s = {player:p,wave:1,tick:1,stats:{knells:0},phase:"wave",
    enemies:[left,right,hidden],ebolts:[],blasts:[],aim:left};
  const hits = [], answers = [];
  const rite = Ritual.create(s,{
    hurt(o,dmg,source) { hits.push([o,dmg,source]); },
    cue(kind,spot,info) { if (kind==="answer") answers.push([info.n,info.empty]); },
    shake() {},
  });
  rite.step({knell:true});
  assert.equal(hits.length,0,"the first blow cannot reach either group");
  s.tick=30; s.aim=hidden;
  rite.step({});
  assert.deepEqual(hits,[[right,20,"Knell"],[hidden,8,"Knell"]],"hidden foes can only take splash");
  s.tick=60; s.aim=left;
  rite.step({});
  assert.deepEqual(hits.at(-1),[left,20,"Knell"]);
  s.tick=90; s.enemies=[hidden];
  rite.step({});
  s.tick=91; hidden.hiddenNow=false;
  rite.step({});
  assert.deepEqual(answers,[[1,false],[2,false],[3,true]]);
  assert.equal(hits.length,3);
  assert.equal(s.knell.left,0);
});

test("collecting ash charges without spending it, idle time and a premature cast do not", () => {
  const { s,p,cues }=room();
  assert.equal(s.knell.charge,G.KNELL.first);
  assert.equal(G.KNELL.first,G.KNELL.cost,"every run opens with one free toll");
  ticks(s,9,{knell:true});
  assert.equal(s.stats.knells,0);
  s.knell.charge = G.KNELL.dawn;
  const needed = G.KNELL.cost - G.KNELL.dawn;
  for(let i=0;i<needed+1;i++) s.shards.push({ x:p.x,y:p.y,age:0,t:0,value:3 });
  const before=s.ashes;
  s.step();
  assert.equal(s.knell.charge,G.KNELL.cost);
  assert.equal(s.ashes,before+3*(needed+1));
  assert.equal(cues.filter(c=>c.name==="ready").length,1);
  ticks(s,3,{knell:true});
  assert.equal(s.stats.knells,0);
  assert.equal(s.knell.charge,G.KNELL.cost);
});

test("a volley gives one counter reward per dash but every projectile can return to its caster", () => {
  const { s,p,cues }=room();
  s.pending.push({x:640,y:p.y,type:"cultist",t:0.01,delay:0.01});
  s.step();
  const e=s.enemies[0];
  s.ebolts.push(shot(p,e.id),shot(p,e.id),shot(p,e.id));
  s.knell.charge=0;
  s.step({x:-1,dash:true});
  assert.equal(s.stats.deflections,3);
  assert.equal(s.stats.counters,1);
  assert.equal(s.knell.charge,G.KNELL.counter);
  assert.equal(s.bolts.filter(b=>b.type==="return" && b.target===e).length,3);
  assert.equal(p.dashCd,p.dashDelay-0.5);
  ticks(s,23);
  assert.ok(e.dead);
  assert.equal(s.stats.damage.Reflected,e.maxHp);
  assert.equal(p.hp,100);
  assert.equal(cues.filter(c=>c.name==="counter").length,1);
});

test("a glancing dash gets more leeway in Vigil, a direct parry works in both modes", () => {
  for (const difficulty of ["vigil","torment"]) {
    const {s,p}=room(71,difficulty);
    s.ebolts.push(shot(p),shot({x:p.x,y:p.y+40}));
    s.step({x:1,dash:true});
    assert.equal(s.stats.deflections,difficulty==="vigil" ? 2 : 1);
    assert.equal(s.stats.counters,1);
    assert.equal(p.hp,p.maxHp);
  }
});

test("the Grasp has rounded ends, a fixed deadline and no lingering damage", () => {
  const {s,p}=room();
  const h=hand(p,52);
  assert.equal(Ritual.distanceToReach(h,p),0);
  assert.equal(Ritual.distanceToReach(h,{x:h.x-3,y:h.y+4}),5);
  assert.equal(Ritual.distanceToReach(h,{x:h.x+h.length+6,y:h.y+8}),10);
  s.hands.push(h);
  ticks(s,51);
  assert.equal(p.hp,100);
  s.step();
  assert.equal(s.stats.received["The Grasp"],10);
  assert.equal(s.hands.length,0);
  ticks(s,40);
  assert.equal(p.hp,90);
});

test("severing a marked lane with a late dash or Knell spares the knight but hurts the horde", () => {
  for(const input of [{x:1,dash:true},{knell:true}]){
    const {s,p,cues}=room();
    s.knell.charge=G.KNELL.cost;
    s.hands.push(hand(p,50));
    s.pending.push({x:p.x-107,y:p.y,type:"brute",t:0.01,delay:0.01});
    ticks(s,19);
    s.step(input);
    assert.equal(s.stats.severs,1);
    assert.equal(s.stats.counters,input.dash?1:0);
    assert.equal(s.hands.length,0);
    assert.ok(s.stats.damage["The Grasp"]>0);
    assert.ok(cues.some(c=>c.name==="sever"));
    ticks(s,32);
    assert.equal(s.stats.received["The Grasp"],undefined);
  }
});

test("spawn ranks and the Grasp are telegraphed and strike on the announced beats", () => {
  const {s,p,cues}=room();
  p.invuln=60;
  ticks(s,12*Engine.HZ);
  const hands=cues.filter(c=>c.name==="reach"), hits=cues.filter(c=>c.name==="claw");
  assert.deepEqual(hands.map(h=>h.tick),[4*Engine.HZ,10*Engine.HZ]);
  assert.deepEqual(hands.map(h=>h.tick+h.ticks),hits.map(h=>h.tick));
  assert.deepEqual(hits.map(h=>h.tick),[6*Engine.HZ,12*Engine.HZ]);
  const ranks=cues.filter(c=>c.name==="rise");
  assert.ok(ranks.length>10);
  assert.ok(ranks.every(c=>c.tick%(G.BEAT/2)===0));
  assert.ok(cues.some(c=>c.name==="gate" && c.delay>0.7));
});

test("pressure is bounded, responds to proximity and wounds, and never advances play",()=>{
  const { s,p }=room();
  const quiet=Ritual.pressure(s);
  s.hands.push(hand(p,40));
  const close=Ritual.pressure(s);
  assert.ok(close>quiet);
  p.hp=12;
  assert.ok(Ritual.pressure(s)>close);
  s.ebolts=Array.from({length:100},()=>shot(p));
  assert.equal(Ritual.pressure(s),1);
  assert.equal(s.tick,0);
});
