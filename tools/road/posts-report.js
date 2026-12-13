/* Four legal deployments at the same dawn. Pair by seed and night,
   audit the shared inventory and charge alternative outcomes to the
   full decision where later purchases or barricades also changed. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { total, by, intervals, mean } = require("./statistics.js");
const { identify } = require("./revision.js");
const W = require("../../road/witness.js");
const { helped, labels } = require("../../road/rescue.js");
const clean = (r) => r.cleared && r.loss === 0;
function checkTrial(first) {
  if (clean(first)) return assert.equal(first.practice, undefined);
  if (first.practice.unavailable) return;
  const { tried } = first.practice;
  assert.ok(tried.length <= 3);
  for (const [i, r] of tried.entries()) {
    assert.ok(Object.hasOwn(labels, r.key));
    assert.ok(r.ticks <= first.ticks && r.ticks > 0);
    if (r.standing) assert.ok(r.ticks === first.ticks && !r.won && r.hp > 0);
    assert.equal(r.success, helped({ won: first.cleared, lost: first.loss }, r));
    if (r.success) assert.equal(i, tried.length - 1);
  }
}
function compare(d) {
  const a = d.cases;
  assert.deepEqual(
    a.map((r) => r.index),
    [0, 1, 2, 3],
  );
  for (const first of a) {
    assert.ok(Number.isInteger(first.ticks) && first.ticks > 0 && Number.isFinite(first.hurt));
    if (first.cleared) assert.ok(first.hp > 0);
    assert.ok(first.loss >= 0 && Number.isInteger(first.loss));
    checkTrial(first);
  }
  const diff = (f) => new Set(a.map(f)).size > 1;
  // Among two clearances, taking less injury can cost a lit brazier.
  // Comparing damage on *all* pairs would reward dying young.
  const cost = (x, y) => x.cleared && y.cleared && x.loss < y.loss && x.hurt >= y.hurt + 10;
  const changed = diff((r) => r.position);
  const sameDraft = !diff((r) => r.draft),
    sameGear = !diff((r) => r.given),
    sameWalls = !diff((r) => r.wall);
  const matched = sameDraft && sameGear && sameWalls;
  const held = clean(a[1]),
    moved = clean(a[0]);
  return {
    ...d,
    sameGear,
    sameDraft,
    sameWalls,
    matched,
    changed,
    life: diff((r) => r.cleared),
    light: diff(clean),
    trade: a.some((x) => a.some((y) => cost(x, y))),
    better: moved && !held,
    worse: held && !moved,
    guardPays: clean(a[3]) && !clean(a[2]),
    crowdPays: clean(a[2]) && !clean(a[3]),
  };
}
const metrics = {
  variedLife: (d) => d.life,
  variedClean: (d) => d.light,
  priceOfFire: (d) => d.trade,
  readMinusHoldClear: (d) => +d.cases[0].cleared - +d.cases[1].cleared,
  readMinusHoldClean: (d) => +clean(d.cases[0]) - +clean(d.cases[1]),
  readMinusHoldStolen: (d) => d.cases[0].loss - d.cases[1].loss,
  guardMinusHuntClean: (d) => +clean(d.cases[3]) - +clean(d.cases[2]),
};
const flags = [
  "sameDraft",
  "sameGear",
  "sameWalls",
  "matched",
  "changed",
  "life",
  "light",
  "trade",
  "better",
  "worse",
  "guardPays",
  "crowdPays",
];
function tally(a) {
  return {
    dawns: a.length,
    ...Object.fromEntries(flags.map((k) => [k, total(a, (d) => d[k])])),
    rates: Object.fromEntries(Object.entries(metrics).map(([k, f]) => [k, mean(a, f)])),
    orders: Object.fromEntries(
      W.orders.map(({ name }, i) => {
        const side = a.map((d) => d.cases[i]);
        return [
          name,
          {
            clear: mean(side, (r) => r.cleared),
            clean: mean(side, clean),
            stolen: mean(side, (r) => r.loss),
            hurtWhenCleared: mean(
              side.filter((r) => r.cleared),
              (r) => r.hurt,
            ),
          },
        ];
      }),
    ),
  };
}
function results(row) {
  const trials = row.practice?.tried || [];
  const best = trials.at(-1);
  return {
    unavailable: !!row.practice?.unavailable,
    attempts: trials.length,
    success: !!best?.success,
    beat: !!best?.success && best.won,
    standing: !!best?.success && best.standing,
    blocked: !!best?.success && best.missed > 0,
    reason: best?.success ? best.key : null,
  };
}
function rescues(campaigns, filter) {
  const groups = campaigns.map((a) =>
    a.flatMap((d) => d.cases.filter((r) => !clean(r) && filter(r)).map(results)),
  );
  const rows = groups.flat();
  const success = rows.filter((r) => r.success);
  return {
    eligible: rows.length,
    unavailable: total(rows, (r) => r.unavailable),
    tests: total(rows, (r) => r.attempts),
    helped: success.length,
    sameMovesCleared: total(rows, (r) => r.beat),
    stillFighting: total(rows, (r) => r.standing),
    missedStake: total(rows, (r) => r.blocked),
    byReason: by(
      success,
      (r) => r.reason,
      (a) => a.length,
    ),
    rate: mean(rows, (r) => r.success),
    bootstrap95: intervals(groups, { rate: (r) => r.success })?.rate || null,
  };
}
function marksSummary(groups) {
  const pairs = groups.map((a) =>
    a
      .filter((d) => d.marks)
      .map(({ night, marks: m }) => {
        const { skull, flame, choice } = m;
        assert.ok(["skull", "flame"].includes(choice));
        assert.ok(Math.hypot(skull.x - flame.x, skull.y - flame.y) > 86);
        for (const r of [skull, flame]) {
          assert.ok(r.ticks > 0 && Number.isFinite(r.hurt + r.loss));
          assert.ok(typeof r.cleared === "boolean");
          if (r.cleared) assert.ok(r.hp > 0 && Number.isFinite(r.earned));
        }
        const a = clean(skull),
          b = clean(flame);
        const both = skull.cleared && flame.cleared;
        return {
          night,
          a,
          b,
          both,
          variedLife: skull.cleared !== flame.cleared,
          variedLight: a !== b,
          skullOnly: a && !b,
          flameOnly: b && !a,
          trade:
            both &&
            ((skull.loss < flame.loss && skull.hurt >= flame.hurt + 10) ||
              (flame.loss < skull.loss && flame.hurt >= skull.hurt + 10)),
          flameMinusSkullClean: +b - +a,
          companyMinusSkullClean: +clean(m[choice]) - +a,
          flameMinusSkullClear: +flame.cleared - +skull.cleared,
          flameMinusSkullStolen: flame.loss - skull.loss,
          companyFlame: choice === "flame",
          companyMinusFlameClean: +clean(m[choice]) - +b,
          // The outcomes below are conditioned on both alternatives
          // surviving to collect ash, rest and start the next night.
          health: flame.hp - skull.hp,
          ash: flame.earned - skull.earned,
          seconds: (flame.ticks - skull.ticks) / 60,
          injury: flame.hurt - skull.hurt,
          richerFire: both && flame.earned >= skull.earned + 12,
          richerCrowd: both && skull.earned >= flame.earned + 12,
          saferFire: both && flame.hurt + 10 <= skull.hurt,
          saferCrowd: both && skull.hurt + 10 <= flame.hurt,
        };
      }),
  );
  const all = pairs.flat();
  const stats = [
    "variedLife",
    "variedLight",
    "trade",
    "flameMinusSkullClean",
    "flameMinusSkullClear",
    "flameMinusSkullStolen",
    "companyMinusSkullClean",
    "companyMinusFlameClean",
  ];
  const mutual = pairs.map((a) => a.filter((d) => d.both));
  const gains = ["health", "ash", "seconds", "injury", "richerCrowd", "richerFire", "saferCrowd", "saferFire"];
  const common = mutual.flat();
  const readings = (a) => ({
    pairs: a.length,
    bothCleared: total(a, (r) => r.both),
    skullOnly: total(a, (r) => r.skullOnly),
    flameOnly: total(a, (r) => r.flameOnly),
    skullClean: mean(a, (r) => r.a),
    flameClean: mean(a, (r) => r.b),
    companyFlame: mean(a, (r) => r.companyFlame),
    ...Object.fromEntries(stats.map((k) => [k, mean(a, (r) => r[k])])),
  });
  return {
    ...readings(all),
    whenBothCleared: {
      ...Object.fromEntries(gains.map((k) => [k, mean(common, (d) => d[k])])),
      bootstrap95: intervals(mutual, Object.fromEntries(gains.map((k) => [k, (d) => d[k]]))),
    },
    fights: 2 * all.length,
    bootstrap95: intervals(pairs, Object.fromEntries(stats.map((k) => [k, (r) => r[k]]))),
    byNight: by(all, (r) => r.night, readings),
  };
}
function links(data) {
  const links = {};
  const root = "https://mikkel.github.io/grimpack/";
  // Earliest reproducible examples, with seed order to break ties.
  const rows = [...data].sort((a, b) => a.night - b.night || a.seed - b.seed);
  for (const d of rows) {
    const { seed, diff: mode, night, site } = d;
    const prefix = { seed, mode };
    const base = { ...prefix, night, site };
    if (d.marks) {
      const { skull, flame } = d.marks;
      const choose = clean(flame) && !clean(skull) ? "flame" : clean(skull) && !clean(flame) ? "skull" : null;
      if (choose && !links[choose]) links[choose] = { ...base, ...d.marks };
      if (
        skull.cleared &&
        flame.cleared &&
        skull.loss > flame.loss &&
        skull.hurt + 10 <= flame.hurt &&
        !links.cost
      )
        links.cost = { ...base, ...d.marks };
    }
    if (d.sameDraft && d.sameGear)
      for (const key of ["life", "trade", "better", "worse", "guardPays", "crowdPays"])
        if (d[key] && (!links[key] || (!links[key].sameWalls && d.sameWalls))) {
          const compare = new URLSearchParams({ ...prefix, night, tick: 0, compare: "towers" });
          links[key] = {
            ...base,
            sameWalls: d.sameWalls,
            url: root + "road/?" + compare,
            results: d.cases.map(({ cleared, loss, hurt }) => ({ cleared, loss, hurt })),
          };
        }
    for (const row of d.cases) {
      if (!row.practice?.tried?.length) continue;
      const stats = results(row);
      const key = stats.standing
        ? "saved"
        : stats.beat
          ? row.cleared
            ? "fire"
            : "survived"
          : row.cleared
            ? "miss"
            : "fell";
      if (links[key]) continue;
      const { posts } = W.change(prefix, night, "posts", row.index);
      const tick = Math.max(0, row.ticks - 360);
      const url = root + "?" + new URLSearchParams({ ...prefix, ...(posts && { posts }), take: night, tick });
      const result = stats.success ? row.practice.tried.at(-1) : undefined;
      links[key] = {
        ...base,
        index: row.index,
        url,
        ticks: row.ticks,
        hp: row.hp,
        loss: row.loss,
        attempts: stats.attempts,
        result,
      };
    }
  }
  return links;
}
function report(entries, source) {
  const sorted = [...entries].sort((a, b) => a.seed - b.seed);
  assert.ok(sorted.length);
  const { diff, protocol, seed: firstSeed } = sorted[0];
  assert.ok(protocol);
  const digest = createHash("sha256");
  const groups = sorted.map((r, i) => {
    assert.deepEqual([r.id, r.diff, r.seed, r.protocol], ["posts", diff, i + firstSeed, protocol]);
    assert.ok(r.days.length >= 1 && r.days.length <= 10);
    assert.equal(r.won, r.days.at(-1).cases[0].cleared);
    if (r.won) assert.equal(r.days.length, 10);
    digest.update(JSON.stringify(r) + "\n");
    return r.days.map((d, j) => {
      assert.equal(d.night, j + 1);
      if (j < r.days.length - 1) assert.ok(d.cases[0].cleared);
      return compare({ ...d, seed: r.seed, diff });
    });
  });
  const rows = groups.flat();
  const matched = groups.map((a) => a.filter((d) => d.matched));
  const changed = groups.map((a) => a.filter((d) => d.matched && d.changed));
  const read = (r) => r.index === 0;
  const all = (group) => ({ ...tally(group.flat()), bootstrap95: intervals(group, metrics) });
  return {
    source,
    revision: identify(sorted),
    protocol,
    sortedJsonlSha256: digest.digest("hex"),
    diff,
    firstSeed,
    lastSeed: sorted.at(-1).seed,
    campaigns: groups.length,
    won: total(sorted, (r) => r.won),
    trials: rows.length * 4,
    comparisonFights: rows.length * 4 + 2 * total(rows, (d) => d.marks != null),
    replicates: 2000,
    all: all(groups),
    sameInventory: all(matched),
    singleTower: marksSummary(groups),
    differentPostsOnly: all(changed),
    byNight: by(rows, (d) => d.night, tally),
    practice: {
      defeats: rescues(groups, (r) => !r.cleared),
      theftsOnClears: rescues(groups, (r) => r.cleared),
      originalDefeats: rescues(groups, (r) => read(r) && !r.cleared),
      originalTheftsOnClears: rescues(groups, (r) => read(r) && r.cleared),
    },
    examples: links(rows),
  };
}
function main() {
  const { values: v, positionals } = parseArgs({
    options: { out: { type: "string" }, source: { type: "string" } },
    allowPositionals: true,
  });
  const r = report(fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse), v.source);
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, "seeds", r.trials, "paired trials", r.sameInventory.dawns, "matched dawns");
  console.table(r.all.orders);
  console.log(
    "One tower fixed inventory",
    r.singleTower.pairs,
    "pairs",
    r.singleTower.flameOnly,
    "flame wins",
    r.singleTower.skullOnly,
    "skull wins",
  );
  console.table(
    Object.entries(r.practice).map(([caseName, p]) => ({
      caseName,
      n: p.eligible,
      standing: p.stillFighting,
      cleared: p.sameMovesCleared,
      rate: p.rate,
    })),
  );
}
if (require.main === module) main();
module.exports = { marksSummary, compare, links, results, report, tally, metrics };
