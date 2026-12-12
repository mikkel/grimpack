/* Actual release inputs, sampled across entire runs for the independent
   PyTorch readback. Intercept the numerical kernels BEFORE loading the
   engine. No hooks, extra draws or diagnostic frames in a player's game. */
"use strict";
const assert = require("node:assert/strict");
const N = require("../../road/nets.js");
const models = require("../../road/trained.js");
const reports = require("../../docs/run-reports/v24-models.json");
const { sha } = require("./bundle.js");
const G = require("../../balance.js");
function collect() {
  const data = {},
    streams = new Map();
  const limit = 96;
  for (const [id, m] of Object.entries(models)) {
    const r = reports[id];
    assert.equal(sha(m), r.sha256);
    const item = (data[id] = { calls: 0, model: m, digest: r.sha256, batch: r.batch, steps: r.steps, inputs: [] });
    const rng = G.rng(streams.size + 430381);
    streams.set(m, (x) => {
      item.calls++;
      const j = item.calls <= limit ? item.calls - 1 : Math.floor(rng() * item.calls);
      if (j < limit) item.inputs[j] = Array.isArray(x) || ArrayBuffer.isView(x) ? Array.from(x) : x;
    });
  }
  const routed = N.routed,
    draw = N.draw;
  N.routed = (m) => {
    const f = routed(m),
      store = streams.get(m);
    return Object.assign(
      (x) => {
        store(x);
        return f(x);
      },
      { inspect: f.inspect },
    );
  };
  N.draw = (m) => {
    const f = draw(m),
      store = streams.get(m);
    return (random) =>
      f(() => {
        const u = random();
        store(Math.floor(m.rows * u));
        return u;
      });
  };
  const { play } = require("./study.js");
  const pulse = require("../../road/premonition.js");
  const runs = [];
  for (const [i, seed] of [3358200, 3358201, 3358202].entries()) {
    const diff = i ? "torment" : "vigil";
    const r = play(
      { seed, diff, route: i === 1 ? "early" : "read", profile: i === 1 ? "touch" : "double" },
      (s, phase) => {
        if (phase === "step") pulse.listen(s);
      },
    );
    runs.push({ seed, diff, nights: r.nights.length });
  }
  for (const [key, v] of Object.entries(data)) {
    assert.ok(v.calls > 0, key + " was never reached");
    if (v.model.encode) {
      const f = routed(v.model);
      v.observations = v.inputs.map((x) => f.inspect(x));
    } else {
      const f = draw(v.model);
      v.observations = v.inputs.map((row) => ({ output: Array.from(f(() => (row + 0.5) / v.model.rows)) }));
    }
  }
  return { runs, data };
}
if (require.main === module) process.stdout.write(JSON.stringify(collect()));
