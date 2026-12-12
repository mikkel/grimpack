"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const Engine = require("../engine.js");
const Cards = require("../cards.js");
const { Body } = require("../assets/matter.min.js");
const { run } = require("../tools/playsim.js");
const bot = require("../tools/bot.js");

function ticks(s, n, input = {}) { for (let i=0; i<n; i++) s.step(input); }
function opening(seed = 100, difficulty = "vigil") {
  const s = Engine.create({seed, difficulty});
  s.openPack(); s.takeCard(0);
  assert.ok(s.place(s.hand[0],480,260));
  return s;
}
function hex({x,y}, dmg = 20) { return { x, y, r:6, vx:0, vy:0, wob:0, kind:"hex", dmg }; }

test("there is no regeneration, movement, cooldown farming or combat clock in build and draft", () => {
  const s = Engine.create();
  s.player.hp = 35; s.player.regen = 2; s.player.dashCd = 1;
  const before = () => [s.time,s.tick,s.player.hp,s.player.dashCd,s.stats.dashes,s.player.x,s.player.y];
  const initial = before();
  ticks(s,3600,{x:1,dash:true});
  assert.deepEqual(before(),initial);
  s.openPack(); ticks(s,3600,{x:1,dash:true});
  assert.deepEqual(before(),initial);
  s.takeCard(0); s.place(s.hand[0],480,260); s.begin();
  ticks(s,15);
  assert.ok(s.player.hp>35 && s.time>0);
  assert.equal(s.openPack(),false);
  assert.equal(s.place(s.towers[0],480,220),false);
});

test("invalid placements cannot consume a tower, ash or a free barricade", () => {
  const s = opening();
  const t = s.towers[0];
  for (const [x,y] of [[480,382],[140,92],[10,10],[250,60],[NaN,300]]) {
    assert.equal(s.place(t,x,y),false);
    assert.deepEqual([t.x,t.y],[480,260]);
  }
  assert.equal(s.freeBarriers,1);
  s.freeBarriers=0;
  s.ashes = G.TERRAIN.barrierCost;
  assert.equal(s.raise(-1,0),false);
  assert.equal(s.raise(12,6),false);
  assert.equal(s.raise(12,9),false);
  assert.equal(s.ashes,G.TERRAIN.barrierCost);
  assert.ok(s.raise(10,7)); assert.equal(s.ashes,0);
  s.freeBarriers = 1;
  assert.equal(s.raise(10,7),false); assert.equal(s.freeBarriers,1);
  assert.ok(s.begin());
  assert.ok(s.raise(13,7)); assert.equal(s.freeBarriers,0);
  assert.equal(s.raise(13,8),false);
});

test("enemy shots damage barricades and allied shots pass over", () => {
  const s = opening();
  s.freeBarriers = 1; assert.ok(s.raise(10,7));
  s.begin();
  const point = { x:420, y:300 };
  s.ebolts.push(hex(point,12));
  s.bolts.push({ ...point,vx:10,vy:0,kind:"bolt",type:"knight",trail:[],hits:new Set(),age:0 });
  s.step();
  assert.equal(s.ebolts.length,0); assert.equal(s.bolts.length,1);
  const b = s.map.barriers[0];
  assert.equal(b.hp,b.max-12);
  s.ebolts.push(hex(point,500)); s.step();
  assert.equal(b.body,null);
  assert.equal(s.map.barriers.length,0); assert.equal(s.wrecks.length,1);
  assert.equal(s.map.solid(10,7),false);
});

test("dash deflects shots, respects cooldown, and resolves a crossed enemy once", () => {
  const s = opening();
  s.begin();
  const p = s.player;
  p.fireCd = s.towers[0].cd = 1000;
  s.pending.push({ x:541, y:p.y, type:"brute", delay:0.05, t:0.05 });
  ticks(s,4);
  s.ebolts.push(hex(p,500));
  s.step({ x:1, dash:true });
  assert.equal(s.ebolts.length,0);
  assert.equal(p.hp,p.maxHp);
  ticks(s,20,{x:1,dash:true});
  assert.equal(s.stats.dashes,1);
  assert.equal(s.stats.damage.Dash,24);
  assert.ok(p.x>600 && p.dashCd>0);
  ticks(s,150);
  assert.equal(p.dashCd,0);
  s.step({dash:true}); assert.equal(s.stats.dashes,2);
});

test("two displayed 15-damage shots kill a 30 HP Torment husk", () => {
  const s = opening(100,"torment");
  s.begin();
  s.towers[0].cd = 1000;
  s.player.critC = 0;
  s.pending.push({ x:555, y:s.player.y, type:"husk", delay:0.05, t:0.05 });
  ticks(s,12);
  assert.equal(s.enemies[0].maxHp,30);
  assert.equal(s.enemies[0].hp,15);
  ticks(s,28);
  assert.equal(s.player.hitCount,2);
  assert.equal(s.kills,1);
  assert.equal(s.stats.damage.Crossbow,30);
});

test("same-tick damage stacks cannot spend both a ward and a candle", () => {
  const s = opening();
  Cards.apply(s, {id:"ward",rarityIdx:1});
  Cards.apply(s, {id:"candle",rarityIdx:2});
  s.begin();
  s.ebolts.push(hex(s.player,1000),hex(s.player,1000));
  s.step();
  assert.ok(s.player.shieldCd>0 && s.player.revive>0);
  assert.equal(s.stats.hits,0);
  ticks(s,40);
  s.ebolts.push(hex(s.player,1000),hex(s.player,1000)); s.step();
  assert.equal(s.stats.hits,1);
  assert.equal(s.player.revive,0);
  assert.ok(Math.abs(s.player.hp-56)<0.0001);
  assert.equal(s.phase,"wave");
});

test("the last hit, death sequence, skip guard and restart are separate states", () => {
  const s = opening();
  s.begin();
  s.ebolts.push(hex(s.player,1000)); s.step();
  assert.equal(s.phase,"dying"); assert.equal(s.stats.cause,"Cultist hex");
  s.skipDeath(); assert.equal(s.phase,"dying");
  ticks(s,95); s.skipDeath();
  assert.equal(s.phase,"over");
  const time = s.time; ticks(s,120); assert.equal(s.time,time);
  assert.equal(s.begin(),false);
  const a = opening(); assert.equal(a.time,0); assert.equal(a.stats.hits,0);
});

test("blast damage waits for its warning and the dodge window is real", () => {
  for (const dash of [false,true]) {
    const s = opening(); s.begin();
    const { x, y } = s.player;
    s.blasts.push({x, y, kind:"plague", duration:0.51, t:0.51, r:72, dmg:14, splash:0});
    ticks(s,30);
    assert.equal(s.player.hp,100);
    s.step({dash});
    assert.equal(s.blasts.length,0);
    assert.equal(s.player.hp,dash ? 100 : 86);
  }
});

test("Torment elite echoes fire once along the six marked paths", () => {
  for (const difficulty of ["vigil","torment"]) {
    const s = opening(100, difficulty);
    s.begin();
    s.player.fireCd = s.towers[0].cd = 1000;
    const x = 480, y = 207;
    s.pending.push({ x, y, type:"husk", elite:true, delay:0.01, t:0.01 });
    s.blasts.push({x, y, kind:"ember", duration:0.01, t:0.01, r:45, dmg:12, splash:1000});
    s.step();
    assert.equal(s.kills,1);
    if (difficulty === "vigil") {
      assert.deepEqual(s.blasts,[]);
      continue;
    }
    const warning = s.blasts[0];
    assert.equal(warning.kind,"echo");
    assert.equal(warning.volley.length,6);
    ticks(s,57,{x:1});
    assert.equal(s.ebolts.length,0);
    ticks(s,4);
    assert.equal(s.blasts.length,0);
    assert.equal(s.ebolts.length,6);
    assert.ok(G.DIFFS.torment.shots.echo > G.DIFFS.vigil.shots.echo);
    s.ebolts.forEach((shot,i)=>{
      assert.equal(shot.kind,"echo");
      const speed = Math.hypot(shot.vx,shot.vy);
      assert.ok(Math.abs(speed - G.DIFFS.torment.shots.echo) < 1e-6);
      assert.ok(Math.abs(shot.vx/speed - Math.cos(warning.volley[i])) < 1e-6);
      assert.ok(Math.abs(shot.vy/speed - Math.sin(warning.volley[i])) < 1e-6);
    });
  }
});

test("Vesper's second chorus rings in sequence and falls silent with her", () => {
  const s = opening();
  s.wave = 9; s.begin();
  s.player.fireCd = s.towers[0].cd = 1000;
  s.pending.push({ x:480, y:166, type:"vesper", boss:true, delay:0.01, t:0.01 });
  s.step();
  assert.equal(s.boss.hp,Math.round(G.ENEMIES.vesper.hp*(s.diff.hp+s.diff.extraHP)));
  s.boss.hp *= 0.5;
  s.step();
  const chorus = () => s.blasts.filter(b => b.kind === "chorus");
  assert.equal(chorus().length,4);
  assert.ok(chorus().every((b,i,a) => b.volley.length === 5 && (!i || b.t > a[i-1].t)));
  const due = chorus().map(b => b.due);
  assert.equal(due[0] % G.BEAT, 0);
  assert.ok(due[0] - s.tick >= 63 && due[0] - s.tick < 63 + G.BEAT);
  assert.deepEqual(due, [0,1,2,3].map(i=>due[0] + i * G.BEAT));
  ticks(s,due[0] - s.tick - 1);
  assert.equal(chorus().length,4);
  ticks(s,1);
  assert.equal(chorus().length,3);
  assert.equal(s.ebolts.filter(b=>b.kind==="toll").length,5);
  const { x, y } = s.boss;
  s.blasts.push({x, y, kind:"ember", duration:0.01, t:0.01, r:45, dmg:12, splash:10000});
  s.step();
  assert.equal(s.boss,null);
  assert.equal(chorus().length,0);
  assert.ok(!s.ebolts.some(b => b.kind === "toll"));
  assert.equal(s.phase,"wave");
});

test("golden flame is optional, pays once and refreshes a spent dash", () => {
  const s = opening(); s.begin();
  while (!s.beacon && s.waveTime<10) s.step();
  assert.ok(s.beacon);
  const {x,y} = s.beacon;
  assert.ok(s.beacon.path.length>1);
  Body.setPosition(s.player.body,{x,y});
  s.player.x=x; s.player.y=y; s.player.dashCd=1;
  s.ebolts.push(hex({x,y},999));
  const ash=s.ashes;
  s.step();
  assert.equal(s.stats.flames,1); assert.equal(s.beacon,null);
  assert.ok(s.ashes >= ash + G.WORLD.beaconAsh);
  assert.equal(s.player.dashCd,0); assert.ok(s.player.invuln>0);
  ticks(s,60); assert.equal(s.stats.flames,1);
});

test("dawn consumes the last wave, gives one choice and cannot be farmed", () => {
  const s=Engine.create({seed:100});
  bot.build(s,"kite");
  let input = {};
  while(s.phase==="wave" && s.waveTime<60) {
    if(s.tick%10===0)input=bot.steer(s,"kite");
    s.step(input); input.dash=false;
  }
  assert.equal(s.phase,"build");
  assert.equal(s.stats.nights.length,1);
  assert.equal(s.result.kills+Number(!!s.result.stolen),G.NIGHTS[0].count);
  for (const key of ["pending","enemies","corpses","dyingFx","bolts","ebolts","shards","zones","blasts","zaps","wrecks"]) assert.equal(s[key].length,0,key);
  assert.equal(s.radius,G.WORLD.circle.r);
  assert.equal(s.freePacks,1);
  assert.equal(new Set(s.choices).size,3);
  assert.equal(s.begin(),false); assert.equal(s.openPack(),false);
  const choice = s.choices[0];
  assert.ok(s.takeReward(choice)); assert.equal(s.takeReward(choice),false);
  const earned = s.ashes;
  ticks(s,10000);
  assert.equal(s.ashes,earned);
  assert.equal(s.freePacks,choice==="crypts"?2:1);
});

test("a replay uses the same dice, timings and physics despite previous runs and visual events", () => {
  // Use a player that answers the new Night 8 ambush and survives
  // to test deterministic rolls all the way through both bosses.
  const first = run(100,"counter");
  const events = new Set();
  const second = run(100,"counter","vigil",event => events.add(event));
  for (const name of ["log","sound","burst","trail","ring","text"]) assert.ok(events.has(name),name);
  assert.deepEqual(first,second);
  assert.equal(first.end,"win");
  assert.ok(first.waves.every(w => w.cleared && w.sec<80 && w.tail<15));
  assert.ok(first.waves[4].boss>0 && first.waves[9].boss>0);
});
