"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../balance.js");
const Floor = require("../cathedral.js");

test("cathedrals reproduce from seeds and connect every open tile without breaking rubble", () => {
  const names = new Set(), maps = new Set();
  for (let i = 0; i < 80; i++) {
    const m = Floor.create(G.rng(i));
    names.add(m.name); maps.add(m.grid.map(r=>r.join("")).join("\n"));
    assert.ok(Floor.connected(m.grid));
    assert.ok(m.open(480, 382, 18));
    assert.ok(m.open(480, 320, 20));
    assert.ok(G.WORLD.braziers.every(b => m.open(b.x,b.y,20)));
    assert.deepEqual(m.grid, Floor.create(G.rng(i)).grid);
  }
  assert.equal(names.size, 3);
  assert.ok(maps.size > 72);
});

test("flame trails leave room for the knight near corners and in the aisles", () => {
  for (let i=0; i<50; i++) {
    const m = Floor.create(G.rng(i)), roll = G.rng(2000+i);
    const starts = [{x:480,y:382}, ...G.WORLD.braziers];
    if (i === 0) starts.push({x:552.1726,y:53.6652}); // Starts next to a corner.
    for (let j=0; j<12; j++) {
      const x = roll() * 960, y = roll() * 640;
      if (m.open(x,y,16)) starts.push({x,y});
    }
    for (const a of starts) for (const b of G.WORLD.braziers) {
      const path = m.route(a,b);
      assert.deepEqual(path.at(-1), b);
      let prev = a;
      for (const next of path) {
        const dx = next.x-prev.x, dy = next.y-prev.y, n = Math.ceil(Math.hypot(dx,dy)/4);
        for (let j=1; j<=n; j++) {
          if (!m.open(prev.x + dx*j/n,prev.y + dy*j/n,16,true)) {
            assert.fail("Route cut a corner in seed " + i + " " + JSON.stringify({a,b,path}));
          }
        }
        prev = next;
      }
    }
  }
});

test("walls stop sight, rubble and barricades affect movement only", () => {
  const m = Floor.create(G.rng(100));
  assert.ok(m.blocked(170,60,480,60));
  assert.ok(m.blocked(480,60,170,60));
  assert.ok(!m.blocked(230,100,350,100));
  assert.ok(m.blocked(230,100,350,100,true));
  const b = m.addBarrier(12,8);
  assert.ok(!m.open(500,340,16));
  assert.ok(m.open(500,340,16,true));
  assert.ok(!m.blocked(360,340,590,340));
  assert.ok(m.blocked(360,340,590,340,true));
  m.removeBlock(b);
  assert.equal(m.barriers.length,0);
  assert.ok(!m.blocked(360,340,590,340,true));
});

test("a sealed nave still has a navigable route through breakable barricades", () => {
  const m = Floor.create(G.rng(100));
  const p = { x:500, y:340 };
  m.updateFlow(p);
  for (const [c,r] of [[11,8],[13,8],[12,7],[12,9]]) m.addBarrier(c,r);
  m.updateFlow(p);
  let next = m.waypoint(380,340);
  for (let i=0; i<10 && !next?.obstacle; i++) next = m.waypoint(next.x,next.y);
  assert.ok(next?.obstacle);
  m.removeBlock(next.obstacle);
  m.updateFlow(p);
  assert.ok(!m.waypoint(next.x,next.y)?.obstacle);
});
