/* A real game, with a simple player. No approximated HP, simulated DPS,
   injected cards or teleporting. Use --json for analysis across seeds.
   node tools/playsim.js [count] [vigil|torment] [profile] [first seed] */
"use strict";
const G = require("../balance.js");
const Engine = require("../engine.js");
const { build, steer, interval, profiles } = require("./bot.js");

function run(seed, style = "kite", diff = "vigil", emit = null) {
  if (!profiles.includes(style)) throw new Error("Profiles: " + profiles.join(", "));
  const s = Engine.create({ seed, difficulty: diff, emit });
  const waves = [];
  for (let w = 1; w <= 10; w++) {
    build(s, style);
    let min = s.player.hp, peak = 0, boss = 0, input = {}, last = 0;
    const omen = s.omen.id, hits = s.stats.hits;
    const taken = () => Object.values(s.stats.received).reduce((a, b) => a + b, 0);
    const start = taken(), previous = { ...s.stats.received }, previousDamage = { ...s.stats.damage };
    const changes = (table, before) => Object.fromEntries(Object.entries(table)
      .filter(([k, v]) => v !== before[k]).map(([k, v]) => [k, Math.round(v - (before[k] || 0))]));
    while (s.phase === "wave" && s.waveTime < 160) {
      if (s.tick % interval(style) === 0) input = steer(s, style);
      s.step(input); input.dash = input.knell = false;
      if (!Number.isFinite(s.player.hp + s.player.x + s.player.y)) throw new Error("Invalid knight at " + seed);
      min = Math.min(min, s.player.hp);
      peak = Math.max(peak, s.enemies.length);
      if (s.boss) boss++;
      if (s.enemies.length > 4 || s.pending.length || s.unspawned || s.boss) last = s.tick;
    }
    waves.push({ w, cleared: s.phase === "win" || s.phase === "build", sec: Math.round(s.waveTime), boss: Math.round(boss / Engine.HZ), min: Math.round(min),
      tail: Math.round((s.tick - last) / Engine.HZ), hp: Math.round(s.player.hp), ash: s.ashes, hit: s.stats.hits - hits,
      dmg: taken() - start, peak, kills: s.kills, left: s.enemies.length, omen, flames: s.stats.flames,
      recv: changes(s.stats.received, previous), dealt: changes(s.stats.damage, previousDamage),
      towers: s.towers.map(t => [t.type, t.level, G.RARITIES[t.rarityIdx].mult]),
      cards: s.collection.map(c => c.id + c.rarityIdx) });
    if (s.phase !== "build") break;
  }
  const { knells, counters, severs, deflections, dashes, damage, received, cause } = s.stats;
  return { seed, style, diff, waves, seconds: Math.round(s.time), end: s.phase, damage, received, cause,
    knells, counters, severs, deflections, dashes };
}
function summary(rows) {
  const med = nums => {
    nums.sort((a,b) => a-b);
    return (nums[Math.floor(nums.length/2)] + nums[Math.floor((nums.length-1)/2)]) / 2;
  };
  const { style, diff, seed } = rows[0];
  console.log(style, diff, "seeds", seed, "to", rows.at(-1).seed);
  console.log("wins", rows.filter(r => r.end === "win").length, "/", rows.length, "timeouts", rows.filter(r => r.end === "wave").length);
  console.log("night  reached   median seconds   damage   HP   peak foes   tail");
  for (let i = 0; i < 10; i++) {
    const ws = rows.map(r => r.waves[i]).filter(Boolean);
    if (!ws.length) break;
    const m = k => med(ws.map(w => w[k]));
    console.log([i + 1, ws.length, m("sec"), m("dmg"), m("hp"), m("peak"), m("tail")].map((n,j) => String(n).padStart([5,9,17,9,5,12,7][j])).join(""));
  }
}
module.exports = { run, build, steer, summary, profiles };
if (require.main === module) {
  const [count = "10", difficulty = "vigil", profile = "kite", seed = "100"] = process.argv.slice(2).filter(a => a !== "--json");
  const json = process.argv.includes("--json");
  if (!Number.isInteger(+count) || +count < 1 || !Number.isInteger(+seed) || +seed < 0 || +seed + +count > 2**32) throw new Error("Invalid count or seed");
  const rows = [];
  for (let i = 0; i < +count; i++) {
    const r = run(+seed + i, profile, difficulty);
    if (r.end === "wave") process.exitCode = 1;
    if (json) console.log(JSON.stringify(r));
    else rows.push(r);
  }
  if (!json) summary(rows);
}
