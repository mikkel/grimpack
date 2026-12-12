/* Write one binary table per campaign. The first uint32 is the number
   of input features. Each float32 row ends with three displacement
   targets and their constant-velocity baseline. The future is used
   only here, only for labels, and never across a night boundary. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { play } = require("./trials.js");
const vision = require("../tracking.js");
const { finalists } = require("../docs/run-reports/v22-players.json");
const { interval, horizons } = vision;
function record(seed, folder) {
  const rows = [];
  let sensor,
    window = [],
    width = 0;
  const r = play(
    { id: "particle6", profile: "planner", policy: finalists.particle, seed, horde: "classic" },
    (s) => {
      if (s.tick % interval) return;
      if (!s.tick) {
        sensor = vision.create(s.map);
        window = [];
      }
      const { x, y } = s.player;
      const fire = s.thief || s.pending.some((a) => a.type === "thief") ? s.forecast.watch : null;
      const sample = sensor.sample(s.tick, x, y, s.enemies, fire, {
        hands: s.hands,
        shots: s.ebolts,
        beacon: s.beacon,
        blasts: s.blasts,
      });
      const prev = window.at(-1);
      let vx = 0,
        vy = 0;
      if (sample && prev?.sample) {
        const dx = x - prev.x,
          dy = y - prev.y;
        const m = Math.min(1, (225 * interval) / 60 / (Math.hypot(dx, dy) || 1));
        vx = dx * m;
        vy = dy * m;
      }
      window.push({ sample, x, y, vx, vy });
      if (window.length <= horizons.at(-1)) return;
      const p = window[0];
      if (p.sample) {
        width = p.sample.features.length;
        rows.push(...p.sample.features);
        for (const h of horizons) rows.push(window[h].x - p.x, window[h].y - p.y);
        for (const h of horizons) rows.push(h * p.vx, h * p.vy);
      }
      window.shift();
    },
  );
  if (!width || !rows.every(Number.isFinite)) throw Error("Bad observations " + seed);
  const data = new Float32Array(rows.length + 1);
  new Uint32Array(data.buffer)[0] = width;
  data.set(rows, 1);
  const dest = path.join(folder, seed + ".f32");
  fs.writeFileSync(dest + ".tmp", Buffer.from(data.buffer));
  fs.renameSync(dest + ".tmp", dest);
  console.log(seed, r.map, rows.length / (width + 12));
}
if (require.main === module) {
  const [folder, ...seeds] = process.argv.slice(2);
  fs.mkdirSync(folder, { recursive: true });
  for (const seed of seeds) record(Number(seed), folder);
}
