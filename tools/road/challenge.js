/* Challenge the announced order against the knight that actually plays
   The Other Road. At a fork this is a conditional intervention, after
   choosing a road and before the pack opens. The player can respond
   freely to a different public warning. Nothing is fitted here. */
"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { isMainThread, parentPort } = require("node:worker_threads");
const { play, pool } = require("./study.js");
const { approach } = require("./raids.js");
const Player = require("./player.js");
const Engine = require("../../engine.js");
const Road = require("../../road/pilgrimage.js");
const Chapter = require("../../road/chapter.js");
const Raid = require("../../road/raid.js");
const Strategy = require("../../road/stratagem.js");
const forecast = require("../../road/nets.js").routed(require("../../road/trained.js").director);
const { round } = require("./statistics.js");
const cost = (s) => Object.values(s.stats.received).reduce((v, n) => v + n, 0);
const sum = (x, y) => x.reduce((v, w, i) => v + w * y[i], 0);

// Reconstruct the floor *before* the thief chose an entrance. Applying
// a new raid on top of the old one would leave some of its troops behind.
// Refresh the director's reading too. It is an input to the draft.
function alternatives(s, plan) {
  const offer = Road.options(s).find((o) => o.site.id === plan.site.id);
  const base = Chapter.choices(s, offer, {}, plan.proposal)[0];
  const { orders, mix, pick, neutral, matrix } = plan.strategy;
  assert.deepEqual(orders, Raid.options(s, base));
  const plans = orders.map((raid) => Raid.propose(s, base, raid));
  const read = Strategy.assess(plans.map((o) => Raid.features(s, o)));
  assert.deepEqual(read, matrix);
  const trials = plans.map((o) => {
    const q = plan.called ? Chapter.ringNow(s, o) : o;
    const features = Chapter.features(s, q);
    return { features, prediction: Array.from(forecast(features)), raid: q.raid };
  });
  assert.deepEqual(trials[pick].raid, plan.raid);
  assert.deepEqual(trials[pick].prediction, plan.prediction);
  assert.deepEqual(trials[pick].features, plan.features);
  return { trials, pick, neutral, beliefs: matrix.map((y) => round(sum(y, mix))) };
}

function signature(s) {
  return [
    s.phase,
    s.tick,
    s.player.hp,
    s.ashes,
    s.stats.stolen,
    s.stats.saves,
    s.stats.hits,
    cost(s),
    s.stats.dashes,
    s.stats.knells,
    s.kills,
  ];
}

function branch(job, saved, trial) {
  const current = { ...saved.current, ...trial };
  // The choice was made already. Only the public forecast and the
  // order are needed from here. Rebuild gates, tickets and enemy paths
  // from seed exactly as when continuing a normal save.
  delete current.strategy;
  delete current.council;
  const s = Engine.create({ checkpoint: JSON.stringify({ ...saved, current }) });
  const driver = Player.create(job.profile, job.route);
  const loss = cost(s);
  const { reading, cmd: first } = approach(s, driver, trial.raid);
  const tickets = s.forecast.tickets.length;
  const { labels, fallen, frames, draft } = reading;
  let cmd = first;
  while (s.phase === "wave" && s.tick < 60 * 150) {
    if (s.tick % driver.interval === 0) cmd = driver.steer(s);
    s.step(cmd);
    cmd.dash = cmd.knell = false;
  }
  if (s.phase === "wave") throw Error("Night did not resolve");
  const dead = +(s.phase === "dying" || s.phase === "over");
  const [tension, theft, damage, danger] = labels;
  return {
    signature: signature(s),
    row: {
      form: trial.raid.form,
      fire: trial.raid.j,
      gate: trial.raid.i,
      tickets,
      draft,
      posts: s.towers.map((t) => [t.type, t.level, t.x, t.y].join(",")).join("|"),
      pressure: round(sum(Strategy.utility, labels)),
      tension: round(tension),
      theft,
      damage: round(damage),
      danger: round(danger),
      before: fallen,
      dead,
      failure: +!!(dead || theft),
      loss: Math.round(cost(s) - loss),
      frames,
      duration: s.tick,
    },
  };
}

function challenge(job) {
  const visits = [];
  let current;
  const run = play(job, (s, phase) => {
    if (phase === "fork" && s.road.offers.length === 2) {
      const plan = Player.choose(s, job.route);
      current = { night: s.wave + 1, site: plan.site.id, early: !!plan.called, ...alternatives(s, plan) };
    } else if (phase === "entry" && current) {
      assert.equal(current.site, s.road.current.site.id);
      current.checkpoint = s.checkpoint();
    } else if (phase === "exit" && current) {
      current.original = signature(s);
      visits.push(current);
      current = null;
    }
  });
  const decisions = visits.map(({ checkpoint, trials, original, ...q }) => {
    const saved = JSON.parse(checkpoint);
    const cases = trials.map((trial, i) => {
      const check = branch(job, saved, trial);
      if (i === q.pick)
        assert.deepEqual(check.signature, original, "Failed to repeat announced order " + [job.seed, q.night]);
      return check.row;
    });
    assert.equal(cases.length, 4);
    assert.equal(new Set(cases.map((t) => t.tickets)).size, 1);
    return { ...q, cases };
  });
  return { ...job, won: run.won, decisions };
}

async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "7490020" },
      count: { type: "string", default: "180" },
      jobs: { type: "string", default: "4" },
      diff: { type: "string", default: "torment" },
      profile: { type: "string", default: "double" },
      route: { type: "string", default: "counsel" },
      output: { type: "string" },
      resume: { type: "boolean" },
    },
  });
  const batch = Array.from({ length: +v.count }, (_, i) => ({
    seed: +v.start + i,
    diff: v.diff,
    profile: v.profile,
    route: v.route,
  }));
  const done = new Set();
  if (v.resume && v.output && fs.existsSync(v.output)) {
    for (const line of fs.readFileSync(v.output, "utf8").trim().split("\n").filter(Boolean)) {
      const { seed, diff, profile, route } = JSON.parse(line);
      assert.deepEqual({ seed, diff, profile, route }, batch[seed - v.start]);
      assert.ok(!done.has(seed));
      done.add(seed);
    }
  }
  const out = v.output ? fs.createWriteStream(v.output, { flags: v.resume ? "a" : "w" }) : process.stdout;
  const start = Date.now(),
    remaining = batch.filter((j) => !done.has(j.seed));
  let completed = 0;
  if (remaining.length)
    await pool(
      remaining,
      +v.jobs,
      (row) => {
        out.write(JSON.stringify(row) + "\n");
        if (++completed % 4 === 0 || completed === remaining.length)
          console.error(completed + "/" + remaining.length, Math.round((Date.now() - start) / 1000) + "s");
      },
      __filename,
    );
  if (v.output) out.end();
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(challenge(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { challenge, branch, alternatives };
