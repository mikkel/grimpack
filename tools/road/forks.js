/* Paired interventions. Clone a real dawn, change exactly one fork,
   then let the same controller play up through the next boss. Each job
   follows its original trajectory to later decisions. No new layout or
   pack roll is permitted for the intervention. */
"use strict";
const { parseArgs } = require("node:util");
const fs = require("node:fs");
const { parentPort, isMainThread } = require("node:worker_threads");
const { play, pool } = require("./study.js");
const Player = require("./player.js");
const sum = (a, key) => a.reduce((v, r) => v + r[key], 0);
function result(c, night, stop) {
  const nights = c.nights.filter((z) => z.night >= night && z.night <= stop);
  const first = nights[0],
    last = nights.at(-1);
  return {
    cleared: last.night === stop && last.done,
    passed: nights.filter((n) => n.done).length,
    first: first.done,
    stolen: first.stolen,
    firstMin: first.min,
    firstOut: first.hpOut,
    entry: first.hp,
    blows: first.loss,
    fires: sum(nights, "stolen"),
    boss: last.night === stop ? last.loss : null,
    finale: last.night === stop ? last.debt : null,
    min: Math.min(...nights.map((r) => r.min)),
    hp: last.done ? last.hpOut : 0,
    loss: sum(nights, "loss"),
    spells: sum(nights, "spells"),
    bound: sum(nights, "binds"),
    cuts: sum(nights, "cuts"),
    seconds: +sum(nights, "sec").toFixed(1),
  };
}
function trials(job, observe) {
  const starts = [];
  const original = play(job, (s, phase) => {
    if (phase !== "fork" || s.road.offers.length !== 2) return;
    const night = s.wave + 1;
    const order = Player.choose(s, job.route);
    if (observe) observe(s, order);
    const menu = s.road.offers.flatMap((o, i) =>
      [o, o.early].map((m) => ({
        site: { id: m.site.id },
        called: !!m.called,
        index: i,
        gift: m.gift,
        company: m.site.company.code,
        skipped: m.passed?.code,
        tile: m.proposal,
        danger: m.prediction,
        cost: +Player.cost(s, m, 2).toFixed(4),
        horde: m.forecast.tickets.length,
        cover: +m.survey.value.toFixed(4),
        climate: m.map.field.kind,
        first: m.assault.first,
        tactic: m.assault.pattern,
        road: m.site.name,
      })),
    );
    starts.push({
      night,
      stop: night <= 4 ? 5 : 10,
      menu,
      hp: Math.ceil(s.player.hp),
      lights: s.lights.filter(Boolean).length,
      debts: s.road.shadows.map((x) => x.code).join(""),
      towers: s.towers.map((t) => t.type + "-" + t.level),
      checkpoint: s.checkpoint(),
      chosen: menu.findIndex((q) => q.site.id === order.site.id && q.called === !!order.called),
    });
  });
  const forks = starts.map(({ checkpoint, ...q }) => {
    const { night, stop, menu, chosen } = q;
    const cases = menu.map((m, i) => {
      const d = i === chosen ? original : play({ ...job, checkpoint, decision: m, stop });
      const point = d.nights.find((n) => n.night === night);
      if (point.id !== m.site.id || !!point.called !== m.called || point.count !== m.horde)
        throw Error("Fork diverged: " + [job.seed, night, i, point.id, point.count, m.horde]);
      return result(d, night, stop);
    });
    return { ...q, cases };
  });
  return { ...job, forks, won: original.won };
}
async function main() {
  const { values: v } = parseArgs({
    options: {
      start: { type: "string", default: "870000" },
      count: { type: "string", default: "100" },
      jobs: { type: "string", default: "4" },
      output: { type: "string" },
      route: { type: "string", default: "read,careful" },
      profiles: { type: "string", default: "reader,patient,touch" },
      diff: { type: "string", default: "torment" },
    },
  });
  const cycle = (k) => v[k].split(",");
  const batch = Array.from({ length: Number(v.count) }, (_, i) => ({
    seed: +v.start + i,
    diff: cycle("diff")[Math.floor(i / (cycle("profiles").length * cycle("route").length)) % cycle("diff").length],
    route: cycle("route")[Math.floor(i / cycle("profiles").length) % cycle("route").length],
    profile: cycle("profiles")[i % cycle("profiles").length],
  }));
  const out = v.output ? fs.createWriteStream(v.output) : process.stdout;
  let done = 0;
  const start = Date.now();
  await pool(
    batch,
    +v.jobs,
    (value) => {
      out.write(JSON.stringify(value) + "\n");
      if (++done % 4 === 0 || done === batch.length)
        console.error(done + "/" + batch.length, Math.round((Date.now() - start) / 1000) + "s");
    },
    __filename,
  );
  if (v.output) out.end();
}
if (!isMainThread && require.main === module)
  parentPort.on("message", (job) => parentPort.postMessage(trials(job)));
else if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { trials, result };
