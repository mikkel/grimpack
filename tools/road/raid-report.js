/* A separate look at held-out, same-dawn attacks. These files contain
   actual outcomes only up to the theft or rescue. Compare the announced
   thief order at a fixed initial belief to the same rollout before the
   attacks were learned. Later moves in the campaign belong in study.js. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const Strategy = require("../../road/stratagem.js");
const Raid = require("../../road/raid.js");
const Nets = require("../../road/nets.js");
const { contest } = require("../../road/survey.js");
const { total, by, mean, intervals } = require("./statistics.js");

const dot = (a, b) => total(a, (x, j) => x * b[j]);
const average = (a) => total(a) / a.length;
const argmin = (a) => a.indexOf(Math.min(...a));
const min = (row) => Math.min(...row);
const max = (row) => Math.max(...row);
const transpose = (a) => a[0].map((_, i) => a.map((row) => row[i]));
const uniform = [0.25, 0.25, 0.25, 0.25];

// Did the same two defenders swap rank? A tie is neither a win nor
// a loss. Count the board once, however many pairs traded places.
function reversal(m, margin) {
  for (let i = 0; i < m[0].length; i++)
    for (let j = 0; j < i; j++) {
      const difference = m.map((row) => row[i] - row[j]);
      if (max(difference) >= margin && min(difference) <= -margin) return true;
    }
  return false;
}
function information(truth) {
  // Rows maximize pressure. Columns minimize it. A visible order allows
  // the player to respond, so its security value is max(row minima).
  const open = max(truth.map(min));
  const fixed = min(transpose(truth).map(max));
  const mixed = contest(truth, 1536);
  const limit = min(transpose(truth).map(average));
  const reaction = average(truth.map(min));
  assert.ok(mixed.lower <= mixed.upper + 1e-8);
  assert.ok(open <= fixed + 1e-8 && reaction <= limit + 1e-8);
  return {
    open,
    fixed,
    duality: fixed - open,
    mixed: mixed.value,
    bracket: mixed.upper - mixed.lower,
    uniformFixed: limit,
    uniformResponse: reaction,
    gain: limit - reaction,
    trade: reversal(truth, 0.05),
  };
}
function solve(cells, hard, night, forms, mix = Strategy.prior) {
  const matrix = (f) => cells.map((row) => row.map(f));
  const actual = matrix((o) => dot(Strategy.utility, o.y));
  const projected = matrix((o) => o.pressure ?? dot(Strategy.utility, o.estimated));
  const stolen = matrix((o) => o.y[1]);
  const fallen = matrix((o) => o.fell);
  const choice = Strategy.compare(projected, mix, hard, night).pick;
  const saves = cells[choice].map((o) => +(!o.fell && !o.y[1]));
  const alive = cells[choice].filter((o) => !o.fell).map((o) => o.y[1]);
  const guess = argmin(projected[choice]),
    ideal = argmin(actual[choice]);
  const base = dot(actual[0], mix);
  const played = dot(actual[choice], mix);
  const safest = actual[choice][ideal];
  const oracle = max(actual.map((r) => dot(r, mix)));
  const focus = Raid.styles.map((_, j) => {
    const habit = mix.map((z, i) => 0.4 * z + 0.6 * +(i === j));
    const predict = Strategy.compare(projected, habit, hard, night).pick;
    return { sensitive: predict !== choice, value: actual[predict][j], start: actual[choice][j] };
  });
  return {
    hard,
    night,
    choice: forms[choice],
    guess,
    base,
    played,
    safest,
    oracle,
    blind: dot(
      actual.map((row) => dot(row, mix)),
      uniform,
    ),
    estimated: dot(projected[choice], mix),
    bestFixed: min(transpose(actual).map(average)),
    answered: actual[choice][guess],
    harm: dot(matrix((o) => o.y[2])[choice], mix),
    harmBase: dot(matrix((o) => o.y[2])[0], mix),
    stolen: dot(stolen[choice], mix),
    stolenBase: dot(stolen[0], mix),
    fallen: dot(fallen[choice], mix),
    fallenBase: dot(fallen[0], mix),
    success: stolen[choice][guess],
    canSave: max(saves) === 1,
    cleanSwing: max(saves) !== min(saves),
    livingSwing: alive.length > 1 && min(alive) !== max(alive),
    mixedTheft: max(stolen[choice]) !== min(stolen[choice]),
    flip: reversal(stolen, 1),
    theoretical: information(actual),
    change: focus.some((o) => o.sensitive),
    columns: Raid.styles.map((name, j) => ({
      name,
      selected: actual[choice][j],
      steal: stolen[choice][j],
      base: actual[0][j],
      guess: j === guess,
      favorable: actual[choice][j] === safest,
      solo: actual[choice].filter((v) => v <= actual[choice][j]).length === 1,
      strongHabit: focus[j].value - focus[j].start,
    })),
  };
}
function load(buffer, read) {
  const header = [0, 4, 8].map((i) => buffer.readUInt32LE(i));
  assert.deepEqual(header, [84, 4, 10]);
  const [n, m, tail] = header;
  const size = (n + tail) * 4;
  assert.equal((buffer.length - 12) % (16 * size), 0);
  const games = [];
  for (let p = 12; p < buffer.length; p += 16 * size) {
    const rows = [],
      forms = [],
      obs = [];
    let night, hard;
    for (let i = 0; i < 4; i++) {
      const row = [];
      for (let j = 0; j < 4; j++) {
        const offset = p + (i * 4 + j) * size;
        const input = Array.from({ length: n + tail }, (_, k) => buffer.readFloatLE(offset + 4 * k));
        assert.ok(input.every(Number.isFinite));
        const x = input.slice(0, n),
          y = input.slice(n, n + m);
        assert.ok(y.every((v) => v >= 0 && v <= 1));
        const [here, arm, style, fell, order] = input.slice(n + m);
        night ??= here;
        hard ??= !!x[1];
        forms[i] ??= order;
        assert.deepEqual(
          [night, i, j, hard, forms[i], x[n - 4 + j], x[4 + order]],
          [here, arm, style, !!x[1], order, 1, 1],
        );
        if (!j) obs.push(x.slice(0, 80));
        else assert.deepEqual(obs[i], x.slice(0, 80));
        row.push({ y, fell });
      }
      rows.push(row);
    }
    assert.equal(new Set(forms).size, 4);
    assert.equal(forms[0], 0);
    const pressure = Strategy.assess(obs, read);
    for (const [i, row] of rows.entries()) for (const [j, cell] of row.entries()) cell.pressure = pressure[i][j];
    games.push(solve(rows, hard, night, forms));
  }
  return games;
}
function summary(rows) {
  const av = (group, keys) => Object.fromEntries(keys.map((k) => [k, mean(group, (x) => x[k])]));
  return {
    boards: rows.length,
    matches: 16 * rows.length,
    attack: av(rows, [
      "blind",
      "base",
      "played",
      "estimated",
      "oracle",
      "safest",
      "answered",
      "harm",
      "harmBase",
      "stolen",
      "stolenBase",
      "fallen",
      "fallenBase",
    ]),
    forms: Object.fromEntries(Raid.names.map((name, i) => [name, total(rows, (x) => x.choice === i)])),
    byDefense: by(
      rows.flatMap((x) => x.columns),
      (o) => o.name,
      (group) => av(group, ["base", "selected", "steal", "favorable", "solo", "guess", "strongHabit"]),
    ),
    limits: av(
      rows.map((x) => x.theoretical),
      ["open", "mixed", "fixed", "duality", "bracket", "uniformFixed", "uniformResponse", "gain"],
    ),
    swungByPlacement: total(rows, (x) => x.mixedTheft),
    savePossible: total(rows, (x) => x.canSave),
    savedAndAliveVaried: total(rows, (x) => x.cleanSwing),
    theftVariedAmongSurvivors: total(rows, (x) => x.livingSwing),
    reversedTheft: total(rows, (x) => x.flip),
    reversedPressure: total(rows, (x) => x.theoretical.trade),
    changedByHabit: total(rows, (x) => x.change),
  };
}
function report(work, model, start, count) {
  const digest = createHash("sha256"),
    read = Nets.routed(model);
  const campaigns = Array.from({ length: count }, (_, i) => {
    const b = fs.readFileSync(path.join(work, "raid-" + (start + i) + ".f32"));
    digest.update(b);
    const group = load(b, read);
    assert.ok(group.length && group.length <= 7);
    // Same public menu and decoder, with the learned particles forced
    // to contribute equally. Feed both decisions the recorded outcomes,
    // before considering what a later knight might do in response.
    const equal = load(b, (x) => read.inspect(x, true).uniform);
    assert.equal(group.length, equal.length);
    return group.map((row, i) => ({ ...row, equal: equal[i] }));
  });
  const rows = campaigns.flat();
  return {
    experiment: "84ba026b07d9b4c56bb66b470b9ab3206c24cee4",
    firstSeed: start,
    lastSeed: start + count - 1,
    seeds: count,
    sha256: digest.digest("hex"),
    model: createHash("sha256").update(JSON.stringify(model)).digest("hex"),
    objective: Strategy.utility,
    prior: Strategy.prior,
    styles: Raid.styles,
    ...summary(rows),
    equalShares: {
      changedAttack: total(rows, (x) => x.choice !== x.equal.choice),
      changedDecision: total(rows, (x) => x.choice !== x.equal.choice || x.guess !== x.equal.guess),
      value: mean(rows, (x) => x.equal.played),
      theft: mean(rows, (x) => x.equal.stolen),
    },
    bootstrap95: intervals(campaigns, {
      offerMinusEqual: (x) => x.played - x.equal.played,
      theftMinusEqual: (x) => x.stolen - x.equal.stolen,
      offerMinusOriginal: (x) => x.played - x.base,
      theftMinusOriginal: (x) => x.stolen - x.stolenBase,
      predictedReplyMinusPrior: (x) => x.answered - x.played,
      changedTheft: (x) => x.mixedTheft,
      changeAmongSurvivors: (x) => x.livingSwing,
      reversals: (x) => x.theoretical.trade,
      answerGain: (x) => x.theoretical.gain,
      strongHabitGain: (x) => average(x.columns.map((column) => column.strongHabit)),
    }),
    replicates: 2000,
    difficulty: by(rows, (x) => (x.hard ? "torment" : "vigil"), summary),
    byNight: by(rows, (x) => x.night, summary),
  };
}
if (require.main === module) {
  const { values: v } = parseArgs({
    options: {
      work: { type: "string" },
      start: { type: "string", default: "713968" },
      count: { type: "string", default: "96" },
      out: { type: "string" },
      model: { type: "string" },
    },
  });
  const model = v.model ? JSON.parse(fs.readFileSync(v.model, "utf8")) : require("../../road/trained.js").raid;
  const result = report(v.work, model, Number(v.start), Number(v.count));
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(result, null, 2) + "\n");
  const { byNight, difficulty, ...brief } = result;
  console.log(brief);
  console.table(
    Object.entries(byNight).map(([night, o]) => ({
      night,
      n: o.boards,
      ...o.forms,
      attack: o.attack.played,
      baseline: o.attack.base,
      stolen: o.attack.stolen,
      preventable: o.swungByPlacement,
      flip: o.reversedTheft,
    })),
  );
}
module.exports = { reversal, information, load, solve, summary, report };
