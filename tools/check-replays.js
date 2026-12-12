/* Replay the published pairs in a real browser. No recorded moves, hooks
   into a controller or replacement physics. Default to the full ledger.
   GAME_URL=http://127.0.0.1:8000/ BROWSER=webkit node tools/check-replays.js */
"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const { values } = parseArgs({
  options: {
    jobs: { type: "string", default: "2" },
    all: { type: "boolean" },
    offset: { type: "string", default: "0" },
    count: { type: "string" },
  },
});
const root = new URL("hunt/", process.env.GAME_URL || "http://127.0.0.1:8000/");
const report = require("../docs/run-reports/v23-mobile.json");
const { names } = require("../cathedral.js");
const { rng } = require("../balance.js");
const hash = (obj) => createHash("sha256").update(JSON.stringify(obj)).digest("hex");

function replay(seed) {
  const pair = GrimDuel.create(seed, "torment");
  for (let i = 0; !pair.over(); i++) {
    if (i > 100000) throw Error("Unresolved fight on " + seed);
    pair.step();
  }
  const { hunt, classic } = pair.games;
  const record = (s) => [
    s.seed,
    s.stats.nights.length,
    s.stats.hits,
    s.stats.cause,
    Math.round(Object.values(s.stats.received).reduce((a, b) => a + b, 0)),
    Math.round(s.time),
  ];
  let night;
  if (hunt.phase !== "win" || classic.phase !== "win") night = Math.min(hunt.wave, classic.wave);
  else {
    const hits = hunt.stats.nights.map((n, i) => n.hits + classic.stats.nights[i].hits);
    night = hits.indexOf(Math.max(...hits)) + 1;
  }
  return { hunt: record(hunt), classic: record(classic), map: hunt.map.name, night };
}

async function run(name) {
  const jobs = Number(values.jobs),
    offset = Number(values.offset),
    count = Number(values.count ?? report.spotlight.length - offset);
  assert.ok(Number.isInteger(jobs) && jobs > 0 && jobs <= 16);
  assert.ok(
    Number.isInteger(offset) &&
      offset >= 0 &&
      Number.isInteger(count) &&
      count > 0 &&
      offset + count <= report.spotlight.length,
  );
  const tasks = report.records.hunt
    .map((hunt, i) => ({
      hunt,
      classic: report.records.classic[i],
      map: names[Math.floor(rng(hunt[0])() * names.length)],
      night: report.spotlight[i],
    }))
    .slice(offset, offset + count);
  const output = new Array(tasks.length),
    errors = [];
  const browser = await require("playwright")[name].launch({ timeout: 90000 });
  try {
    let next = 0,
      done = 0;
    async function worker() {
      const p = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
      p.setDefaultTimeout(90000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(root.href, { waitUntil: "domcontentloaded" });
      await p.waitForSelector('#toggle[aria-label="Play"]');
      assert.equal(await p.evaluate(() => GrimDuel.sides.join("/")), "hunt/classic");
      while (next < tasks.length) {
        const i = next++,
          expected = tasks[i],
          seed = expected.hunt[0];
        const actual = await p.evaluate(replay, seed);
        output[i] = actual;
        if (hash(actual) !== hash(expected)) {
          console.error(name, "mismatch", seed, JSON.stringify({ expected, actual }));
          errors.push(seed);
        }
        done++;
        if (done % 16 === 0 || done === count)
          console.error(name, done + "/" + count + " pairs, " + errors.length + " errors");
      }
      await p.close();
    }
    await Promise.all(Array.from({ length: Math.min(jobs, count) }, worker));
    assert.deepEqual(errors, []);
    assert.deepEqual(output, tasks);
    return {
      browser: name,
      version: browser.version(),
      digest: report.digest,
      policy: report.policy,
      offset,
      pairs: count,
      games: count * 2,
      records: hash(output),
    };
  } finally {
    await browser.close();
  }
}
async function main() {
  if (!values.all) return run(process.env.BROWSER || "chromium");
  const math = createHash("sha256")
    .update(require("node:fs").readFileSync(require.resolve("../hunt/math.js")))
    .digest("hex");
  const receipts = [];
  for (const name of ["chromium", "firefox", "webkit"]) receipts.push(await run(name));
  return { math, receipts };
}
main()
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
