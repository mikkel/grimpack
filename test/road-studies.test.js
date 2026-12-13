"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { bootstrap, intervals } = require("../tools/road/statistics.js");
const { reversal, information, solve } = require("../tools/road/raid-report.js");
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
test("later pack formations count even if the first night had no orders", () => {
  const { huntCounts } = require("../tools/road/report.js");
  assert.deepEqual(
    huntCounts([{ hunt: { pursuit: 4 } }, { hunt: { feints: 2 } }, {}, { hunt: { feints: 1, rushes: 4 } }]),
    { pursuit: 4, feints: 3, rushes: 4 },
  );
});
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
  assert.equal(data.livingSwing, true);
  assert.equal(
    solve(
      cells.map((row) => row.map((o) => ({ ...o, fell: 1 - o.y[1] }))),
      true,
      8,
      [0, 3, 2, 1],
    ).canSave,
    false,
  );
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

test("a resumed matrix keeps matched seeds and checks changed policies", () => {
  const { signature, remaining } = require("../tools/road/study.js");
  const a = { seed: 81, diff: "vigil", profile: "reader", id: "original" };
  const b = { ...a, id: "steady", route: "careful" };
  const result = JSON.stringify({ ...a, configHash: signature(a) }) + "\n";
  assert.deepEqual(remaining([a, b], result + '{"seed":'), { jobs: [b], clean: result });
  assert.throws(() => remaining([a, { ...a, route: "read" }]));
  assert.throws(() => remaining([{ ...a, route: "read" }, b], result));
  assert.throws(() => remaining([a, b], result + result));
  const { identify, measured, revision } = require("../tools/road/revision.js");
  const old = { ...JSON.parse(result), revision: { ...revision(), modelsSha256: "older weights" } };
  const existing = measured(JSON.parse(result));
  assert.match(existing.revision.simulationSha256, /^[0-9a-f]{64}$/);
  assert.match(existing.revision.modelsSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(identify([existing, measured(b)]), revision());
  assert.equal(identify([a, b]), undefined);
  assert.throws(() => identify([existing, b]), /different/);
  assert.throws(() => remaining([a, b], JSON.stringify(old) + "\n"), /different/);
});
test("paired comparisons include fallen campaigns and keep their deaths in the denominator", () => {
  const { paired } = require("../tools/road/report.js");
  const campaign = (seed, won) => ({
    seed,
    won,
    diff: "torment",
    lost: 0,
    done: won ? 10 : 2,
    hurt: 90,
    nights: Array.from({ length: won ? 10 : 3 }, () => ({ hot: 0.7, quiet: 3, cuts: 0, shots: 4, landed: 2 })),
  });
  const a = [campaign(7, true), campaign(8, true)];
  const b = [campaign(7, false), campaign(8, true)];
  const v = paired(a, b);
  assert.equal(v.onlyBaseline, 1);
  assert.equal(v.change.wins, -0.5);
  assert.equal(v.change.done, -4);
  assert.equal(v.change.loss, 10.5);
  assert.deepEqual(v.bootstrap95.wins, [-1, 0]);
  assert.throws(() => paired(a, b.reverse()));
});

test("the road counts repeated companies together and gives each a separate warning", () => {
  const vm = require("node:vm");
  const fs = require("node:fs");
  const window = {};
  const Raid = require("../road/raid.js");
  vm.runInNewContext(fs.readFileSync(require.resolve("../road/timetable.js"), "utf8"), { window, RoadRaid: Raid });
  const T = window.RoadTimetable;
  const band = [
    { id: "3.0", home: "The Bone Quay", name: "Wraiths", count: 4 },
    { id: "4.1", home: "Chapel of Hands", name: "Wraiths", count: 5 },
  ];
  const forecast = {
    doors: [{ name: "North" }, { name: "East" }],
    tickets: band.map(({ id }, edge) => ({
      company: id,
      leader: true,
      elite: true,
      arrive: 240 + 300 * edge,
      edge,
    })),
  };
  const plan = { chief: "abbot", band, forecast };
  const at = (tick) => T.returning({ tick, road: { current: plan } });
  assert.equal(T.company(band), "9 wraiths");
  assert.equal(at(59), "");
  assert.equal(at(60), "North in 3s · The Bone Quay");
  assert.equal(at(239), "North in 1s · The Bone Quay");
  assert.equal(at(240), "");
  assert.equal(at(480), "East in 1s · Chapel of Hands");
  assert.equal(at(540), "");
  assert.equal(T.returning({ tick: 60, road: { current: { ...plan, chief: null } } }), "");
});

test("a useful placement choice needs a living answer and a saved fire", () => {
  const { measure } = require("../tools/road/ground-report.js");
  const line = (loss, fire, death) => ({ loss, seconds: 18, hot: 0.3, y: [loss / 88, fire, death, 0.2, 0.05, 0] });
  const a = line(29, 0, 0),
    b = line(14, 1, 0),
    c = line(12, 0, 1);
  const board = measure([a, b, a, c]);
  assert.equal(board.cleanSwing, 1);
  assert.equal(board.kept, 0.5);
  assert.equal(board.safest, board.adapt);
  assert.equal(board.trade, true);
  assert.equal(board.hpRange, 17);
  const bad = measure([b, b, c, c]);
  assert.equal(bad.contest, 1);
  assert.equal(bad.cleanSwing, 0);
  assert.equal(bad.possible, 0);
  assert.equal(bad.trade, false);
  const good = measure([a, a, a, a]);
  assert.equal(good.contest, 0);
  assert.equal(good.safest, good.peak);
  assert.equal(good.costOfStaying, 0);
});

test("the announced raid faces an adaptive Double on every row, including short and fatal runs", () => {
  const { report } = require("../tools/road/challenge-report.js");
  const base = { diff: "torment", route: "counsel", profile: "double", won: false };
  const decision = {
    night: 2,
    pick: 2,
    neutral: 2,
    early: false,
    beliefs: [0.2, 0.4, 0.6, 0.4],
    cases: [0, 3, 1, 2].map((form) => ({
      form,
      tickets: 56,
      pressure: form / 5,
      tension: 0.25,
      draft: ["a", "a", "b", "b"][form],
      fire: form % 2,
      posts: form < 3 ? "bell,1,50,60" : "bell,1,120,85",
      theft: +(form === 3),
      before: +(form === 1),
      dead: +(form === 1),
      failure: form % 2,
      loss: form * 10,
      danger: 0.1,
      damage: 0.4,
    })),
  };
  const rows = [
    { ...base, seed: 2, decisions: [decision] },
    { ...base, seed: 1, decisions: [] },
  ];
  const stats = report(rows);
  assert.deepEqual(report(rows.slice().reverse()), stats);
  assert.equal(stats.campaigns, 2);
  assert.equal(stats.trials, 4);
  assert.equal(stats.orders.Escort, 1);
  assert.equal(stats.vsUniform.pressure, -0.1);
  assert.equal(stats.vsPrior.pressure, 0);
  assert.equal(stats.announced.failure, 1);
  assert.equal(stats.uniform.failure, 0.5);
  assert.equal(stats.vsUniform.theft, -0.25);
  assert.equal(stats.vsUniform.dead, 0.75);
  assert.equal(stats.distinctDraft, 1);
  assert.equal(stats.distinctPosts, 1);
  assert.equal(stats.failureChanged, 1);
  assert.throws(() => report([rows[0], rows[0]]));
  decision.cases[1].tickets++;
  assert.throws(() => report(rows));
});

test("Follow the trainer’s test seeds when a collection grows and reject train/test overlap", () => {
  const { heldOut } = require("../tools/road/held-out.js");
  const models = { fake: {} };
  const seedIntervals = { train: [[10, 15]], guard: [[15, 16]], validation: [[16, 17]], test: [[17, 21]] };
  const fake = { seedIntervals, sha256: require("node:crypto").createHash("sha256").update("{}").digest("hex") };
  const get = () => heldOut("fake", { fake }, models);
  assert.deepEqual(get(), { start: 17, count: 4, sha256: fake.sha256 });
  seedIntervals.test[0][0] = 14;
  assert.throws(get, /overlapping/);
  seedIntervals.test[0][0] = 17;
  models.fake.extra = 1;
  assert.throws(get, /Model differs/);
});

test("the whole-road comparisons change one Double decision at a time", () => {
  const policies = require("../tools/road/policies.json");
  const { profiles } = require("../tools/road/player.js");
  const varied = (row) => ({ ...profiles[row.profile], ...row.config, route: row.route });
  const [base, ...arms] = policies;
  const reference = varied(base);
  assert.equal(base.id, "double");
  assert.equal(reference.route, "counsel");
  const changed = (row) => Object.keys(reference).filter((k) => varied(row)[k] !== reference[k]);
  assert.deepEqual(
    Object.fromEntries(arms.map((row) => [row.id, changed(row).sort()])),
    {
      noRescore: ["reconsider"],
      noChain: ["chain"],
      noFootwork: ["footwork"],
      noDraft: ["prefer"],
      tonightOnly: ["prefer"],
      noReply: ["terrain"],
      readRoute: ["route"],
      unaided: ["chain", "footwork", "prefer", "reconsider", "route", "terrain"],
    },
  );
  assert.equal(profiles.noReply.terrain, profiles.reader.terrain);
  assert.equal(typeof profiles.tonightOnly.prefer, "function");
  assert.equal(profiles.unaided.purchase, profiles.double.purchase);
});
