/* Replay the first seed of each floor plan from the release audit. Record
   the actual start of each night and check the outcome against the saved
   run before publishing it. No screenshots or alternate game rules. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const G = require("../balance.js");
const Engine = require("../engine.js");
const { names, index } = require("../cathedral.js");
const { options } = require("./trials.js");
const { roster, fingerprint } = require("./audit.js");
const T = require("./tactician.js");
const basic = require("./bot.js");
const players = require("../docs/run-reports/v22-players.json");
const prior = require("../docs/run-reports/v22-pilot.json");

function position(s) {
  const keys = Array.from(s.map.blocks).filter(([, b]) => b.kind === "rubble");
  return {
    omen: s.omen.id,
    fire: s.lights.map(Number).join(""),
    knight: [Math.round(s.player.x), Math.round(s.player.y)],
    towers: s.towers.map((t) => [t.type, t.level, t.rarityIdx, t.x, t.y]),
    walls: s.map.barriers.map((b) => [index(b.c, b.r), Math.ceil(b.hp)]),
    rocks: keys.map(([k, b]) => [k, Math.ceil(b.hp)]),
    target: s.forecast.watch?.id ?? null,
  };
}
function replay({ profile, policy }, seed, difficulty) {
  const player = basic.profiles.includes(profile)
    ? {
        build: (s) => basic.build(s, profile),
        steer: (s) => basic.steer(s, profile),
        interval: basic.interval(profile),
      }
    : T.create({ ...options[profile], weights: policy });
  const s = Engine.create({ seed, difficulty, horde: "classic" }),
    nights = [];
  for (let night = 1; night <= G.NIGHTS.length; night++) {
    player.build(s);
    assert.equal(s.phase, "wave");
    const plan = position(s);
    const { hits, snares, saves, stolen } = s.stats;
    const before = { ...s.stats.damage };
    let input = {};
    while (s.phase === "wave") {
      assert.ok(s.tick < Engine.HZ * 160, "Timeout");
      if (s.tick % player.interval === 0) input = player.steer(s);
      s.step(input);
      input.dash = input.knell = false;
    }
    const damage = (k) => Math.round((s.stats.damage[k] || 0) - (before[k] || 0));
    plan.hits = s.stats.hits - hits;
    plan.trips = s.stats.snares - snares;
    plan.saved = s.stats.saves - saves;
    plan.stolen = s.stats.stolen - stolen;
    plan.damage = plan.towers.map(([k]) => damage(G.CARD[k].name));
    plan.chain = damage("Bell chain");
    nights.push(plan);
    if (s.phase !== "build") break;
  }
  const record = s.phase === "win" ? (s.stats.stolen ? "W" : "U") : String(s.stats.nights.length);
  return { record, nights };
}

function run(report) {
  const { entries, selected } = roster(players, prior);
  const rules = fingerprint();
  const archive = report.digest === players.digest;
  if (archive) assert.deepEqual(report, require("../docs/run-reports/v22-balance.json"));
  else {
    assert.equal(report.horde, "classic");
    assert.equal(report.digest, rules);
    assert.equal(players.digest, report.playersDigest);
  }
  assert.equal(selected, report.selected);
  const samples = names.map((name, i) => {
    const seed = Array.from({ length: report.count }, (_, j) => report.seed + j).find(
      (k) => Math.floor(G.rng(k)() * names.length) === i,
    );
    assert.ok(Number.isInteger(seed), name);
    return { name, seed };
  });
  for (const item of samples)
    for (const diff of ["vigil", "torment"]) {
      item[diff] = {};
      for (const entry of entries) {
        const { record, nights } = replay(entry, item.seed, diff);
        const expected = report.results[diff][entry.id].record[item.seed - report.seed];
        assert.equal(record, expected, [item.seed, diff, entry.id].join("/"));
        item[diff][entry.id] = nights;
      }
      console.error(item.seed, item.name, diff, entries.length, "verified");
    }
  assert.equal(fingerprint(), rules);
  const output = { digest: report.digest, samples };
  // An archived digest is valid only for the exact same plans. Even
  // a single changed tower, health value or turn fails this replay.
  if (archive) assert.deepEqual(output, require("../docs/run-reports/v22-plans.json"));
  return output;
}
if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, "../docs/run-reports/v22-balance.json");
  console.log(JSON.stringify(run(JSON.parse(fs.readFileSync(file, "utf8")))));
}
module.exports = { replay, position, run };
