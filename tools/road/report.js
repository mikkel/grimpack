/* One complete campaign is a sample. Pair by seed, including the seeds
   lost before the final night. Reaching a given night selects survivors,
   so report counts there and never treat them as matched observations. */
"use strict";
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { total, mean, round, by, bootstrap } = require("./statistics.js");
const { names } = require("../../road/raid.js");
const Bells = require("../../road/bells.js");
const fields = (rows, keys) => Object.fromEntries(keys.map((k) => [k, mean(rows, (x) => x[k])]));
const count = (rows, key) => total(rows, (x) => x[key]);
const fraction = (a, b) => (b ? round(a / b) : null);
const hist = (rows, select) => by(rows, select, (g) => g.length);

function night(group) {
  const n = group.length;
  const watches = group.filter((x) => x.thief != null);
  const live = group.filter((x) => x.done);
  return {
    reached: n,
    cleared: live.length,
    flawless: total(live, (x) => !x.stolen && !x.hits),
    wounded: total(group, (x) => x.hits > 0),
    low: total(group, (x) => x.min <= 30),
    raids: watches.length,
    robbed: count(group, "stolen"),
    defended: count(group, "protected"),
    ring: total(group, (x) => !!x.called),
    ...fields(group, [
      "sec",
      "tail",
      "hp",
      "min",
      "loss",
      "hits",
      "hot",
      "near",
      "crowd",
      "quiet",
      "peak",
      "count",
      "moving",
      "towers",
      "perches",
      "wires",
      "spells",
      "cuts",
      "binds",
      "silent",
    ]),
    shots: count(group, "shots"),
    landRate: fraction(count(group, "landed"), count(group, "shots")),
  };
}

function orders(watches) {
  const decisions = watches.filter((t) => t.decision);
  const changed = decisions.filter((t) => t.decision.pick !== t.decision.neutral);
  return {
    n: decisions.length,
    counts: hist(decisions, (t) => names[t.order.form]),
    changedByHistory: changed.length,
    tells: total(changed, (t) => Math.max(...t.decision.mix) >= 0.39),
    belief: [0, 1, 2, 3].map((i) => mean(decisions, (t) => t.decision.mix[i])),
    // The security value is hypothetical. All attacks are shown.
    estimates: fields(
      decisions.map((t) => t.decision),
      ["expected", "answer", "change", "saddle", "spread"],
    ),
  };
}
function ballistics(nights) {
  const kinds = nights.flatMap((n) => Object.entries(n.by || {}).map(([id, r]) => ({ id, ...r })));
  const shots = count(nights, "shots");
  return {
    launched: shots,
    hitAtLeastOnce: count(nights, "landed"),
    contacts: count(nights, "hitsByBolts"),
    landedRate: fraction(count(nights, "landed"), shots),
    reads: count(nights, "read"),
    swaps: count(nights, "reassigned"),
    booked: count(nights, "savedShot"),
    leads: count(nights, "leads"),
    turns: count(nights, "turned"),
    waited: count(nights, "delayed"),
    byKind: by(
      kinds,
      (k) => k.id,
      (g) => {
        const fired = count(g, "fired");
        return {
          fired,
          landed: count(g, "landed"),
          contacts: count(g, "hits"),
          landedRate: fraction(count(g, "landed"), fired),
        };
      },
    ),
  };
}
function summarize(rows, full) {
  const nights = rows.flatMap((x) => x.nights);
  const forks = nights.filter((t) => t.called || t.skipped);
  const bosses = nights.filter((t) => t.night % 5 === 0);
  const countWins = total(rows, (x) => x.won);
  const clean = total(rows, (x) => x.won && !x.lost);
  const atEnd = rows.filter((x) => x.won);
  const data = {
    profile: rows[0].profile,
    route: rows[0].route,
    horde: rows[0].horde,
    played: rows.length,
    wins: countWins,
    unrobbedWins: clean,
    winRate: fraction(countWins, rows.length),
    ...fields(rows, ["done", "hits", "hurt", "lost", "kills", "time"]),
    byCause: hist(
      rows.filter((r) => !r.won),
      (x) => x.cause || "unknown",
    ),
    lightsAtWin: hist(atEnd, (x) => x.lights),
    endings: hist(atEnd, (x) => {
      const ending = Bells.tally(x.nights.map((t) => ({ called: t.called, passed: t.skipped }))).ending;
      assert.ok(ending);
      return ending;
    }),
    reached: nights.length,
    forks: forks.length,
    early: total(forks, (x) => !!x.called),
    bosses: bosses.length,
    unreinforced: total(bosses, (x) => !x.debt),
    raids: orders(forks),
    rope: {
      predictions: count(nights, "towersRead"),
      cast: count(nights, "spells"),
      cut: count(nights, "cuts"),
      beforeBind: count(nights, "averted"),
      bound: count(nights, "binds"),
      seconds: round(count(nights, "silent")),
    },
    bolts: ballistics(nights),
    layout: {
      fourDistinctReplies: total(nights, (t) => t.gates === 4),
      gain: mean(nights, (t) => t.coverage),
      distinctRoutes: new Set(atEnd.map((r) => r.nights.map((x) => x.id).join("/"))).size,
      reachedLandmarks: new Set(nights.map((t) => t.id)).size,
    },
    ...fields(nights, ["hot", "quiet", "near", "peak", "crowd", "perches", "wires"]),
    flawlessNights: total(nights, (t) => t.done && !t.hits && !t.stolen),
    reasonToReact: total(nights, (t) => t.stolen || t.hits > 0 || t.dashes > 0 || t.cuts > 0),
  };
  if (full) {
    data.byNight = by(nights, (t) => t.night, night);
    data.byPlace = by(
      nights,
      (t) => t.sign,
      (group) => ({
        reached: group.length,
        cleared: count(group, "done"),
        robbed: count(group, "stolen"),
        ...fields(group, ["loss", "quiet", "hot", "peak", "gates", "coverage"]),
      }),
    );
    data.blessings = hist(forks, (t) => t.branch || "bell");
    data.hunt = huntCounts(nights);
  }
  return data;
}

// Pack orders begin on Night 2. A counter may first appear on any
// later night and the comparison pack may never have it.
function huntCounts(nights) {
  const keys = new Set(nights.flatMap((t) => Object.keys(t.hunt || {})));
  return Object.fromEntries(Array.from(keys, (k) => [k, total(nights, (t) => t.hunt?.[k] || 0)]));
}

const metrics = {
  wins: (r) => +r.won,
  unrobbedWins: (r) => +(r.won && !r.lost),
  done: (r) => r.done,
  lost: (r) => r.lost,
  // Within-run, equally weighted watch averages differentiate a quiet
  // start from a short run. These include the night of a defeat.
  loss: (r) => r.hurt / r.nights.length,
  pressure: (r) => mean(r.nights, (x) => x.hot),
  quiet: (r) => mean(r.nights, (x) => x.quiet),
  cut: (r) => mean(r.nights, (x) => x.cuts),
  landed: (r) => fraction(count(r.nights, "landed"), count(r.nights, "shots")) || 0,
};
function paired(control, other, n = 2000) {
  assert.equal(other.length, control.length);
  const keys = Object.keys(metrics);
  let plus = 0,
    minus = 0;
  const samples = other.map((r, i) => {
    const a = control[i];
    assert.equal(a.diff, r.diff);
    assert.equal(a.seed, r.seed);
    if (r.won && !a.won) plus++;
    if (!r.won && a.won) minus++;
    return [1, ...keys.map((k) => metrics[k](r) - metrics[k](a))];
  });
  return {
    pairs: samples.length,
    onlyVariant: plus,
    onlyBaseline: minus,
    change: Object.fromEntries(keys.map((k, i) => [k, mean(samples, (t) => t[i + 1])])),
    bootstrap95: bootstrap(samples, keys, n),
  };
}

function report(runs, base, source, policies) {
  assert.ok(runs.length);
  const sorted = runs
    .slice()
    .sort((a, b) => a.diff.localeCompare(b.diff, "en") || a.id.localeCompare(b.id, "en") || a.seed - b.seed);
  const hash = createHash("sha256");
  for (const r of sorted) {
    assert.ok(
      r.nights.length === r.night && r.nights.every((t, i) => t.night === i + 1 && Number.isFinite(t.gates)),
    );
    assert.equal(r.done, count(r.nights, "done"));
    assert.equal(r.done === 10, r.won);
    assert.equal(count(r.nights, "stolen"), r.lost);
    assert.ok(r.won || !r.nights.at(-1).done);
    if (["silence", "choir"].includes(r.route)) {
      const ring = r.route === "silence";
      for (const t of r.nights) {
        if (t.night === 1) continue;
        if (t.night % 5 === 0) assert.equal(t.debt.length, ring ? 0 : t.night === 5 ? 3 : 4);
        else {
          assert.equal(!!t.called, ring);
          assert.equal(!!t.skipped, !ring);
          assert.equal(!!t.branch, !ring);
        }
      }
    }
    hash.update(JSON.stringify(r) + "\n");
  }
  const difficulty = by(
    sorted,
    (r) => r.diff,
    (subset) => {
      const arms = by(
        subset,
        (r) => r.id,
        (g) => g,
      );
      const control = arms[base];
      assert.ok(control, "Include baseline " + base);
      const summaries = {},
        pairedMinusBaseline = {};
      for (const [id, rows] of Object.entries(arms)) {
        for (const [i, r] of rows.entries()) {
          assert.equal(r.seed, control[0].seed + i);
          assert.deepEqual([r.route, r.profile, r.horde], [rows[0].route, rows[0].profile, rows[0].horde]);
        }
        summaries[id] = summarize(
          rows,
          id === base || ["double", "touch", "walker", "patient", "easy"].includes(id),
        );
        if (id !== base) pairedMinusBaseline[id] = paired(control, rows);
      }
      const toll =
        arms.double && arms.fullChoir && arms.silentRoad
          ? {
              fullChoirMinusDouble: paired(arms.double, arms.fullChoir),
              silentRoadMinusDouble: paired(arms.double, arms.silentRoad),
              silentRoadMinusFullChoir: paired(arms.fullChoir, arms.silentRoad),
            }
          : undefined;
      return {
        firstSeed: control[0].seed,
        lastSeed: control.at(-1).seed,
        arms: summaries,
        pairedMinusBaseline,
        doubleMinusOldShop: arms.double && arms.oldShop ? paired(arms.oldShop, arms.double) : undefined,
        toll,
      };
    },
  );
  return {
    source,
    revision: require("./revision.js").identify(runs),
    sortedJsonlSha256: hash.digest("hex"),
    campaigns: sorted.length,
    replicates: 2000,
    base,
    policies,
    difficulty,
  };
}
if (require.main === module) {
  const { values: v, positionals } = parseArgs({
    options: {
      base: { type: "string", default: "reader" },
      source: { type: "string" },
      matrix: { type: "string" },
      out: { type: "string" },
    },
    allowPositionals: true,
  });
  const rows = positionals.flatMap((f) => fs.readFileSync(f, "utf8").trim().split("\n").map(JSON.parse));
  const matrix = v.matrix ? JSON.parse(fs.readFileSync(v.matrix, "utf8")) : undefined;
  if (matrix) {
    const { signature } = require("./study.js");
    for (const row of rows) {
      const policy = matrix.find((r) => r.id === row.id);
      assert.ok(policy);
      assert.equal(row.configHash, signature({ seed: row.seed, diff: row.diff, trace: true, ...policy }));
    }
  }
  const r = report(rows, v.base, v.source, matrix);
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, "campaigns", r.sortedJsonlSha256);
  for (const [mode, g] of Object.entries(r.difficulty)) {
    console.log(mode, g.firstSeed, g.lastSeed);
    console.table(
      Object.entries(g.arms).map(([id, a]) => ({
        id,
        n: a.played,
        won: a.wins,
        clean: a.unrobbedWins,
        done: a.done,
        lost: a.lost,
        hurt: a.hurt,
        landed: a.bolts.landedRate,
        different: a.raids.changedByHistory,
        tells: a.raids.tells,
        hot: a.hot,
        quiet: a.quiet,
        delta95: g.pairedMinusBaseline[id]?.bootstrap95.wins.join(" to "),
      })),
    );
    console.table(
      Object.entries(g.arms[v.base].byNight).map(([index, a]) => ({
        night: index,
        n: a.reached,
        won: a.cleared,
        hurt: a.wounded,
        loss: a.loss,
        hp: a.min,
        perfect: a.flawless,
        stolen: a.robbed,
        quiet: a.quiet,
        hot: a.hot,
        crowd: a.crowd,
        early: a.ring,
        sec: a.sec,
      })),
    );
  }
}
module.exports = { night, paired, summarize, report, huntCounts };
