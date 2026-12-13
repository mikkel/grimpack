/* A report can be internally consistent yet belong to the old game.
   Check its provenance, then the joins between independent experiments. */
"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  { createHash } = require("node:crypto");
const { revision } = require("../tools/road/revision.js");
const served = revision();
const read = (id) => require("../docs/run-reports/v24-" + id + ".json");
const sum = (a, f = (x) => x) => a.reduce((s, v) => s + Number(f(v)), 0);
const keys = (o) => Object.keys(o).sort();
const reportSet = [
  "players",
  "race",
  "changes",
  "policies",
  "forks",
  "challenge",
  "posts",
  "vigil-posts",
  "watch",
  "routing",
  "moves",
  "escapes",
];
const raw = (p) => fs.readFileSync(require.resolve(p), "utf8").replaceAll("\r\n", "\n");
test("all campaign studies ran the same simulation and served bundle", () => {
  const original = read("players").source;
  assert.match(original, /^[a-f0-9]{40}$/);
  for (const id of reportSet) {
    const r = read(id);
    assert.equal(r.source, original, id);
    assert.deepEqual(r.revision, served, id);
    assert.match(r.sortedJsonlSha256, /^[a-f0-9]{64}$/, id);
  }
  const posts = require("../tools/road/posts.js").protocol();
  assert.equal(read("posts").protocol, posts);
  assert.equal(read("vigil-posts").protocol, posts);
  assert.equal(read("watch").protocolSha256, require("../tools/road/watch-fire.js").digest);
  assert.equal(read("race").protocolSha256, require("../tools/road/race-report.js").protocol);
  assert.equal(read("escapes").protocolSha256, require("../tools/road/escapes.js").protocol());
  assert.equal(
    read("moves").protocolSha256,
    createHash("sha256").update(raw("../tools/road/paired-moves.js")).digest("hex"),
  );
});
test("a live ParticleGAN forward for every released network in every engine", () => {
  const manifest = read("models"),
    live = read("live"),
    weights = require("../road/trained.js");
  const { sha } = require("../tools/road/bundle.js");
  assert.deepEqual(keys(live.models), keys(weights));
  assert.deepEqual(keys(manifest), keys(weights));
  assert.equal(keys(weights).length, 18);
  assert.equal(live.particleGAN.commit, "0ee34a042146c8cfda9e0200783870b6b33eee83");
  assert.equal(live.particleGAN.pythonFiles, 230);
  assert.ok(raw("../tools/road/pg_source.py").includes(live.particleGAN.sha256));
  for (const [name, m] of Object.entries(weights)) {
    const r = manifest[name],
      o = live.models[name];
    assert.equal(r.trainer, name === "masonry" ? "ParticleGAN unified_v17" : "ParticleGAN e22_routed");
    assert.equal(o.sha256, sha(m));
    assert.equal(o.sha256, r.sha256);
    assert.equal(m.format, "f32le");
    assert.equal(o.particles, name === "masonry" ? 256 : 12);
    assert.equal(o.changedFromInit, o.particles);
    assert.equal(o.samples, 96);
    assert.ok(o.calls >= o.samples);
    if (name !== "masonry") assert.ok(o.routingEffect.outputsChanged > 0);
  }
  assert.equal(
    sum(Object.values(live.models), (r) => r.calls),
    58301,
  );
  assert.equal(
    sum(live.runs, (r) => r.nights),
    28,
  );
  assert.deepEqual(live.clients.map((c) => c.runtime.split(" ")[0]).sort(), [
    "chromium",
    "firefox",
    "node",
    "webkit",
  ]);
  for (const client of live.clients) {
    assert.equal(client.compared, 96 * 18);
    assert.equal(client.maxDifferenceFromNode, 0);
    assert.ok(
      client.maxRoutingError < 4.45e-7 && client.maxCodeError < 2.51e-6 && client.maxOutputError < 5.4e-7,
    );
  }
});
test("the public menus and fights exercised every served network at game speed", () => {
  const study = read("live");
  for (const client of study.clients.slice(1)) {
    const browser = client.runtime.split(" ")[0];
    const live = read("play-" + browser);
    assert.equal(live.site, "https://mikkel.github.io/grimpack/?mode=vigil&seed=255");
    assert.equal(new URL(".", live.site).href, client.site);
    assert.equal(live.runtime, client.runtime);
    assert.deepEqual(live.particleGAN, study.particleGAN);
    assert.deepEqual(live.upstream, study.upstream);
    assert.deepEqual(keys(live.models), keys(study.models));
    assert.deepEqual(
      live.runs.map((r) => r.stage),
      [
        "Cinder Gate",
        "Pack 1",
        "Tower, chain and team",
        "Night 1 and dawn",
        "Compare the roads",
        "Pack 2",
        "Night 2 and result",
      ],
    );
    for (const [id, m] of Object.entries(live.models)) {
      assert.equal(m.sha256, study.models[id].sha256);
      assert.equal(
        m.calls,
        sum(live.runs, (r) => r.counts[id] || 0),
      );
      assert.ok(m.calls > 0);
      assert.equal(m.samples, Math.min(m.calls, 96));
      assert.ok(m.output.max < 1e-4);
      if (id !== "masonry") assert.ok(m.routing.max < 1e-4 && m.code.max < 1e-4);
    }
  }
});

test("rosters remain paired on the same seed range and include early deaths", () => {
  for (const [key, n, first, arms] of [
    ["players", 160, 6910010, 14],
    ["changes", 128, 7110300, 20],
    ["policies", 180, 7940800, 9],
  ]) {
    const report = read(key),
      names = Object.keys(report.difficulty);
    const policies = require("../tools/road/" + (key === "changes" ? "comparisons" : key) + ".json");
    assert.deepEqual(report.policies, policies);
    assert.equal(policies.length, arms);
    assert.equal(report.campaigns, n * arms * names.length);
    for (const mode of names) {
      const t = report.difficulty[mode];
      assert.deepEqual([t.firstSeed, t.lastSeed], [first, first + n - 1]);
      for (const { id } of report.policies) {
        const a = t.arms[id],
          b = t.pairedMinusBaseline[id];
        assert.equal(a.played, n);
        // Only the named pacing profiles have full night breakdowns.
        if (id === report.base) assert.ok(a.byNight);
        if (a.byNight) {
          assert.equal(a.byNight[1].reached, n);
          assert.equal(a.byNight[10]?.cleared ?? 0, a.wins);
          for (let j = 2; j <= 10; j++)
            assert.equal(a.byNight[j]?.reached ?? 0, a.byNight[j - 1]?.cleared ?? 0);
          assert.equal(
            a.reached,
            sum(Object.values(a.byNight), (r) => r.reached),
          );
        }
        assert.equal(a.wins + sum(Object.values(a.byCause)), n);
        if (id !== report.base) {
          assert.equal(b.pairs, n);
          assert.equal(b.onlyVariant - b.onlyBaseline, a.wins - t.arms[report.base].wins);
        }
      }
    }
  }
  const hard = read("players").difficulty.torment;
  assert.deepEqual(
    ["reader", "keep", "double"].map((k) => hard.arms[k].wins),
    [115, 88, 146],
  );
  assert.equal(read("policies").difficulty.torment.arms.unaided.wins, 131);
});
test("a race scores the same player journeys and stops at the first death", () => {
  const battle = read("players"),
    result = read("race");
  assert.equal(battle.sortedJsonlSha256, result.sortedJsonlSha256);
  for (const mode of ["torment", "vigil"]) {
    const { races } = result.difficulty[mode],
      t = battle.difficulty[mode].arms;
    assert.deepEqual(keys(races), keys(t));
    for (const [k, v] of Object.entries(races)) {
      assert.equal(v.survived, t[k].wins);
      assert.equal(v.won, v.beatOnPoints + v.winAfterDoubleFell);
      assert.ok(v.won + v.draw <= t[k].wins);
      const n = v.nights;
      assert.equal(n.total, n.you + n.double + n.tied);
      assert.ok(n.total <= Math.min(t.double.reached, t[k].reached));
      assert.equal(n.total, sum(Object.values(n.by)));
    }
    assert.equal(races.double.won, 0);
    assert.equal(races.double.draw, t.double.wins);
    assert.equal(races.double.nights.total, races.double.nights.tied);
  }
  assert.equal(result.difficulty.vigil.races.reader.won, 45);
  assert.equal(result.difficulty.torment.races.reader.won, 29);
});
test("the escape search starts from the original player nights and proves every success", () => {
  const report = read("escapes"),
    roster = read("players");
  assert.equal(report.playersJsonlSha256, roster.sortedJsonlSha256);
  assert.equal(report.campaigns, 320);
  assert.equal(report.fell.nights, 114);
  assert.equal(report.robbedOnClear.nights, 136);
  for (const [mode, c] of Object.entries(report.difficulty)) {
    const original = roster.difficulty[mode].arms[c.id];
    assert.equal(c.played, original.reached);
    assert.equal(c.fell.nights, original.played - original.wins);
    for (const v of [c.fell, c.robbedOnClear]) {
      assert.equal(v.missing, 0);
      assert.equal(v.recovered + v.fourSeconds, v.demonstrated);
      assert.equal(v.demonstrated, sum(Object.values(v.byStart)));
      assert.equal(v.demonstrated, sum(Object.values(v.firstMove)));
    }
  }
});
test("fork, placement and theft studies have a full set of replies", () => {
  const f = read("forks").site,
    p = f.survivalPatterns;
  assert.equal(f.forks, sum(Object.values(p)));
  assert.equal(f.mix, f.forks - p["0000"] - p["1111"]);
  assert.equal(f.strictReversals, p["0110"] + p["1001"]);
  assert.equal(
    f.onlyOneClear,
    sum(["0001", "0010", "0100", "1000"], (x) => p[x]),
  );
  assert.equal(f.anySurvivor, f.chosen + f.misses);
  assert.deepEqual([f.forks, f.mix, f.strictReversals], [986, 205, 22]);
  const c = read("challenge");
  assert.equal(c.decisions, sum(Object.values(c.orders)));
  assert.equal(c.trials, c.decisions * 4);
  assert.equal(c.trials, 5040);
  for (const k of ["posts", "vigil-posts"]) {
    const r = read(k);
    assert.equal(r.trials, 4 * r.all.dawns);
    assert.equal(r.all.sameDraft, r.all.dawns);
    assert.equal(r.comparisonFights, r.trials + 2 * r.singleTower.pairs);
  }
  const w = read("watch"),
    v = read("vigil-posts");
  assert.equal(w.postsJsonlSha256, v.sortedJsonlSha256);
  assert.equal(w.openings, v.all.dawns);
  assert.equal(w.all.pairs, v.singleTower.pairs);
  assert.equal(w.trials, 4 * w.all.pairs);
  assert.equal(w.all.clean.counts.eitherEnough, 257);
});
test("individual decisions reproduce the live arm in the separate combat experiment", () => {
  const r = read("routing"),
    m = read("moves");
  for (const x of [r, m]) assert.equal(x.bundleSha256, served.modelsSha256);
  assert.equal(m.routingJsonlSha256, r.sortedJsonlSha256);
  for (const k of ["firstSeed", "lastSeed", "campaigns", "diff", "profile", "route", "openings"])
    assert.equal(m[k], r[k]);
  assert.equal(r.openings, 1793);
  assert.deepEqual(m.reads, r.outcomes.live.reads);
  assert.equal(m.routing.target.changed, 8706);
  assert.equal(m.routing.call.n, m.reads.calls);
  assert.equal(m.routing.sight60.n, m.reads.pursuit);
  assert.ok(m.errorsByTarget.knight60.comparisons.inertia.meanReduction > 0);
  for (const s of ["fixedKnight", "fixedPack", "fixedBoth"]) {
    const { survives, comparedWithLive: c } = r.outcomes[s];
    assert.equal(r.outcomes.live.survives - survives, c.liveSurvivesAlone - c.fixedSurvivesAlone);
  }
});
test("workers used for the race and the decision inspector load the versioned trial engine", () => {
  const tag = "?v=" + require("../package.json").version;
  for (const [file, worker] of [
    ["decisions", "run-decisions"],
    ["race-board", "run-race"],
  ]) {
    assert.ok(raw("../road/" + file + ".js").includes("road/" + worker + ".js" + tag));
    const body = raw("../road/" + worker + ".js");
    assert.ok(body.includes("run-trials.js" + tag));
    for (const [, f, v] of body.matchAll(/"([a-z-]+\.js)(\?v=[^"]+)"/g)) {
      assert.equal(v, tag);
      assert.ok(raw("../road/" + f).length);
    }
  }
});
