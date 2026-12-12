/* A fork is one decision with four possible replies. Compare from the
   same snapshot, never infer a road's effect by comparing the people
   who chose it with those who didn't. Resample whole campaigns. */
"use strict";
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { rng } = require("../../balance.js");
const total = (a, f = (x) => x) => a.reduce((v, item) => v + Number(f(item)), 0);
const round = (n) => +n.toFixed(5);
const mean = (a, f) => (a.length ? round(total(a, f) / a.length) : null);
function by(items, select, calc) {
  const grouped = new Map();
  for (const row of items) {
    const key = select(row);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  return Object.fromEntries(
    [...grouped].sort(([a], [b]) => String(a).localeCompare(String(b), "en")).map(([k, rows]) => [k, calc(rows)]),
  );
}
function decision(row) {
  const { night, chosen, cases, menu } = row;
  assert.equal(menu.length, 4);
  assert.equal(cases.length, 4);
  assert.ok(chosen >= 0 && chosen < 4);
  // forks.js serializes left, left with bell, right, right with bell.
  const tests = menu.map((option, i) => {
    assert.equal(option.index, i >> 1);
    assert.equal(option.called, !!(i & 1));
    assert.equal(option.gift == null, !!(i & 1));
    assert.equal(option.tile, menu[i & 2].tile);
    assert.equal(option.site.id, menu[i & 2].site.id);
    return { ...cases[i], option };
  });
  const best = Math.max(...tests.map((t) => +t.cleared));
  const hits = tests.map((t) => t.blows);
  const c = tests[chosen];
  const flip = tests[chosen ^ 2],
    ring = tests[chosen ^ 1];
  return {
    night,
    chosen,
    tests,
    clearCount: total(tests, (t) => t.cleared),
    pivotal: best !== Math.min(...tests.map((t) => +t.cleared)),
    possible: best,
    miss: best - Number(c.cleared),
    changedSite: tests[0].cleared !== tests[2].cleared || tests[1].cleared !== tests[3].cleared,
    changedBell: tests[0].cleared !== tests[1].cleared || tests[2].cleared !== tests[3].cleared,
    firstSpread: Math.max(...hits) - Math.min(...hits),
    changedFire: new Set(tests.map((o) => o.fires)).size > 1,
    selected: c.cleared,
    opposite: flip.cleared,
    oppositeBell: ring.cleared,
    random: total(tests, (t) => t.cleared) / 4,
    otherClear: total(tests, (o) => o.first),
    paths: [0, 2].map((i) => ({ gift: tests[i].option.gift, save: tests[i], ring: tests[i + 1] })),
  };
}
function branch(rows) {
  return {
    forks: rows.length,
    choices: rows.length * 4,
    anySurvivor: total(rows, (x) => x.possible),
    allSurvive: total(rows, (x) => x.clearCount === 4),
    mix: total(rows, (x) => x.pivotal),
    siteChanges: total(rows, (x) => x.changedSite),
    bellChanges: total(rows, (x) => x.changedBell),
    differentFireLoss: total(rows, (x) => x.changedFire),
    meanWoundRange: mean(rows, (x) => x.firstSpread),
    tonight: total(rows, (x) => x.otherClear),
    chosen: total(rows, (x) => x.selected),
    uniform: total(rows, (x) => x.random),
    misses: total(rows, (x) => x.miss),
    switchOnlySite: total(rows, (x) => x.opposite),
    switchOnlyBell: total(rows, (x) => x.oppositeBell),
    byActionClears: [0, 1, 2, 3].map((i) => total(rows, (x) => x.tests[i].cleared)),
    byActionPicks: [0, 1, 2, 3].map((i) => total(rows, (x) => x.chosen === i)),
  };
}
function bell(siblings) {
  const both = siblings.filter((x) => x.save.boss != null && x.ring.boss != null);
  const value = (v, k) => mean(v, (x) => x.ring[k] - x.save[k]);
  return {
    pairs: siblings.length,
    onlyRing: total(siblings, (x) => x.ring.cleared && !x.save.cleared),
    onlyGift: total(siblings, (x) => !x.ring.cleared && x.save.cleared),
    both: total(siblings, (x) => x.ring.cleared && x.save.cleared),
    neither: total(siblings, (x) => !x.ring.cleared && !x.save.cleared),
    onlyRingTonight: total(siblings, (x) => x.ring.first && !x.save.first),
    onlyGiftTonight: total(siblings, (x) => !x.ring.first && x.save.first),
    ringMinusGiftBlows: value(siblings, "blows"),
    ringMinusGiftFiresLost: value(siblings, "fires"),
    bothReachedBoss: both.length,
    ringMinusGiftBossDamage: value(both, "boss"),
  };
}
function resample(campaigns, n = 2000) {
  const dice = rng(0xefc1ad04);
  const counter = campaigns.map((c) => {
    const rows = c.forks,
      siblings = rows.flatMap((r) => r.paths);
    return [
      rows.length,
      total(rows, (x) => x.pivotal),
      total(rows, (x) => x.selected - x.random),
      total(rows, (x) => x.miss),
      total(siblings, (x) => Number(x.ring.cleared) - Number(x.save.cleared)) / 2,
    ];
  });
  if (!counter.length || !counter.some((k) => k[0])) return null;
  const names = ["pivotal", "chosenMinusUniform", "bestMinusChosen", "ringMinusGift"];
  const samples = names.map(() => []);
  for (let b = 0; b < n; b++) {
    const sums = [0, 0, 0, 0, 0];
    for (let i = 0; i < counter.length; i++) {
      const a = counter[Math.floor(dice() * counter.length)];
      for (let j = 0; j < a.length; j++) sums[j] += a[j];
    }
    if (!sums[0]) continue;
    for (const [j, list] of samples.entries()) list.push(sums[j + 1] / sums[0]);
  }
  return Object.fromEntries(
    samples.map((a, i) => {
      a.sort((x, y) => x - y);
      return [names[i], [0.025, 0.975].map((p) => round(a[Math.floor(a.length * p)]))];
    }),
  );
}
function report(data, source) {
  const ordered = data.slice().sort((a, b) => a.seed - b.seed);
  assert.ok(ordered.length);
  ordered.forEach((r, i) => assert.equal(r.seed, ordered[0].seed + i));
  const digest = createHash("sha256")
    .update(ordered.map((t) => JSON.stringify(t) + "\n").join(""))
    .digest("hex");
  const campaigns = ordered.map((c) => ({
    ...c,
    forks: c.forks.map((f) => ({ ...decision(f), pilot: c.profile, route: c.route, mode: c.diff })),
  }));
  const rows = campaigns.flatMap((c) => c.forks),
    siblings = rows.flatMap((t) => t.paths);
  const combined = (items) => ({ site: branch(items), bell: bell(items.flatMap((r) => r.paths)) });
  return {
    source,
    sortedJsonlSha256: digest,
    firstSeed: ordered[0].seed,
    lastSeed: ordered.at(-1).seed,
    campaigns: ordered.length,
    actionOrder: ["left", "left + ring", "right", "right + ring"],
    won: total(ordered, (c) => c.won),
    ...combined(rows),
    bootstrap95: resample(campaigns),
    replicates: 2000,
    difficulty: by(rows, (r) => r.mode, combined),
    byAct: by(rows, (r) => (r.night < 5 ? 1 : 2), combined),
    byNight: by(rows, (r) => r.night, combined),
    defense: by(rows, (r) => r.pilot, combined),
    route: by(rows, (r) => r.route, combined),
    byGift: by(siblings, (r) => r.gift, bell),
  };
}
function main() {
  const { values: v, positionals } = parseArgs({
    options: { out: { type: "string" }, source: { type: "string" } },
    allowPositionals: true,
  });
  const data = fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse);
  const stats = report(data, v.source);
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(stats, null, 2) + "\n");
  console.log(stats.campaigns, "seeds", stats.won, "baseline wins", stats.site, stats.bell, stats.bootstrap95);
  console.table(
    Object.entries(stats.byNight).map(([n, { site: a, bell: b }]) => ({
      n,
      total: a.forks,
      pivot: a.mix,
      site: a.siteChanges,
      bell: a.bellChanges,
      left: a.byActionClears[0],
      westBell: a.byActionClears[1],
      right: a.byActionClears[2],
      eastBell: a.byActionClears[3],
      savedByGift: b.onlyGift,
      savedByBell: b.onlyRing,
      regret: a.misses,
    })),
  );
}
if (require.main === module) main();
module.exports = { decision, branch, bell, report };
