/* Read the ParticleGAN observations out of the actual page and compare
   its weights with the committed release. Extra draws never enter the
   run. Python can replay BROWSER_CAPTURE against the training library. */
"use strict";
const pw = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { instrument, annotate } = require("./road/observations.js");
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const browser = process.env.BROWSER || "chromium";
function campaign({ seed, diff, route, profile }) {
  const s = GrimEngine.create({ seed, difficulty: diff, campaign: true });
  const p = RoadPlayer.create(profile, route);
  const start = performance.now();
  const trace = [];
  for (let i = 0; i < 10; i++) {
    if (s.phase === "road") {
      const pick = p.choose(s);
      if (!s.travel(pick.site.id, !!pick.called)) throw Error("Illegal road choice");
    }
    const plan = s.road.current;
    p.build(s);
    if (s.phase !== "wave" || s.wave !== i + 1) throw Error("Invalid build");
    let cmd;
    while (s.phase === "wave" && s.tick < 9000) {
      RoadPremonition.listen(s);
      if (s.tick % p.interval === 0) cmd = p.steer(s);
      s.step(cmd);
      cmd.dash = cmd.knell = false;
    }
    if (s.phase === "wave" || !Number.isFinite(s.player.hp + s.kills)) throw Error("Stalled battle");
    trace.push([
      plan.site.id,
      plan.proposal,
      +!!plan.called,
      s.tick,
      s.kills,
      Math.round(s.player.hp),
      s.lights.filter(Boolean).length,
    ]);
    if (s.phase !== "road") break;
  }
  return {
    seed,
    diff,
    route,
    profile,
    nights: trace.length,
    trace,
    milliseconds: Math.round(performance.now() - start),
  };
}
async function check() {
  const b = await pw[browser].launch();
  const errors = [];
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.addInitScript(instrument, { limit: 96 });
    await page.goto(base.href, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(
      () => window.RoadPlayer && window.GrimEngine && window.readForwards && window.RoadPremonition,
      null,
      { timeout: 60000 },
    );
    const runs = [];
    for (const [i, seed] of [3358200, 3358201, 3358202].entries()) {
      const run = await page.evaluate(campaign, {
        seed,
        diff: i ? "torment" : "vigil",
        profile: i === 1 ? "touch" : "double",
        route: i === 1 ? "early" : "counsel",
      });
      console.log(browser, run.seed, run.nights, run.milliseconds + " ms");
      runs.push(run);
    }
    assert.ok(runs.some((r) => r.nights >= 5));
    const data = annotate(await page.evaluate(() => window.readForwards()));
    assert.deepEqual(errors, []);
    const runtime = browser + " " + b.version();
    const site = base.protocol === "file:" ? "file" : base.origin + base.pathname;
    const out = process.env.BROWSER_CAPTURE;
    if (out) fs.writeFileSync(out, JSON.stringify({ runs, data, runtime, site }));
    const counts = Object.values(data);
    console.log(
      runtime,
      site,
      counts.length,
      "live networks",
      counts.reduce((a, r) => a + r.calls, 0),
      "forwards",
      counts.reduce((a, r) => a + r.observations.length, 0),
      "exact readbacks",
    );
  } finally {
    await b.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
