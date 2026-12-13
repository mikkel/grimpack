/* Use the same pilot and moves as the spectator. Save dawns using the
   game's own checkpoint path. Only the control script and clock change
   during recording. Keep a frame-by-frame reference of the actual run. */
"use strict";
const Engine = require("../../engine.js");
const RoadPlayer = require("./player.js");
const assert = require("node:assert/strict");
function moment(s) {
  return [
    s.tick,
    Math.ceil(s.player.hp),
    s.kills,
    s.enemies.length,
    s.ebolts.length,
    s.player.x,
    s.player.y,
    s.lights.map(Number).join(""),
    s.volley.launches,
  ];
}

function retrieve(seed, until = 10, mode = "torment") {
  const player = RoadPlayer.create("double", "counsel");
  const s = Engine.create({ seed, difficulty: mode, campaign: true });
  const shots = [];
  for (let wave = 1; wave <= until; wave++) {
    const dawn = s.checkpoint();
    let fork = 0,
      called = false;
    if (s.phase === "road") {
      const plan = player.choose(s);
      fork = s.road.offers.findIndex((o) => o.site.id === plan.site.id);
      called = !!plan.called;
      assert.ok(s.travel(plan.site.id, called));
    }
    const actions = [],
      timeline = [];
    let prepared;
    player.build(s, (command, ...args) => {
      if (command === "begin") prepared = s.checkpoint();
      if (command === "takeCard") {
        const pick = s.pack[args[0]];
        actions.push([command, args[0], pick.id, pick.rarityIdx, s.pack.map((p) => p.id)]);
      } else if (command === "place") {
        const [t, x, y] = args;
        actions.push([command, t.type, x, y, s.hand.includes(t)]);
      } else actions.push([command]);
      assert.ok(s[command](...args), command);
    });
    assert.ok(prepared);
    assert.equal(s.phase, "wave");
    assert.equal(s.wave, wave);
    const take = {
      seed,
      wave,
      site: s.map.name,
      region: s.map.site.region,
      fork,
      called,
      actions,
      dawn,
      prepared,
      timeline,
    };
    shots.push(take);
    let cmd,
      last = "";
    const cues = (take.cues = []);
    while (s.phase === "wave" && s.tick < 9600) {
      if (!(s.tick % player.interval)) cmd = player.steer(s);
      const flags = [
        s.boss && "boss",
        s.thief && "thief",
        s.hunt?.call?.name,
        s.hands.length && "grasp",
        s.cords?.length && "cord",
        s.peal && "peal",
        s.player.dashT > 0 && "dash",
      ]
        .filter(Boolean)
        .join("/");
      if (last !== flags) {
        if (flags) cues.push([s.tick, flags]);
        last = flags;
      }
      timeline.push(moment(s));
      s.step(cmd);
      cmd.dash = cmd.knell = false;
    }
    take.phase = s.phase;
    if (s.phase !== "road") break;
  }
  return shots;
}
function survey(frames, n, duration) {
  const rows = frames[n - 1];
  if (!rows || rows.timeline.length < duration * 60) return;
  const vals = rows.timeline.map(
    ([t, hp, kills, foes, incoming]) => Math.min(foes, 32) + 0.45 * Math.min(incoming, 35),
  );
  const cues = rows.cues.filter(([t, name]) => /peal|grasp|cord|thief/.test(name));
  let best = -Infinity,
    at;
  for (let start = 0; start + duration * 60 < rows.timeline.length - 35; start += 30) {
    const end = start + 60 * duration;
    const score =
      vals.slice(start, end).reduce((t, v) => t + v, 0) / (duration * 60) +
      Math.min(7, cues.filter((a) => a[0] >= start && a[0] < end).length);
    if (score > best) {
      best = score;
      at = start / 60;
    }
  }
  return [at, Math.round(best * 10) / 10];
}
if (require.main === module) {
  const args = process.argv.slice(2).map(Number);
  for (const seed of args) {
    const run = retrieve(seed);
    const items = run.map((o, i) => ({
      site: o.site,
      night: o.wave,
      fork: o.fork,
      early: o.called,
      length: o.timeline.length,
      draft: o.actions.filter((a) => a[0] === "takeCard").map((a) => a.slice(1, 4)),
      place: o.actions.find((a) => a[0] === "place"),
      cuts: [7, 11, 17].map((len) => survey(run, i + 1, len)),
      cues: o.cues,
    }));
    console.log(JSON.stringify({ seed, items, phase: run.at(-1).phase }));
  }
}
module.exports = { retrieve, survey, moment };
