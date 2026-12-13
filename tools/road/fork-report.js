/* A fork is one decision with four possible replies. Compare from the
   same snapshot, never infer a road's effect by comparing the people
   who chose it with those who didn't. Resample whole campaigns. */
"use strict";
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { total, mean, by, bootstrap, intervals } = require("./statistics.js");
// Ex post opportunity sets. Compare the best health attainable under
// each restriction, so a tie or a single bad line cannot create a cost.
function frontier(tests) {
  const pattern = tests.map((v) => Number(v.cleared)).join("");
  const clears = tests.filter((t) => t.cleared);
  const alive = tests.filter((t) => t.first);
  const best = (group, key) => Math.max(...group.map((t) => t[key]));
  const available = (group, key) => !!clears.length && group.every((t) => Number.isFinite(t[key]));
  const least = Math.min(...clears.map((t) => t.fires));
  const careful = clears.filter((t) => t.fires === least);
  return {
    pattern,
    // Both the best road and the best timing reverse when you change
    // the other decision. Both sites have one win and one loss.
    crossover: pattern === "0110" || pattern === "1001",
    tonightCost: available(alive, "firstOut") ? best(alive, "firstOut") - best(clears, "firstOut") : null,
    fireCost: available(clears, "hp") ? best(clears, "hp") - best(careful, "hp") : null,
  };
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
    ...frontier(tests),
    advice: row.advice,
    hp: row.hp,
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
    survivalPatterns: by(
      rows,
      (r) => r.pattern,
      (group) => group.length,
    ),
    strictReversals: total(rows, (r) => r.crossover),
    onlyOneClear: total(rows, (r) => r.clearCount === 1),
    clearsWithTonightHealth: total(rows, (r) => r.tonightCost != null),
    clearCostsTenHealthTonight: total(rows, (r) => r.tonightCost >= 10),
    clearsWithFinalHealth: total(rows, (r) => r.fireCost != null),
    fewestTheftsCostsTenHealth: total(rows, (r) => r.fireCost >= 10),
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
// Pair the same site on the same night both ways. Health is sampled
// before applying the blessing or fighting the extra company. Condition
// only the damage-at-boss comparison on reaching that fight both ways.
function contrast(seeds, paths) {
  const effects = {
    throughBoss: (x) => Number(x.ring.cleared) - Number(x.save.cleared),
    tonight: (x) => Number(x.ring.first) - Number(x.save.first),
    blows: (x) => x.ring.blows - x.save.blows,
    lostFires: (x) => x.ring.fires - x.save.fires,
  };
  const observations = Map.groupBy(paths, (p) => p.seed);
  const groups = seeds.map((s) => observations.get(s) || []);
  const reached = groups.map((g) => g.filter((x) => x.ring.boss != null && x.save.boss != null));
  return {
    ...bell(paths),
    sampledCampaigns: observations.size,
    ringMinusGift: Object.fromEntries(Object.entries(effects).map(([k, f]) => [k, mean(paths, f)])),
    bootstrap95: {
      ...intervals(groups, effects),
      ...intervals(reached, { bossDamageIfBothReach: (x) => x.ring.boss - x.save.boss }),
    },
  };
}
function resample(campaigns, n = 2000) {
  const counter = campaigns.map((c) => {
    const rows = c.forks,
      siblings = rows.flatMap((r) => r.paths);
    return [
      rows.length,
      total(rows, (x) => x.pivotal),
      total(rows, (x) => x.selected - x.random),
      total(rows, (x) => x.miss),
      total(rows, (x) => x.crossover),
      total(rows, (x) => x.clearCount === 1),
      total(siblings, (x) => Number(x.ring.cleared) - Number(x.save.cleared)) / 2,
    ];
  });
  return bootstrap(
    counter,
    ["pivotal", "chosenMinusUniform", "bestMinusChosen", "strictReversals", "onlyOneClear", "ringMinusGift"],
    n,
  );
}
// Score the two marks actually shown to the player. Death can truncate
// incoming damage, so report first-night survival alongside raw wounds.
// The cost through the bell matches the objective in fit_fates.py.
function guidance(campaigns) {
  const rows = campaigns.flatMap((c) => c.forks);
  if (!rows.some((r) => r.advice)) return;
  const stakes = (t) =>
    0.54 * Number(!t.cleared) +
    0.16 * Math.min(1, t.fires / 2) +
    0.13 * (1 - Math.min(1, t.hp / 100)) +
    0.1 * (1 - Math.min(1, t.min / 100)) +
    0.07 * Math.min(1, t.blows / 70);
  const groups = campaigns.map((c) =>
    c.forks
      .filter((r) => r.advice)
      .map((r) => {
        const { tonight, climb } = r.advice;
        assert.equal(climb, r.chosen);
        const now = r.tests[tonight],
          late = r.tests[climb];
        assert.ok(now && late);
        return { ...r, now, late };
      }),
  );
  const advised = groups.flat();
  const metrics = {
    damageVsUniform: (r) => r.now.blows - mean(r.tests, (t) => t.blows),
    tonightClearVsUniform: (r) => Number(r.now.first) - mean(r.tests, (t) => t.first),
    chapterCostVsUniform: (r) => stakes(r.late) - total(r.tests, stakes) / 4,
    bossClearVsUniform: (r) => Number(r.late.cleared) - r.random,
    damageVsClimb: (r) => r.now.blows - r.late.blows,
    bossClearVsTonight: (r) => Number(r.late.cleared) - Number(r.now.cleared),
  };
  // Use the first qualifying example in seed order, not the biggest
  // swing. Only this profile and route match The Other Road exactly.
  const replayable = advised.filter((r) => r.route === "counsel" && r.pilot === "double");
  function replay(match) {
    const r = replayable.find(match);
    if (!r) return null;
    // Reader order: two gifts, then the two calls. The study stores
    // both timings of the left road before either timing of the right.
    const indices = [0, 2, 1, 3];
    const query = new URLSearchParams({
      seed: r.seed,
      mode: r.mode,
      night: r.night,
      tick: 0,
      compare: "roads",
    });
    return {
      seed: r.seed,
      night: r.night,
      mode: r.mode,
      href: "road/?" + query,
      tonight: indices.indexOf(r.advice.tonight),
      climb: indices.indexOf(r.advice.climb),
      rows: indices.map((i) => {
        const t = r.tests[i];
        return {
          site: t.option.road,
          early: t.option.called,
          damage: t.blows,
          fires: t.stolen,
          cleared: t.cleared,
        };
      }),
    };
  }
  return {
    forks: advised.length,
    seeds: groups.filter((g) => g.length).length,
    different: advised.filter((r) => r.now !== r.late).length,
    tonightOnly: advised.filter((r) => r.now.cleared && !r.late.cleared).length,
    climbOnly: advised.filter((r) => r.late.cleared && !r.now.cleared).length,
    differences: Object.fromEntries(Object.entries(metrics).map(([k, f]) => [k, mean(advised, f)])),
    bootstrap95: intervals(groups, metrics, 2000),
    examples: {
      crossover: replay((r) => r.crossover),
      oneSurvivor: replay((r) => r.clearCount === 1),
      costlyClear: replay((r) => r.tonightCost >= 10),
      horizon: replay((r) => r.now.blows < r.late.blows && r.late.cleared && !r.now.cleared),
      missed: replay((r) => r.now.cleared && !r.late.cleared),
    },
  };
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
    forks: c.forks.map((f) => ({
      ...decision(f),
      seed: c.seed,
      pilot: c.profile,
      route: c.route,
      mode: c.diff,
    })),
  }));
  const rows = campaigns.flatMap((c) => c.forks),
    paths = (items) => items.flatMap((r) => r.paths.map((p) => ({ ...p, seed: r.seed }))),
    seeds = ordered.map((r) => r.seed);
  const compare = (items) => contrast(seeds, items);
  const combined = (items) => ({ site: branch(items), bell: compare(paths(items)) });
  return {
    source,
    revision: require("./revision.js").identify(data),
    sortedJsonlSha256: digest,
    firstSeed: ordered[0].seed,
    lastSeed: ordered.at(-1).seed,
    campaigns: ordered.length,
    actionOrder: ["left", "left + ring", "right", "right + ring"],
    won: total(ordered, (c) => c.won),
    ...combined(rows),
    guidance: guidance(campaigns),
    bootstrap95: resample(campaigns),
    replicates: 2000,
    difficulty: by(rows, (r) => r.mode, combined),
    byAct: by(rows, (r) => (r.night < 5 ? 1 : 2), combined),
    byNight: by(rows, (r) => r.night, combined),
    defense: by(rows, (r) => r.pilot, combined),
    route: by(rows, (r) => r.route, combined),
    byGift: by(paths(rows), (r) => r.gift, compare),
    byHealth: by(rows, (r) => (r.hp < 60 ? "below60" : "atLeast60"), combined),
    byTiming: by(rows, (r) => (r.night <= 3 ? "nights2to3" : "afterNight3"), combined),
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
