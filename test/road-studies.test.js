"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { bootstrap, intervals } = require("../tools/road/statistics.js");
const { reversal, information, solve } = require("../tools/road/raid-report.js");
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
test("the value of a visible thief order differs from a hidden simultaneous move", () => {
  const a = information([
    [1, 0],
    [0, 1],
  ]);
  close(a.open, 0);
  close(a.fixed, 1);
  assert.ok(Math.abs(a.mixed - 0.5) < 0.02 && a.bracket < 0.05);
  close(a.uniformResponse, 0);
  close(a.uniformFixed, 0.5);
  assert.equal(
    reversal(
      [
        [1, 0],
        [0, 1],
      ],
      1,
    ),
    true,
  );
  assert.equal(
    reversal(
      [
        [1, 1],
        [0, 1],
      ],
      1,
    ),
    false,
  );
  assert.equal(
    reversal(
      [
        [0.5, 0.4],
        [0.3, 0.31],
      ],
      0.05,
    ),
    false,
  );
  const b = information([
    [0.8, 0.45],
    [0.5, 0.34],
  ]);
  close(b.open, 0.45);
  close(b.fixed, 0.45);
  close(b.gain, 0);
  assert.equal(b.trade, false);
});
test("a post hoc response is kept separate from one the model could actually choose", () => {
  const rows = [
    [0, 1, 0, 0],
    [1, 0, 1, 1],
    [1, 1, 0, 0],
    [0, 1, 1, 0],
  ];
  const cells = rows.map((row) =>
    row.map((stolen) => ({ y: [0, stolen, 0, 0], estimated: [0, 1 - stolen, 0, 0], fell: 0 })),
  );
  const data = solve(cells, true, 8, [0, 3, 2, 1]);
  assert.equal(data.flip, true);
  assert.equal(data.canSave, true);
  close(data.safest, 0);
  close(data.answered, 0.32);
  assert.ok(data.played >= data.safest && data.played <= data.oracle);
});
test("intervals sample whole campaigns and never detach the replies from their dawn", () => {
  const got = intervals(
    [
      [0.8, 0.2],
      [0.4, 0.6],
    ],
    { p: (x) => x },
  );
  assert.deepEqual(got.p, [0.5, 0.5]);
  assert.deepEqual(
    bootstrap(
      [
        [10, 1],
        [1, 1],
      ],
      ["p"],
    ).p,
    [0.1, 1],
  );
  assert.deepEqual(
    intervals([[0.2], [0.5, 0.5]], { a: (x) => x }),
    intervals([[0.2], [0.5, 0.5]], { a: (x) => x }),
  );
  assert.throws(() => bootstrap([[1, NaN]], ["x"]));
});

test("the raid solver centers pressure across attacks, separately for each defense", () => {
  const S = require("../road/stratagem.js");
  const obs = [1, 2, 3, 4].map((i) => new Array(80).fill(0.02 * i));
  const actual = obs.map((_, i) => [0, 1, 2, 3].map((j) => (1 + i + j) / 12));
  let n = 0;
  const predictions = S.assess(obs, (x) => {
    assert.equal(x.length, 104);
    const i = n++;
    assert.equal(x[0], obs[i][0]);
    close(x[80], (obs[i][0] - 0.05) * 2);
    const row = actual[i];
    return [...row.flatMap((v) => [v, v, v, v]), ...row.map((v, j) => v + 0.33 * j)];
  });
  assert.equal(n, 4);
  predictions.forEach((row, i) => row.forEach((p, j) => close(p, actual[i][j])));
  const flat = S.assess(obs, () => [...new Array(16).fill(0.45), 1, 2, 3, 4]);
  for (const x of flat.flat()) close(x, 0.45);
});
test("identical first-night build rules share belief and no reply is excluded", () => {
  const S = require("../road/stratagem.js");
  const x = new Array(27).fill(0);
  const read = () => [-1, 1, 0.3, 0];
  const first = S.evidence(x, read);
  assert.ok(first.every((v) => v > 0));
  close(first[0], first[1]);
  close(
    first.reduce((a, b) => a + b),
    1,
  );
  x[1] = 0.8;
  const later = S.evidence(x, read);
  assert.ok(later[1] > later[2] && later[2] > later[0]);
  assert.deepEqual(S.habits({ stats: { nights: [] } }), S.prior);
  assert.deepEqual(S.habits({ stats: { nights: [{ formation: { footprint: x } }] } }, { habits: false }), S.prior);
});
