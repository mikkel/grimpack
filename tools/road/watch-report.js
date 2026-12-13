/* Does covering the fire replace walking there? Estimate the value of
   each choice with and without the other, on the same Vigil builds. */
"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const { digest } = require("./watch-fire.js");
const { protocol } = require("./posts.js");
const { marksSummary } = require("./posts-report.js");
const { identify } = require("./revision.js");
const { total, mean, by, intervals } = require("./statistics.js");
const sorted = (rows) => rows.slice().sort((a, b) => a.seed - b.seed);
const hash = (a) =>
  createHash("sha256")
    .update(a.map((r) => JSON.stringify(r) + "\n").join(""))
    .digest("hex");
const clean = (v) => +(v.cleared && !v.loss);
function contrast(m, fn = clean) {
  const a = +fn(m.skull.watch),
    b = +fn(m.flame.watch),
    c = +fn(m.skull.ignore),
    d = +fn(m.flame.ignore);
  return {
    watchAtSkull: a - c,
    watchAtFlame: b - d,
    flameWithWatch: b - a,
    flameWhenIgnored: d - c,
    substitute: a - c - (b - d),
    watchOnly: +(a && !c && !b && !d),
    flameOnly: +(d && !a && !c && !b),
    bothNeeded: +(b && !a && !c && !d),
    eitherEnough: +(a && b && !c && d),
    strictReversal: +((b - a) * (d - c) < 0),
    changed: +(a !== b || a !== c || a !== d),
  };
}
function describe(groups) {
  const rows = groups.flat();
  const cells = {};
  for (const post of ["skull", "flame"])
    for (const walk of ["watch", "ignore"]) {
      const where = rows.map((r) => r.marks[post][walk]);
      cells[post + "-" + walk] = {
        clear: mean(where, (r) => r.cleared),
        clean: mean(where, clean),
        lost: mean(where, (r) => r.loss),
        hurtOnClear: mean(
          where.filter((r) => r.cleared),
          (r) => r.hurt,
        ),
      };
    }
  const keys = Object.keys(rows[0].clean);
  const effects = keys.slice(0, 5);
  const outcomes = {};
  for (const label of ["clear", "clean"]) {
    const metrics = Object.fromEntries(effects.map((k) => [k, (r) => r[label][k]]));
    outcomes[label] = {
      effects: Object.fromEntries(effects.map((k) => [k, mean(rows, metrics[k])])),
      bootstrap95: intervals(groups, metrics),
      counts: Object.fromEntries(keys.slice(5).map((k) => [k, total(rows, (r) => r[label][k])])),
    };
  }
  return { pairs: rows.length, cells, ...outcomes };
}
function checkDay(d, old) {
  assert.equal(d.night, old.night);
  assert.equal(d.site, old.site);
  assert.equal(d.ticks, old.cases[0].ticks);
  assert.equal(d.hp, old.cases[0].hp);
  assert.equal(!!d.marks, !!old.marks);
  if (!d.marks) return;
  for (const key of ["choice", "index", "type", "level"]) assert.equal(d.marks[key], old.marks[key]);
  for (const post of ["skull", "flame"]) {
    for (const key of ["x", "y", "held"]) assert.equal(d.marks[post][key], old.marks[post][key]);
    for (const name of ["watch", "ignore"]) {
      const c = d.marks[post][name];
      assert.equal(typeof c.cleared, "boolean");
      assert.ok(Number.isSafeInteger(c.loss) && c.loss >= 0 && Number.isFinite(c.hurt) && c.hurt >= 0);
      assert.ok(Number.isSafeInteger(c.ticks) && c.ticks > 0);
      if (c.cleared) assert.ok(c.hp > 0 && Number.isFinite(c.earned));
      else assert.equal(c.hp, null);
    }
  }
}
function report(input, baseline, source) {
  const runs = sorted(input),
    old = sorted(baseline);
  assert.equal(runs.length, old.length);
  assert.ok(runs.length);
  const ref = protocol();
  const revision = identify([...runs, ...old]);
  assert.ok(revision?.modelsSha256);
  const groups = runs.map((r, i) => {
    assert.equal(r.seed, runs[0].seed + i);
    assert.equal(r.id, "watch-fire");
    assert.equal(r.diff, "vigil");
    assert.equal(r.protocol, digest);
    assert.equal(old[i].protocol, ref);
    for (const k of ["seed", "diff", "won"]) assert.equal(r[k], old[i][k]);
    assert.equal(r.days.length, old[i].days.length);
    r.days.forEach((d, j) => checkDay(d, old[i].days[j]));
    return r.days
      .filter((d) => d.marks)
      .map((d) => ({
        ...d,
        seed: r.seed,
        clean: contrast(d.marks),
        clear: contrast(d.marks, (r) => r.cleared),
      }));
  });
  const rows = groups.flat();
  assert.ok(rows.length);
  const arm = (name) =>
    marksSummary(
      groups.map((a) =>
        a.map(({ night, marks: m }) => ({
          night,
          marks: {
            choice: m.choice,
            skull: { ...m.skull, ...m.skull[name] },
            flame: { ...m.flame, ...m.flame[name] },
          },
        })),
      ),
    );
  const examples = {};
  for (const field of ["bothNeeded", "eitherEnough", "strictReversal", "changed"]) {
    const r = rows.find((r) => r.clean[field]);
    if (r) examples[field] = { seed: r.seed, night: r.night, site: r.site, ...r.marks };
  }
  return {
    source,
    revision,
    protocolSha256: digest,
    sortedJsonlSha256: hash(runs),
    postsJsonlSha256: hash(old),
    firstSeed: runs[0].seed,
    lastSeed: runs.at(-1).seed,
    campaigns: runs.length,
    diff: "vigil",
    openings: total(runs, (r) => r.days.length),
    trials: 4 * rows.length,
    test: "Replay the two posts of the earlier Vigil experiment with the walker. Keep route, prior health, cards, inventory, level, other towers and walls fixed. Use the public gold warning for movement only in watch. React every 17 ticks. Change no tower aiming rules.",
    outcomes:
      "Clear means finish the night. Clean also requires no theft during it. Positive substitute means the benefit of walking to the fire falls when a tower covers it. Either enough requires clean only when one or both precautions are taken.",
    limits:
      "Pointwise 95% intervals use 2,000 bootstrap draws by seed. Results are conditional on the Double reaching a build with both marks. These are single fights and scripted controllers.",
    all: describe(groups),
    byNight: by(
      rows,
      (r) => r.night,
      (a) => ({
        n: a.length,
        changed: total(a, (r) => r.clean.changed),
        eitherEnough: total(a, (r) => r.clean.eitherEnough),
        bothNeeded: total(a, (r) => r.clean.bothNeeded),
        strictReversal: total(a, (r) => r.clean.strictReversal),
      }),
    ),
    watch: arm("watch"),
    ignore: arm("ignore"),
    examples,
  };
}
function main() {
  const { values, positionals } = parseArgs({
    options: { source: { type: "string" }, out: { type: "string" } },
    allowPositionals: true,
  });
  assert.equal(positionals.length, 2, "Expected watch-fire.jsonl and vigil-posts.jsonl");
  const read = (p) => fs.readFileSync(p, "utf8").trim().split("\n").map(JSON.parse);
  const r = report(...positionals.map(read), values.source);
  if (values.out) fs.writeFileSync(values.out, JSON.stringify(r, null, 2) + "\n");
  console.log(r.campaigns, r.openings, r.trials);
  console.table(r.all.cells);
  console.log(r.all.clean);
}
if (require.main === module) main();
module.exports = { contrast, checkDay, report, clean, describe };
