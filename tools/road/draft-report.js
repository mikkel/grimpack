/* Compare Tonight and Last bell on the *same* open hands. The f32
   observations have no future labels or knowledge of the knight's own
   pick. All replies after the intervention follow the original policy. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { createHash } = require("node:crypto");
const { total, by, mean, intervals } = require("./statistics.js");
const Embers = require("../../road/embers.js");
const { heldOut } = require("./held-out.js");
const { commitment } = require("./player.js");
const { CARDS } = require("../../balance.js");
const models = require("../../road/trained.js");

const average = (rows, f) => total(rows, f) / rows.length;
const value = (out, weights) => total(weights, (w, i) => out[i] * w);
function read(buffer, seed, compare = Embers.forecast) {
  const width = 115,
    context = 55,
    heads = 16,
    tail = 15,
    stride = 4 * (width + heads + tail);
  assert.deepEqual(
    [0, 4, 8].map((i) => buffer.readUInt32LE(i)),
    [width, heads, heads + tail],
  );
  assert.equal((buffer.length - 12) % stride, 0);
  const records = [];
  let offset = 12;
  const take = (n) =>
    Array.from({ length: n }, () => {
      const x = buffer.readFloatLE(offset);
      offset += 4;
      assert.ok(Number.isFinite(x));
      return x;
    });
  while (offset < buffer.length) {
    const hand = { context: take(context), effects: [] },
      rows = [];
    const begin = offset;
    // The option count follows the inputs and outcomes of the first card.
    const n = buffer.readFloatLE(begin + 4 * (width - context + heads + 3));
    assert.ok(n === 3 || n === 4);
    let night, usual, paid;
    for (let i = 0; i < n; i++) {
      if (i > 0) assert.deepEqual(take(context), hand.context);
      hand.effects.push(take(width - context));
      const y = take(heads),
        meta = take(tail);
      if (!i) {
        night = meta[2];
        usual = meta[7];
        paid = meta[8];
        assert.equal(Math.round(hand.context[1] * 10), night);
        assert.ok(Number.isInteger(night) && night >= 1 && night <= 9);
        assert.ok(Number.isInteger(usual) && usual >= 0 && usual < n);
        assert.ok([0, 1].includes(paid));
      }
      assert.deepEqual(meta.slice(0, 5), [seed, records.length, night, n, i]);
      assert.deepEqual(meta.slice(7, 9), [usual, paid]);
      assert.equal(hand.effects[i][meta[5]], 1);
      assert.ok(y[0] <= y[8] && [0, 1].includes(y[8]));
      rows.push({
        card: CARDS[meta[5]].id,
        tonight: value(y, Embers.costs),
        last: value(y, Embers.future),
        death: y[0],
        theft: y[1],
        damage: meta[10],
        lost: y[8],
        dark: y[10] * 4,
        missed: Math.round(y[9] * (11 - night)),
      });
    }
    const report = compare(hand, night);
    const { now, late } = report;
    const pick = { now: now.index, late: late.index, usual, combined: commitment(report, night, usual) };
    const uniform = Object.fromEntries(
      Object.keys(rows[0])
        .filter((k) => k !== "card")
        .map((k) => [k, average(rows, (r) => r[k])]),
    );
    records.push({ seed, night, paid, mode: hand.context[0] ? "torment" : "vigil", pick, uniform, rows });
  }
  assert.equal(offset, buffer.length);
  return records;
}
const metrics = ["tonight", "last", "death", "theft", "damage", "lost", "dark", "missed"];
function result(d, key) {
  return key === "uniform" ? d.uniform : d.rows[d.pick[key]];
}
function scores(hands) {
  const policies = ["uniform", "usual", "now", "late", "combined"];
  const switching = (f, g) => total(hands, (h) => h.pick[f] !== h.pick[g]);
  return {
    hands: hands.length,
    seeds: new Set(hands.map((r) => r.seed)).size,
    trials: total(hands, (r) => r.rows.length),
    winnerChanges: total(hands, (h) => h.uniform.lost > 0 && h.uniform.lost < 1),
    disagreement: switching("now", "late"),
    changesToPlan: switching("usual", "combined"),
    averages: Object.fromEntries(
      policies.map((key) => [
        key,
        Object.fromEntries(metrics.map((k) => [k, mean(hands, (h) => result(h, key)[k])])),
      ]),
    ),
  };
}
function difference(groups, a, b) {
  const deltas = Object.fromEntries(metrics.map((k) => [k, (h) => result(h, a)[k] - result(h, b)[k]]));
  const all = groups.flat();
  const swing = (a, b) => total(all, (h) => result(h, a).lost < result(h, b).lost);
  return {
    from: b,
    to: a,
    hands: all.length,
    ...(b === "uniform" ? {} : { gained: swing(a, b), lost: swing(b, a) }),
    mean: Object.fromEntries(metrics.map((k) => [k, mean(all, deltas[k])])),
    bootstrap95: intervals(groups, deltas),
  };
}
function report(groups) {
  const all = groups.flat();
  const changed = groups.map((g) => g.filter((d) => d.pick.now !== d.pick.late));
  return {
    overall: scores(all),
    byMode: by(all, (r) => r.mode, scores),
    byNight: by(all, (r) => r.night, scores),
    byPrice: by(all, (r) => (r.paid ? "ash" : "free"), scores),
    compared: [
      difference(groups, "now", "uniform"),
      difference(groups, "late", "uniform"),
      difference(groups, "now", "usual"),
      difference(groups, "late", "usual"),
      difference(groups, "late", "now"),
      difference(groups, "combined", "usual"),
    ],
    whenReadingsDiffer: { ...scores(changed.flat()), contrast: difference(changed, "late", "now") },
  };
}
function main() {
  const { values: v } = parseArgs({
    options: { work: { type: "string" }, source: { type: "string" }, out: { type: "string" } },
  });
  assert.ok(v.work && v.source, "Expected --work and --source");
  assert.match(v.source, /^[0-9a-f]{40}$/);
  assert.ok(Embers.through && Embers.ready);
  const { start, count } = heldOut("vow");
  const digest = createHash("sha256");
  const groups = Array.from({ length: count }, (_, j) => {
    const raw = fs.readFileSync(path.join(v.work, "vow-" + (j + start) + ".f32"));
    digest.update(raw);
    return read(raw, j + start);
  });
  const data = {
    source: v.source,
    modelSHA256: Object.fromEntries(
      ["embers", "vow"].map((k) => [k, createHash("sha256").update(JSON.stringify(models[k])).digest("hex")]),
    ),
    start,
    count,
    rawSHA256: digest.digest("hex"),
    design:
      "One intervention per recorded hand. Future policies fixed. Each hand carries equal weight. Resample whole seeds 2,000 times for paired percentile intervals.",
    choices: {
      uniform: "Mean of every option",
      usual: "Pick under the historical controller",
      now: "Tonight",
      late: "Last bell",
      combined: "Use the live Double’s margin rule with the historical controller’s pick as the plan",
    },
    metrics: {
      tonight: "Weighted cost to dawn",
      last: "Weighted cost to the end",
      death: "Defeat tonight",
      theft: "Theft tonight",
      damage: "Damage tonight",
      lost: "Defeat by the end",
      dark: "Final number of dark fires",
      missed: "Nights left unfinished",
    },
    direction:
      "Lower is better. Mean differences are to minus from. Gained and lost count changes in final victory.",
    ...report(groups),
  };
  const output = JSON.stringify(data, null, 2) + "\n";
  if (v.out) fs.writeFileSync(v.out, output);
  else process.stdout.write(output);
}
if (require.main === module) main();
module.exports = { read, report };
