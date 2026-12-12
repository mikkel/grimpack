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
  const chapters = [...html.matchAll(/data-start="(\d+)" data-seed="(\d+)"/g)];
  const cuts = Object.values(scenes);
  assert.equal(chapters.length, cuts.length);
  let duration = 0;
  for (const [i, [seed, , , seconds]] of cuts.entries()) {
    assert.equal(+chapters[i][1], duration);
    assert.equal(+chapters[i][2], seed);
    duration += seconds;
  }
  for (const file of ["../trailer.mp4", "small.webm", "sounds.vtt", "grasp.png"]) {
    assert.ok(html.includes('"' + file + tag + '"'), file);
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
  // Keep the historical evidence internally consistent. Verifying that
  // *current* game rules match the release is the job of tools/audit.js.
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
