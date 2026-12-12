/* Counterfactual firing opportunities in real games. Labels close after
   a travel time. Only the offline observer has the future sample. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { play } = require("../trials.js");
const G = require("../../balance.js");
const knight = require("../../hunt/knight.js");
const view = require("../../road/sight.js");

function observe(seed, folder) {
  const rand = G.rng(seed ^ 0xe501e);
  const choice = (items) => items[Math.floor(rand() * items.length)];
  const norm = Math.hypot;
  const profile = ["planner", "field", "planner", "slow", "auto", "novice", "planner", "guard"][seed % 8];
  const rows = { stride: [], opportunity: [] };
  const size = {};
  function write(name, input, labels) {
    size[name] = input.length;
    rows[name].push(...input, ...labels);
  }
  const queue = Array.from({ length: 48 }, () => []);
  function close(s, { x, y, dx, dy, o, frame, info, from }) {
    const live = view.visible(o);
    if (live) {
      const scale = Math.min(0.32, frame.t) * 0.72;
      write("stride", frame.features, [
        ...view.velocity(frame, o.x - x, o.y - y),
        ...view.velocity(frame, dx * scale, dy * scale),
      ]);
    }
    let threat = 0,
      splash = 0,
      pierce = 0;
    if (live) {
      const px = o.x - s.player.x,
        py = o.y - s.player.y;
      threat = Math.max(0, 1 - norm(px, py) / 160);
      if (o.type === "cultist" && o.aimAngle != null && o.fireT < 0.44) threat = Math.max(threat, 0.75);
      if (o.chargeT > 0 || o.windT > 0 || o.slamT > 0) threat = Math.max(threat, 0.7);
      const ax = o.x - from.x,
        ay = o.y - from.y,
        d = norm(ax, ay) || 1;
      for (const q of s.enemies)
        if (view.visible(q) && q !== o) {
          const a = q.x - o.x,
            b = q.y - o.y;
          if (norm(a, b) < 60 + q.r) splash++;
          const along = (ax * a + ay * b) / d;
          if (
            along > -d &&
            along < 240 &&
            Math.abs(ax * b - ay * a) / d < q.r + 6 &&
            !s.map.blocked(o.x, o.y, q.x, q.y)
          )
            pierce++;
        }
    }
    write("opportunity", info.features, [+live, threat, Math.min(splash, 5) / 3, Math.min(pierce, 4) / 2]);
  }
  const end = play(
    {
      id: "road",
      profile,
      policy: knight,
      config: { recover: true },
      seed,
      diff: seed % 3 === 1 ? "vigil" : "torment",
    },
    (s) => {
      if (!s.tick) for (const q of queue) q.length = 0;
      const index = s.tick % queue.length;
      for (const sample of queue[index]) close(s, sample);
      queue[index].length = 0;
      if (s.tick % 5 || !s.enemies.length) return;
      const sources = [s.player, ...s.towers.filter((t) => G.TOWERS[t.type].boltSpeed)];
      // A random candidate among two nearby or all visible foes samples
      // ordinary releases, interceptions and more distant options.
      const { x: fx, y: fy, type } = choice(sources);
      const seen = s.enemies.filter(view.visible);
      seen.sort((a, b) => norm(a.x - fx, a.y - fy) - norm(b.x - fx, b.y - fy));
      if (!seen.length) return;
      const picks = new Set([choice(seen.slice(0, 2)), choice(seen)]);
      if (s.tick % 20 === 0 && s.thief && view.visible(s.thief)) picks.add(s.thief);
      for (const o of picks) {
        const { x, y, vx: dx, vy: dy } = o;
        const ticks = Math.max(
          3,
          Math.min(43, Math.round((60 * norm(x - fx, y - fy)) / (G.TOWERS[type]?.boltSpeed || 675))),
        );
        const from = { x: fx, y: fy };
        const frame = view.stride(s, o, ticks / 60);
        const info = view.opportunity(s, o, from, ticks / 60);
        queue[(index + ticks) % queue.length].push({ o, x, y, dx, dy, frame, info, from });
      }
    },
  );
  for (const [name, data] of Object.entries(rows)) {
    if (!size[name] || !data.every(Number.isFinite)) throw Error("Invalid samples in " + seed + " " + name);
    const head = new Uint32Array([size[name], name === "stride" ? 2 : 4, 4]);
    fs.writeFileSync(
      path.join(folder, name + "-" + seed + ".f32"),
      Buffer.concat([Buffer.from(head.buffer), Buffer.from(new Float32Array(data).buffer)]),
    );
  }
  console.log(
    seed,
    profile,
    end.done,
    rows.stride.length / (size.stride + 4),
    rows.opportunity.length / (size.opportunity + 4),
  );
}
for (const seed of process.argv.slice(3)) observe(Number(seed), process.argv[2]);
