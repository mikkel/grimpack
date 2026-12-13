"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

test("returning players fetch the game, controls and stylesheet as one release", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const version = require("../package.json").version;
  // GitHub Pages may cache each URL independently. Files under assets/
  // (including Matter.js) have their own lifetimes.
  const files = new Set();
  for (const [, file, query] of html.matchAll(/(?:src|href)="([^/"?]+\.(?:css|js))([^"]*)"/g)) {
    assert.ok(fs.existsSync(path.join(root, file)), "missing " + file);
    assert.ok(!files.has(file), "duplicate " + file);
    files.add(file);
    assert.equal(query, "?v=" + version, file);
  }
  for (const key of ["game.js", "engine.js", "style.css"]) assert.ok(files.has(key), "unlinked " + key);
});

const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const tag = "?v=" + require("../package.json").version;

test("the hosted film, captions and chapter links follow the recorded runs", () => {
  const html = read("trailer/index.html");
  const { scenes } = require("../tools/record-trailer.js");
  const chapters = [...html.matchAll(/data-start="(\d+)" data-seed="(\d+)" data-night="(\d+)" data-at="(fork|\d+)"/g)];
  const cuts = Object.values(scenes);
  assert.equal(chapters.length, cuts.length);
  let duration = 0;
  for (const [i, [seed, night, seek, seconds]] of cuts.entries()) {
    assert.equal(+chapters[i][1], duration);
    assert.equal(+chapters[i][2], seed);
    assert.equal(+chapters[i][3], night);
    assert.equal(chapters[i][4], seek ? String(Math.round(60*seek)) : "fork");
    duration += seconds;
  }
  for (const file of ["../trailer.mp4", "small.webm", "sounds.vtt", "grasp.png", "grasp.webp", "dawns.js"]) {
    const ref = file === "grasp.png" ? "https://mikkel.github.io/grimpack/trailer/" + file : file;
    assert.ok(html.includes('"' + ref + tag + '"'), file);
    assert.ok(fs.statSync(path.join(root, "trailer", file)).size > 0);
  }
  const cues = [...read("trailer/sounds.vtt").matchAll(/^(\d\d):(\d\d\.\d{3}) --> (\d\d):(\d\d\.\d{3})$/gm)];
  assert.ok(cues.length > 0);
  let last = 0;
  for (const [, a, b, c, d] of cues) {
    const start = +a * 60 + +b,
      end = +c * 60 + +d;
    assert.ok(start >= last && start < end && end <= duration);
    last = end;
  }
  assert.equal(last, duration);
});

test("the comparison loads the versioned engine and the associated report", () => {
  const html = read("strategy/index.html");
  const links = [...html.matchAll(/(?:src|href)="([^"?]+\.(?:css|js))(\?[^"]*)?"/g)];
  assert.ok(links.some(([, file]) => file === "strategy/trials.js"));
  assert.ok(links.some(([, file]) => file === "engine.js"));
  for (const [, file, query] of links) {
    assert.ok(fs.existsSync(path.join(root, file)), file);
    if (!file.startsWith("assets/")) assert.equal(query, tag, file);
  }
  assert.ok(read("strategy/trials.js").includes(".json" + tag));
});

test("every published strategy has matched results and a sample from each map", () => {
  // Keep the historical evidence internally consistent.
  // Classic controls are checked by tools/audit.js. The current pack
  // has its own tests against both knights in tools/hunt-study.js.
  const report = require("../docs/run-reports/v22-balance.json");
  const plans = require("../docs/run-reports/v22-plans.json");
  const players = require("../docs/run-reports/v22-players.json");
  assert.equal(report.digest, plans.digest);
  assert.equal(report.digest, players.digest);
  assert.equal(report.search[report.selected], players.selected);
  assert.match(report.outcomes, /^[a-f0-9]{64}$/);
  assert.equal(report.timeouts, 0);
  assert.equal(report.count, 64);
  assert.equal(new Set(plans.samples.map((s) => s.name)).size, 4);
  let games = 0,
    nights = 0;
  for (const [mode, policies] of Object.entries(report.results)) {
    const reference = policies[report.selected];
    assert.equal(Object.keys(policies).length, 21);
    for (const [id, row] of Object.entries(policies)) {
      assert.match(row.record, /^[UW0-9]{64}$/);
      const chars = [...row.record];
      const win = (c) => c === "W" || c === "U";
      assert.equal(row.runs, report.count);
      assert.equal(row.wins, chars.filter(win).length);
      assert.equal(row.unbroken, chars.filter((c) => c === "U").length);
      assert.equal(row.paired.both, chars.filter((c, i) => win(c) && win(reference.record[i])).length);
      assert.equal(row.paired.thisOnly, row.wins - row.paired.both);
      assert.equal(row.paired.referenceOnly, reference.wins - row.paired.both);
      assert.equal(row.paired.neither, row.runs - row.wins - row.paired.referenceOnly);
      let entered = row.runs;
      for (const [i, night] of row.nights.entries()) {
        assert.equal(night.reached, entered);
        entered -= chars.filter((c) => +c === i).length;
        assert.equal(night.cleared, entered);
        nights += night.reached;
      }
      assert.equal(entered, row.wins);
      games += row.runs;
      for (const map of plans.samples) {
        assert.equal(row.byMap[map.name].runs, 16);
        const end = row.record[map.seed - report.seed];
        const boards = map[mode][id];
        assert.equal(boards.length, win(end) ? 10 : +end + 1);
        assert.equal(win(end) && boards.every((b) => !b.stolen), end === "U");
        for (const b of boards) {
          assert.equal(b.towers.length, b.damage.length);
          assert.match(b.fire, /^[01]{4}$/);
          if (b.target !== null) assert.equal(b.fire[b.target], "1");
        }
      }
    }
  }
  assert.equal(games, report.runs);
  assert.equal(nights, report.nights);
});

// A release links to two generated policy files. The viewer, study,
// training receipts and new game must all refer to those exact weights.
test("the viewer loads the same versioned renderer and game as the main page", () => {
  const html = read("hunt/index.html");
  const scripts = [...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))(\?[^"]*)?"/g)].map((m) => {
    assert.ok(fs.existsSync(path.join(root, m[1])), m[1]);
    if (!m[1].startsWith("assets/")) assert.equal(m[2], tag, m[1]);
    return m[1];
  });
  for (const file of [
    "engine.js",
    "hunt.js",
    "hunt-tracker.js",
    "hunt-policy.js",
    "tracking.js",
    "arena.js",
    "tools/tactician.js",
    "hunt/duel.js",
    "hunt/watch.js",
    "hunt/ledger.js",
    "hunt/math.js",
  ])
    assert.ok(scripts.includes(file), file);
  const game = read("index.html");
  assert.equal(scripts[0].endsWith(".css") ? scripts[1] : scripts[0], "hunt/math.js");
  assert.ok(game.includes("road/math.js"+tag));
  assert.ok(game.indexOf("road/math.js")<game.indexOf("balance.js"));
  assert.ok(game.includes("hunt/index.html" + tag));
  // Only the optional Ashen Double and the separate spectator are
  // allowed to drive the knight. Normal play uses player commands.
  assert.ok(game.includes("road/practice.js" + tag));
  assert.doesNotMatch(read("game.js"), /\b(?:Tactician|TestPlayer|RoadPlayer|RoadWitness)\b/);
  assert.match(read("road/practice.js"), /RoadPlayer\.create\("double"\)/);
  for (const route of ["index.html", "strategy/index.html", "hunt/index.html"]) {
    const body = read(route);
    assert.ok(body.indexOf("hunt-tracker.js") >= 0 && body.indexOf("hunt-tracker.js") < body.indexOf("hunt.js"));
    assert.ok(body.indexOf("hunt.js") < body.indexOf("engine.js"));
  }
});
test("the pack, player, tracker and held-out records agree", () => {
  const { createHash } = require("node:crypto");
  const { fingerprint } = require("../tools/audit.js");
  const digest = (s) => createHash("sha256").update(s).digest("hex");
  const tracker = require("../docs/run-reports/v23-tracker.json");
  const search = require("../docs/run-reports/v23-search.json");
  const original = require("../docs/run-reports/v23-hunt.json");
  const mobile = require("../docs/run-reports/v23-mobile.json");
  const sight = require("../docs/run-reports/v23-eyes.json");
  const playoff = require("../docs/run-reports/v23-playoff.json");
  const preferences = require("../hunt-policy.js");
  const player = require("../hunt/knight.js");
  assert.equal(tracker.modelSha256, digest(read("hunt-tracker.js")));
  assert.ok(tracker.maxParityErrorPixels < 0.001);
  assert.equal(search.player, "particle6");
  const recovery = require("../docs/run-reports/v23-recovery.json");
  assert.equal(search.previous, recovery.selected);
  assert.equal(recovery.previous, playoff.selected);
  assert.equal(recovery.prior, digest(read("docs/run-reports/v23-playoff.json")));
  assert.equal(search.prior, digest(read("docs/run-reports/v23-recovery.json")));
  assert.deepEqual(search.opponents, { original: false, mobile: true });
  assert.equal(recovery.recovered, true);
  assert.deepEqual(playoff.selectedWeights, playoff.candidates[playoff.selected].weights);
  assert.deepEqual(
    recovery.finalists.previous,
    playoff.selectedWeights.concat(Array(recovery.preferences.length - playoff.selectedWeights.length).fill(-1)),
  );
  assert.deepEqual(search.finalists.previous, recovery.selectedWeights.concat(Array(5).fill(-1)));
  assert.deepEqual(search.preferences.slice(0, -5), recovery.preferences);
  for (const s of [search, recovery]) {
    assert.deepEqual(s.playerPolicy, player);
    assert.equal(s.finalsGames, s === search ? 1792 : 768);
    assert.equal(s.validationGames, 1280);
    assert.equal(s.trainedGames, 1152);
    assert.equal(s.screenGames, 1408);
    assert.deepEqual(s.selectedWeights, s.finalists[s.selected]);
  }
  for (const row of Object.values(search.finals)) {
    assert.equal(row.games, 256);
    assert.equal(row.original.games, 128);
    assert.equal(row.mobile.games, 128);
    for (const metric of ["games", "kills", "activeKills", "damage", "lights", "wins", "hits", "seconds"])
      assert.equal(row[metric], row.original[metric] + row.mobile[metric]);
    assert.ok(row.activeKills <= row.kills);
    assert.equal(row.games, row.wins + row.lights + row.kills);
  }
  const score = (r) => r.original.activeKills + 2 * r.mobile.activeKills;
  const ranked = Object.entries(search.finals)
    .filter(([k]) => k !== "classic")
    .sort(
      ([, a], [, b]) =>
        score(b) - score(a) ||
        b.mobile.activeKills - a.mobile.activeKills ||
        b.damage / b.seconds - a.damage / a.seconds ||
        b.hits / b.seconds - a.hits / a.seconds,
    );
  assert.equal(ranked[0][0], search.selected);
  assert.deepEqual(search.selectedWeights, search.finalists[search.selected]);
  assert.deepEqual(search.playerPolicy, player);
  assert.equal(original.spotlight, undefined);
  assert.equal(mobile.spotlight.length, 320);
  mobile.spotlight.forEach((night, i) => {
    assert.ok(Number.isInteger(night) && night >= 1 && night <= 10);
    const first = Math.min(mobile.records.hunt[i][1], mobile.records.classic[i][1]);
    if (first !== 10) assert.equal(night, first + 1);
  });
  assert.ok(read("hunt/index.html").includes('data-source="docs/run-reports/v23-mobile.json' + tag + '"'));
  assert.equal(sight.quick, false);
  assert.equal(sight.digest, original.digest);
  assert.equal(original.digest, mobile.digest);
  assert.deepEqual(
    original.records.hunt.map((r) => r[0]),
    mobile.records.hunt.map((r) => r[0]),
  );
  for (const [report, eye] of [
    [original, sight.original],
    [mobile, sight.mobile],
  ]) {
    assert.equal(report.player, search.player);
    assert.equal(report.recovered, report === mobile);
    assert.equal(eye.recovered, report.recovered);
    assert.equal(eye.records.length, 64);
    assert.deepEqual(eye.records, report.records.hunt.slice(0, 64));
    assert.ok(eye.scored > 0 && eye.scored <= eye.forecasts);
    assert.deepEqual(
      eye.bySeed.map((x) => x.seed),
      eye.records.map((r) => r[0]),
    );
    assert.equal(
      eye.bySeed.reduce((s, r) => s + r.samples, 0),
      eye.scored,
    );
    assert.equal(eye.byCampaign.scored, eye.bySeed.filter((x) => x.samples > 0).length);
    assert.ok(eye.byCampaign.scored > 0);
    for (const key of Object.keys(eye.metrics)) {
      const sum = eye.bySeed.reduce((s, row) => s + row[key] * row.samples, 0);
      assert.ok(Math.abs(sum / eye.scored - eye.metrics[key].mean) < 0.0011);
      if (key !== "learned")
        assert.equal(
          eye.byCampaign[key].learnedCloser,
          eye.bySeed.filter((x) => x.samples > 0 && x.learned < x[key]).length,
        );
    }
    for (const metric of Object.values(eye.metrics)) {
      assert.ok(metric.within32 <= eye.scored && metric.median >= 0 && metric.mean >= 0);
    }
    assert.deepEqual(search.selectedWeights, preferences);
    assert.deepEqual(search.preferences, require("../hunt.js").names);
    assert.equal(report.weights, digest(JSON.stringify(player)));
    assert.equal(report.policy, digest(JSON.stringify(preferences)));
    if (process.env.VERIFY_RELEASE) {
      // The old study measured the cathedral release. Recompute its
      // original input hashes from that immutable revision. Bell Road
      // has its own simulation receipts and live compatibility replays.
      const { execFileSync } = require("node:child_process");
      const revision = "bbe97f17d21fa91090c446d38eef8943a8c71607";
      const source = file => execFileSync("git",["show",revision+":"+file],{cwd:root});
      assert.equal(
        search.digest,
        digest(
          fingerprint({ includePolicy: false, source }) +
            read("docs/run-reports/v22-players.json") +
            read("tools/train-hunt.py"),
        ),
      );
      assert.equal(report.digest, fingerprint({source}));
    }
    assert.match(report.outcomes, /^[a-f0-9]{64}$/);
    assert.equal(report.games, report === mobile ? 960 : 2880);
    assert.equal(report.quick, false);
    const g = require("../balance.js");
    const maps = require("../cathedral.js").names;
    const audit = require("../tools/hunt-study.js");
    const parse = (tag) =>
      report.records[tag].map(([seed, done, hits, cause, loss, seconds], i) => ({
        moving: report.lastNightMovingPct[tag][i],
        seed,
        map: maps[Math.floor(g.rng(seed)() * maps.length)],
        done,
        hits,
        cause,
        loss,
        seconds,
        win: done === 10,
      }));
    for (const k of ["classic", "noPredictor"]) {
      const a = parse("hunt"),
        b = parse(k),
        result = report.primary.comparison[k];
      assert.deepEqual(
        result.kill,
        audit.paired(a, b, (r) => !r.win && r.cause !== "Last light"),
      );
      assert.deepEqual(
        result.activeKill,
        audit.paired(a, b, (r) => !r.win && r.cause !== "Last light" && r.moving >= 5),
      );
      assert.deepEqual(
        result.anyLoss,
        audit.paired(a, b, (r) => !r.win),
      );
      assert.deepEqual(result.paired95, audit.intervals(a, b));
    }
    assert.equal(report.timeouts, 0);
    const trained = new Set();
    for (const [first, n] of [
      ...Object.values(tracker.splits),
      ...Object.values(search.splits),
      ...Object.values(recovery.splits),
      [401042, 24],
      [421975, 64],
      playoff.seeds,
      ...Object.values(playoff.candidates).flatMap((c) => Object.values(c.split)),
    ]) {
      for (let i = first; i < first + n; i++) {
        assert.ok(!trained.has(i));
        trained.add(i);
      }
    }
    const seeds = report.records.hunt.map((row) => row[0]);
    assert.equal(new Set(seeds).size, 320);
    for (const [seed] of report.records.hunt) assert.ok(!trained.has(seed));
    for (const tag of ["hunt", "classic", "noPredictor"]) {
      const r = report.records[tag];
      assert.deepEqual(
        r.map((x) => x[0]),
        seeds,
      );
      assert.equal(report.lastNightMovingPct[tag].length, 320);
      assert.ok(report.lastNightMovingPct[tag].every((x) => Number.isInteger(x) && x >= 0 && x <= 100));
      assert.equal(
        report.primary[tag].activeKills,
        parse(tag).filter((x) => !x.win && x.cause !== "Last light" && x.moving >= 5).length,
      );
      assert.equal(
        report.byNight[tag].reduce((n, row) => n + row.activeKills, 0),
        report.primary[tag].activeKills,
      );
      assert.equal(report.primary[tag].won, r.filter((x) => x[1] === 10).length);
      assert.equal(report.primary[tag].killed, r.filter((x) => x[3] && x[3] !== "Last light").length);
      assert.equal(report.primary[tag].lights, r.filter((x) => x[3] === "Last light").length);
      assert.equal(report.byNight[tag][9].cleared, report.primary[tag].won);
      assert.equal(report.byNight[tag][0].reached, 320);
      const sources = Object.values(report.bySource[tag]);
      assert.equal(
        sources.reduce((s, x) => s + x.kills, 0),
        report.primary[tag].killed,
      );
      assert.equal(
        sources.reduce((s, x) => s + x.damage, 0),
        r.reduce((s, x) => s + x[4], 0),
      );
    }
    for (const levels of Object.values(report.byMap))
      for (const m of Object.values(levels)) assert.equal(m.games, 80);
  }
  for (const mode of Object.values(original.transfer)) {
    assert.equal(Object.keys(mode).length, 8);
    for (const result of Object.values(mode))
      for (const tag of ["hunt", "classic"]) {
        const stat = result[tag];
        assert.equal(stat.games, 64);
        assert.equal(stat.won + stat.killed + stat.lights, 64);
      }
  }
});

function checkCaptions(file, seconds) {
  const captions = read(file);
  assert.ok(captions.startsWith("WEBVTT"));
  const time = (t) => t.split(":").reduce((s, v) => 60 * s + Number(v), 0);
  let end = 0;
  for (const [, a, b] of captions.matchAll(/([\d:.]+) --> ([\d:.]+)/g)) {
    assert.ok(time(a) >= end && time(b) > time(a) && time(b) <= seconds);
    end = time(b);
  }
  assert.ok(end >= seconds - 2);
}

test("both cuts of the recorded duel match the default spectator and its caption track", () => {
  const take = require("../docs/run-reports/v23-duel.json");
  const html = read("hunt/index.html");
  assert.ok(html.includes('value="' + take.seed + '"'));
  // This film remains the original v23 take. Its URLs and the
  // player use the current cache tag, its recording receipt is fixed.
  assert.equal(take.version, "23.0.0");
  assert.equal(require("node:crypto").createHash("sha256").update(read("docs/run-reports/v23-duel.json")).digest("hex"),
    "c25bdd102665764f6bd03a0cc467d7732b953060b7400533a01c875b196d2586");
  assert.equal(take.clip.seed, take.seed);
  assert.equal(take.clip.night, take.fall.night);
  assert.equal(take.hunt, "over");
  assert.equal(take.classic, "win");
  assert.ok(take.fall.cause && take.fall.cause !== "Last light");
  assert.equal(take.fall.other, "wave");
  assert.ok(take.fall.distance > 370 && take.fall.moving > 95 && take.fall.moving <= take.fall.ticks);
  assert.equal(take.fall.ticks, Math.min(450, take.fall.tick));
  assert.deepEqual(take.result.death, [take.fall.night, take.fall.tick, take.fall.cause]);
  assert.equal(take.proof, false);
  const notes = take.result.notes;
  assert.equal(notes[0].event, "eye");
  assert.equal(notes[0].at, 0);
  assert.equal(new Set(notes.map((n) => n.event)).size, notes.length);
  for (let i = 1; i < notes.length; i++) {
    const n = notes[i];
    assert.ok(n.text.length > 0 && take.fall.tactics[n.event] > 0);
    assert.ok(n.at - notes[i - 1].at >= 3000 && n.at < ((take.fall.tick - take.clip.start) * 1000) / 60);
  }
  const seconds = (take.clip.end - take.clip.start) / 60;
  assert.equal(take.result.frames, seconds * take.clip.fps);
  assert.equal(take.result.bytes, seconds * take.clip.rate * 2 * 4);
  assert.ok(take.result.peak > 0.01 && take.result.peak <= 1);
  for (const file of ["duel.mp4", "small.webm", "sounds.vtt", "duel.jpg"]) {
    assert.ok(html.includes("hunt/" + file + tag), file);
    assert.ok(fs.statSync(path.join(root, "hunt", file)).size > 150);
  }
  checkCaptions("hunt/sounds.vtt", seconds);
});

test("the three browser receipts match every paired trial and its chosen night", () => {
  const { createHash } = require("node:crypto");
  const hash = (x) => createHash("sha256").update(x).digest("hex");
  const report = require("../docs/run-reports/v23-mobile.json");
  const { math, receipts } = require("../docs/run-reports/v23-replays.json");
  const { names } = require("../cathedral.js"),
    { rng } = require("../balance.js");
  const rows = report.records.hunt.map((hunt, i) => ({
    hunt,
    classic: report.records.classic[i],
    map: names[Math.floor(rng(hunt[0])() * names.length)],
    night: report.spotlight[i],
  }));
  assert.equal(math, hash(read("hunt/math.js")));
  const recorded = hash(JSON.stringify(rows));
  assert.deepEqual(
    receipts.map((x) => x.browser),
    ["chromium", "firefox", "webkit"],
  );
  for (const b of receipts) {
    assert.equal(b.digest, report.digest);
    assert.equal(b.policy, report.policy);
    assert.equal(b.pairs, 320);
    assert.equal(b.games, 640);
    assert.equal(b.offset, 0);
    assert.equal(b.records, recorded);
  }
});

test("One hex changes one aim decision while both packs and knights keep playing", () => {
  const html = read("hunt/index.html");
  const recorded = require("../docs/run-reports/v23-hex.json");
  const take = require("../docs/run-reports/v23-duel.json");
  assert.equal(recorded.seed, take.seed);
  assert.equal(recorded.night, take.fall.night);
  assert.equal(recorded.hunt.at, take.fall.tick);
  assert.equal(recorded.hunt.cause, take.fall.cause);
  assert.equal(recorded.hunt.hits, take.hits[0]);
  const href = html.match(/id="inspect-cast" href="([^"]+)"/)[1].replaceAll("&amp;", "&");
  const link = new URL(href, "https://example.test/");
  assert.equal(link.pathname, "/hunt/index.html");
  assert.deepEqual(Object.fromEntries(link.searchParams), {
    mode: "torment",
    seed: String(recorded.seed),
    night: String(recorded.night),
    tick: String(recorded.tick),
  });
  const { hunt, base } = recorded;
  assert.equal(hunt.casts, 1);
  assert.equal(base.casts, 1);
  assert.deepEqual({ ...hunt.aim, used: base.aim.base, change: 0 }, base.aim);
  assert.equal(hunt.aim.change, -8.4);
  for (const x of [hunt, base]) {
    assert.equal(x.angles.length, 2);
    assert.equal(x.angles[0], x.aim.used);
    assert.ok(Math.abs(x.angles[1] - x.angles[0] - 30.6) < 0.001);
  }
  assert.equal(hunt.fired, base.fired);
  assert.equal(hunt.fired, 1170);
  assert.ok(hunt.fired > recorded.tick && recorded.tick > hunt.aim.sighting);
  assert.equal(hunt.hurt[0].primary, true);
  assert.equal(hunt.hurt[0].damage, 14);
  assert.equal(hunt.hurt[0].at, 1210);
  assert.deepEqual(base.hurt, []);
  assert.equal(base.phase, "win");
  assert.equal(hunt.phase, "over");
  for (const ext of ["mp4", "webm", "vtt", "jpg"]) {
    const file = "hunt/hex." + ext;
    assert.ok(html.includes(file + tag));
    assert.ok(fs.statSync(path.join(root, file)).size > 150);
  }
  checkCaptions("hunt/hex.vtt", 18);
  if (process.env.VERIFY_RELEASE) assert.deepEqual(require("../tools/one-hex.js")().finish(), recorded);
});

test("the Bell Road viewer and background comparisons run the same campaign as the player",()=>{
  const game=read("index.html");
  const movie=read("road/index.html");
  const trial=read("road/run-trials.js");
  const linked=(html)=>[...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))([^"]*)"/g)].map(([,file,version])=>{
    if(!file.startsWith('assets/'))assert.equal(version,tag,file);
    assert.ok(fs.existsSync(path.join(root,file)),file);
    return file;
  });
  const twin=linked(read("compare/index.html")).filter(x=>x.endsWith(".js"));
  const main=linked(game).filter(x=>x.endsWith(".js"));
  const view=linked(movie).filter(x=>x.endsWith(".js"));
  assert.deepEqual(twin,[...view.slice(0,view.indexOf("road/comparison.js")),"road/duels.js","compare/match.js","compare/watch.js"]);
  assert.ok(main.includes("road/duels.js"));
  assert.equal(view[0],"road/math.js");
  assert.equal(main[0],view[0]);
  const engine=main.slice(0,main.indexOf("engine.js")+1);
  const visible=main.slice(0,main.indexOf("arena.js")+1);
  assert.deepEqual(view.slice(0,visible.length),visible);
  const knight=["tools/bot.js","tools/tactician.js","hunt/knight.js","road/footwork.js","tools/road/player.js"];
  for(const list of [main,view])
    assert.deepEqual(list.filter(file=>knight.includes(file)),knight);
  for(const file of ["road/practice.js","road/echo.js"]){
    assert.ok(main.includes(file));
    assert.ok(!view.includes(file));
  }
  for(const file of ["road/witness.js","road/comparison.js"]){
    assert.ok(main.includes(file));
    assert.ok(view.includes(file));
  }
  for(const file of ["road/plans.js","road/floors.js","road/signals.js","road/watch.js"]){
    assert.ok(view.includes(file));
    assert.ok(!main.includes(file));
  }
  const loaded=[...trial.matchAll(/"\.\.\/([^"]+\.js)([^"]*)"/g)].map(([,file,version])=>{
    if(!file.startsWith("assets/"))assert.equal(version,tag,file);
    return file;
  });
  assert.deepEqual(loaded,[...engine,...knight,"road/witness.js"]);
  assert.ok(read("road/comparison.js").includes("road/run-trials.js"+tag));
  assert.ok(game.includes("road/index.html"+tag));
});
