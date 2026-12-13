/* Time only the live 60 Hz game step, pressure reading and optional
   guide. Time for art, sound synthesis, controls, setup and the next
   map is separate. These are local diagnostics, never an FPS promise. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const pw = require("playwright");
const browser = process.env.BROWSER || "chromium";
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));

function measure({ seed, guide, mode }) {
  const s = GrimEngine.create({ seed, difficulty: mode, campaign: true });
  const pilot = RoadPlayer.create("double", "counsel");
  const cue = RoadSteps.create();
  const banks = new Map(Object.entries(RoadModels).map(([name, m]) => [m, { name, calls: 0 }]));
  const names = () =>
    Object.fromEntries([...banks.values()].filter((b) => b.calls).map((b) => [b.name, b.calls]));
  const frames = [],
    pressure = [],
    outgoing = [],
    dawnForwards = [],
    proposals = [],
    forwards = [];
  let active = false,
    count = 0,
    peakFoes = 0;
  const listen = (m) => {
    if (active) {
      banks.get(m).calls++;
      count++;
    }
  };
  const trace = [];
  RoadNets.withObserver(listen, () => {
    for (let i = 0; i < 10; i++) {
      if (s.phase === "road") {
        const pick = pilot.choose(s);
        if (!s.travel(pick.site.id, !!pick.called)) throw Error("Bad turn");
      }
      pilot.build(s);
      let cmd;
      if (s.phase !== "wave" || s.tick !== 0) throw Error("Bad dawn");
      while (s.phase === "wave" && s.tick < 9000) {
        // A controller outside the timed section stands in for the user.
        if (s.tick % pilot.interval === 0) cmd = pilot.steer(s);
        const foes = s.enemies.length;
        count = 0;
        active = true;
        const start = performance.now();
        s.step(cmd);
        const left = s.phase !== "wave";
        RoadPremonition.listen(s);
        const ready = performance.now();
        if (guide) cue.read(s, true);
        const end = performance.now();
        active = false;
        cmd.dash = cmd.knell = false;
        if (left) {
          outgoing.push(end - start);
          dawnForwards.push(count);
          continue;
        }
        frames.push(end - start);
        if (foes >= 18) pressure.push(end - start);
        if (guide && s.tick % pilot.interval === 0) proposals.push(end - ready);
        forwards.push(count);
        peakFoes = Math.max(peakFoes, foes);
      }
      if (s.phase === "wave") throw Error("Stalled encounter");
      trace.push([s.map.name, s.tick, s.kills, s.player.hp, s.lights.slice(), s.stats.received]);
      if (s.phase !== "road") break;
    }
  });
  function describe(values) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    const at = (p) => +values[Math.floor(p * (values.length - 1))].toFixed(3);
    return {
      count: values.length,
      mean: +(values.reduce((a, b) => a + b) / values.length).toFixed(4),
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      max: at(1),
    };
  }
  return {
    guide,
    trace,
    peakFoes,
    combatMs: describe(frames),
    crowdedMs: describe(pressure),
    guideMs: describe(proposals),
    exitMs: describe(outgoing),
    perTick: describe(forwards),
    perExit: describe(dawnForwards),
    callsIncludingDawn: names(),
  };
}
async function run() {
  const engine = await pw[browser].launch();
  try {
    const errors = [];
    const page = await engine.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base.href, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(() => window.RoadSteps && window.RoadPlayer && window.GrimEngine);
    const tests = [];
    for (const [seed, order] of [
      [3358202, [false, true]],
      [100, [true, false]],
    ]) {
      const runs = [];
      for (const guide of order) {
        const result = await page.evaluate(measure, { seed, guide, mode: "torment" });
        const { trace, ...cost } = result;
        console.log(
          browser,
          seed,
          trace.length + " nights",
          guide ? "guide" : "solo",
          "p95 ms",
          cost.combatMs.p95,
          "crowded",
          cost.crowdedMs?.p95,
          "dawn",
          cost.exitMs.p95,
          "peak forwards per tick",
          cost.perTick.max,
        );
        if (runs.length) assert.deepEqual(trace, runs[0].trace);
        assert.equal(!!cost.callsIncludingDawn.footwork, guide);
        assert.ok(cost.callsIncludingDawn.pulse > 0 && cost.callsIncludingDawn.pursuit > 0);
        runs.push(result);
      }
      tests.push({ seed, runs });
    }
    assert.ok(tests.some((t) => t.runs[0].trace.length === 10));
    assert.deepEqual(errors, []);
    if (process.env.PACE)
      fs.writeFileSync(
        process.env.PACE,
        JSON.stringify({ runtime: browser + " " + engine.version(), tests }, null, 2) + "\n",
      );
  } finally {
    await engine.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
