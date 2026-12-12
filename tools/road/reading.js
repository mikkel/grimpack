/* A label is earned damage, capped by actual HP left. One sample group
   includes every attack tower on the same board at the same tick. */
"use strict";
const G = require("../../balance.js"),
  Cards = require("../../cards.js");
const Seer = require("../../road/seer.js");
function create() {
  const pitch = [],
    cord = [];
  let group, queue, meter, sizeA, sizeB;
  function dealt(e, source, amount) {
    if (!meter[source]) return;
    meter[source].total += amount;
    if (e.type === "thief" || e.boss) meter[source].special += amount;
  }
  function capture(s, method) {
    const towers = s.towers.filter((t) => t.type !== "font");
    return towers.map((t) => {
      const st = Cards.towerLive(s, t);
      const power = st.dmg * st.rate;
      return { row: Seer[method](s, t), meter: meter[G.CARD[t.type].name], meta: [towers.length, power] };
    });
  }
  function start(s) {
    queue = [];
    meter = Object.create(null);
    for (const t of s.towers) meter[G.CARD[t.type].name] = { total: 0, special: 0 };
    group = capture(s, "pitch");
  }
  function delta(rows, sample, n, scale) {
    for (const a of sample) {
      rows.push(
        ...a.row,
        Math.min(5, (a.meter.total - (a.base || 0)) / n),
        Math.min(4, (a.meter.special - (a.bias || 0)) / scale),
        ...a.meta,
      );
    }
  }
  function close(q) {
    sizeB = q.sample[0].row.length;
    delta(cord, q.sample, 275, 190);
  }
  function step(s) {
    if (!group.length) return;
    if (s.tick % 90 === 0 || s.forecast.tickets.some((t) => t.company && t.leader && t.start === s.tick))
      queue.push({ tick: s.tick, sample: capture(s, "cord") });
    for (const q of queue)
      if (s.tick === q.tick + 105) {
        for (const a of q.sample) {
          a.base = a.meter.total;
          a.bias = a.meter.special;
        }
      }
    while (queue.length && s.tick - queue[0].tick >= 405) close(queue.shift());
  }
  function end(s) {
    if (!group.length) return;
    sizeA = group[0].row.length;
    delta(pitch, group, 52 * Math.max(1, s.waveTime), G.waveSpec(s.wave).boss ? 460 : 118);
    // Do not teach the model that the last split second was a long pause.
    while (queue.length && s.tick - queue[0].tick >= 300) close(queue.shift());
  }
  function finish(work, seed, save) {
    save(work, "pitch", seed, pitch, sizeA, 2, 2);
    save(work, "cord", seed, cord, sizeB, 2, 2);
  }
  return { dealt, start, step, end, finish };
}
module.exports = { create };
