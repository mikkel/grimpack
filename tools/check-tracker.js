/* Check the one-second guesses made by actual hunters, once the pack is
   frozen. Keep even a miss followed by a turn into fog. The only censored
   forecasts are those whose target time falls after the last combat frame. */
"use strict";
const assert = require("node:assert/strict");
const { play } = require("./trials.js");
const { fingerprint } = require("./audit.js");
const { plan } = require("./hunt-study.js");
const { seen, interval } = require("../tracking.js");
const { leadScale } = require("../docs/run-reports/v23-tracker.json");
const { HZ } = require("../engine.js");
const methods = ["still", "velocity", "fittedLead", "learned"];
const round = (x) => Number(x.toFixed(3));

function observe(job) {
  const errors = [];
  const samples = new Map();
  let issued = 0;
  const game = play(job, (s) => {
    if (!s.tick) samples.clear();
    if (s.tick % interval === 1) {
      const eye = s.hunt.forecast;
      if (!eye) return;
      // The observer runs before engine.step, so this order was issued
      // in the preceding tick, from an even earlier sighting.
      assert.equal(s.tick - 1 - eye.at, interval);
      const origin = samples.get(eye.at);
      assert.ok(origin?.visible && !origin.eye);
      origin.eye = { x: eye.x, y: eye.y };
      issued++;
    }
    if (s.tick % interval) return;
    const { x, y } = s.player;
    const visible = !s.map.fog(x, y) && s.enemies.some((e) => seen(s.map, e, x, y));
    const from = s.tick - HZ;
    samples.set(s.tick, { x, y, visible });
    const start = samples.get(from);
    if (!start?.eye) return;
    const prev = samples.get(from - interval);
    const dx = prev?.visible ? start.x - prev.x : 0,
      dy = prev?.visible ? start.y - prev.y : 0;
    const scale = Math.min(HZ / interval, 225 / (Math.hypot(dx, dy) || 1));
    const err = (gain) => Math.hypot(start.x + gain * scale * dx - x, start.y + gain * scale * dy - y);
    errors.push([err(0), err(1), err(leadScale[1]), Math.hypot(start.eye.x - x, start.eye.y - y)]);
  });
  const forecasts = game.nights.reduce((n, night) => n + night.hunt.forecasts, 0);
  // A terminal strike can prevent the last observation callback.
  assert.ok(forecasts >= issued && forecasts <= issued + game.nights.length);
  return { forecasts, errors, record: [game.seed, game.done, game.hits, game.cause, game.loss, game.seconds] };
}

// No two sightings within a campaign are independent test games. Keep
// the seed-level means so each campaign can carry equal weight too.
function summaries(measures) {
  const bySeed = measures.map(({ record, errors }) => {
    const row = { seed: record[0], samples: errors.length };
    for (const [j, name] of methods.entries())
      row[name] = errors.length ? round(errors.reduce((sum, r) => sum + r[j], 0) / errors.length) : null;
    return row;
  });
  const scored = bySeed.filter((r) => r.samples > 0);
  const byCampaign = { scored: scored.length };
  for (const name of methods) {
    byCampaign[name] = {
      mean: scored.length ? round(scored.reduce((t, r) => t + r[name], 0) / scored.length) : null,
      ...(name === "learned" ? {} : { learnedCloser: scored.filter((r) => r.learned < r[name]).length }),
    };
  }
  return { bySeed, byCampaign };
}

function run(recovered, quick) {
  const jobs = plan(quick, recovered)
    .filter((t) => t.id === "particle/hunt" && t.diff === "torment")
    .slice(0, 64);
  const measures = jobs.map(observe);
  const errors = measures.flatMap((m) => m.errors);
  const metrics = {};
  for (const [i, name] of methods.entries()) {
    const values = errors.map((row) => row[i]).sort((a, b) => a - b);
    const mid = values.length >> 1;
    metrics[name] = {
      mean: round(values.reduce((a, b) => a + b, 0) / values.length),
      median: round((values[mid] + values[(values.length - 1) >> 1]) / 2),
      within32: values.filter((v) => v <= 32).length,
    };
  }
  return {
    recovered,
    forecasts: measures.reduce((n, m) => n + m.forecasts, 0),
    scored: errors.length,
    metrics,
    ...summaries(measures),
    records: measures.map((m) => m.record),
  };
}

if (require.main === module) {
  const quick = process.argv.includes("--quick");
  const digest = fingerprint();
  const data = {
    digest,
    quick,
    seconds: 1,
    player: "particle6",
    mode: "torment",
    original: run(false, quick),
    mobile: run(true, quick),
  };
  assert.equal(fingerprint(), digest);
  console.log(JSON.stringify(data, null, 2));
}
module.exports = { observe, run, summaries };
