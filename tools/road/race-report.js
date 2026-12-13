/* Score the optional race as it is played. Both competitors choose
   their own paths and builds. Match by seed before checking survival. */
"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const Race = require("../../road/race.js");
const { total, mean, by, intervals } = require("./statistics.js");
const { identify } = require("./revision.js");
const protocol = createHash("sha256")
  .update(fs.readFileSync(require.resolve("../../road/race.js"), "utf8").replaceAll("\r\n", "\n"))
  .digest("hex");
const hist = (rows, select) => by(rows, select, (a) => a.length);
const rounds = (r) => r.nights.map((n) => Race.round(n.id, n.called, n.done, n.stolen, n.loss, n.sec));
function pairs(sample, double) {
  assert.equal(sample.length, double.length);
  const games = sample.map((s, i) => {
    const d = double[i];
    assert.equal(s.seed, d.seed);
    assert.equal(s.diff, d.diff);
    const g = Race.tally(rounds(s), rounds(d));
    assert.equal(g.lost, !s.won);
    assert.equal(g.waiting, false);
    assert.notEqual(g.verdict, "open");
    assert.equal(g.rows.length, Math.min(s.nights.length, d.nights.length));
    return {
      ...g,
      both: s.won && d.won,
      survived: s.won,
      beat: g.verdict === "won",
      draw: g.verdict === "tie",
    };
  });
  const all = games.flatMap((g) => g.rows);
  const both = games.filter((g) => g.both);
  const measures = { beat: (g) => g.beat, one: (g) => g.gold > 0, three: (g) => g.gold >= 3 };
  const nights = (rows) => ({
    total: rows.length,
    you: total(rows, (r) => r.winner > 0),
    double: total(rows, (r) => r.winner < 0),
    tied: total(rows, (r) => !r.winner),
    differentSite: total(rows, (r) => r.a.site !== r.b.site),
    differentBell: total(rows, (r) => r.a.early !== r.b.early),
    by: hist(rows, (r) => r.by),
  });
  return {
    seeds: games.length,
    survived: total(games, (g) => g.survived),
    won: total(games, (g) => g.beat),
    draw: total(games, (g) => g.draw),
    both: both.length,
    beatOnPoints: total(both, (g) => g.beat),
    winAfterDoubleFell: total(games, (g) => g.beat && g.fell),
    claimOne: total(games, (g) => g.gold > 0),
    claimThree: total(games, (g) => g.gold >= 3),
    meanScore: [mean(games, (g) => g.gold), mean(games, (g) => g.blue)],
    bootstrap95: intervals(
      games.map((g) => [g]),
      measures,
    ),
    nights: nights(all),
    byNight: by(all, (r) => r.n, nights),
  };
}
function report(input, source) {
  const sorted = input
    .slice()
    .sort((a, b) => a.diff.localeCompare(b.diff, "en") || a.id.localeCompare(b.id, "en") || a.seed - b.seed);
  const hash = createHash("sha256");
  for (const r of sorted) hash.update(JSON.stringify(r) + "\n");
  const difficulty = by(
    sorted,
    (r) => r.diff,
    (a) => {
      const double = a.filter((r) => r.id === "double");
      assert.ok(double.length);
      for (const [i, d] of double.entries()) assert.equal(d.seed, double[0].seed + i);
      return {
        firstSeed: double[0].seed,
        lastSeed: double.at(-1).seed,
        doubleWins: total(double, (r) => r.won),
        races: by(
          a,
          (r) => r.id,
          (runs) => pairs(runs, double),
        ),
      };
    },
  );
  return {
    source,
    revision: identify(sorted),
    protocolSha256: protocol,
    sortedJsonlSha256: hash.digest("hex"),
    campaigns: sorted.length,
    rules:
      "A clear beats a fall. For two clears, compare theft, then wounds before healing, then time in tenths. A draw gives neither a point. Stop counting after a fall. Win by reaching Vesper and clearing the tenth night with the Double fallen or fewer points than the player.",
    sampling:
      "Pair each arm with the independent Double on the same seed and mode from the player experiment. Include all seeds and resample whole pairs 2,000 times. A fallen player cannot win the race. The self-pair is a check.",
    difficulty,
  };
}
if (require.main === module) {
  const { values, positionals } = parseArgs({
    options: { source: { type: "string" }, out: { type: "string" } },
    allowPositionals: true,
  });
  const r = report(fs.readFileSync(positionals[0], "utf8").trim().split("\n").map(JSON.parse), values.source);
  if (values.out) fs.writeFileSync(values.out, JSON.stringify(r, null, 2) + "\n");
  for (const [key, v] of Object.entries(r.difficulty)) {
    console.log(key, v.firstSeed, v.lastSeed);
    for (const [k, t] of Object.entries(v.races))
      console.log(k, t.survived, t.won, t.draw, t.beatOnPoints, t.claimOne, t.claimThree, t.meanScore);
  }
}
module.exports = { protocol, rounds, pairs, report };
