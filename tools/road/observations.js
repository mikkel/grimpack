/* Sample the exact outputs returned to the game in a Node study or
   browser session. These probes are installed only by a test runner,
   before the engine starts binding its inference functions. */
"use strict";
const assert = require("node:assert/strict");
const { sha } = require("./bundle.js");
const reports = require("../../docs/run-reports/v24-models.json");

// Self-contained so Playwright can install the same observer in a new
// tab. The reservoir has its own RNG. Never take a roll from gameplay.
function instrument({ N, limit = 96 }) {
  function install(library) {
    const streams = new Map();
    const routed = library.routed,
      draw = library.draw;
    function record(model, input, output) {
      if (!streams.has(model))
        streams.set(model, {
          calls: 0,
          inputs: [],
          outputs: [],
          seed: 430381 + streams.size,
        });
      const row = streams.get(model);
      row.calls++;
      row.seed = (Math.imul(row.seed, 1664525) + 1013904223) >>> 0;
      const j = row.calls <= limit ? row.calls - 1 : Math.floor((row.seed / 4294967296) * row.calls);
      if (j >= limit) return;
      row.inputs[j] = typeof input === "number" ? input : Array.from(input);
      row.outputs[j] = Array.from(output);
    }
    library.routed = (m) => {
      const f = routed(m);
      return Object.assign(
        (x) => {
          const output = f(x);
          record(m, x, output);
          return output;
        },
        { inspect: f.inspect },
      );
    };
    library.draw = (m) => {
      const f = draw(m);
      return (random) => {
        let index;
        const output = f(() => {
          const u = random();
          index = Math.floor(m.rows * u);
          return u;
        });
        record(m, index, output);
        return output;
      };
    };
    // Re-run only the sampled decisions to expose their internal codes.
    // Fail unless the inspected value exactly matches the one the caller
    // actually used, including outputs backed by reusable scratch space.
    return (models) => {
      const data = {};
      for (const [id, model] of Object.entries(models)) {
        const bucket = streams.get(model);
        if (!bucket) throw Error(id + " ran zero times");
        const { calls, inputs, outputs } = bucket;
        const f = model.encode ? routed(model) : draw(model);
        const observations = inputs.map((x, i) => {
          const view = model.encode ? f.inspect(x) : { output: Array.from(f(() => (x + 0.5) / model.rows)) };
          if (
            view.output.length !== outputs[i].length ||
            view.output.some((value, j) => !Number.isFinite(value) || value !== outputs[i][j])
          )
            throw Error(id + " changed after collection at " + i);
          return view;
        });
        data[id] = { calls, model, inputs, observations };
      }
      return data;
    };
  }
  if (N) return install(N);
  Object.defineProperty(window, "RoadNets", {
    configurable: true,
    set(v) {
      Object.defineProperty(window, "RoadNets", { value: v, configurable: true, writable: true });
      const finish = install(v);
      window.readForwards = () => finish(window.RoadModels);
    },
  });
}
function annotate(data) {
  assert.deepEqual(Object.keys(data).sort(), Object.keys(reports).sort());
  for (const [id, item] of Object.entries(data)) {
    const r = reports[id];
    assert.equal(sha(item.model), r.sha256, id + " differs from this release");
    assert.ok(item.calls >= item.inputs.length && item.inputs.length > 0);
    Object.assign(item, { digest: r.sha256, batch: r.batch, steps: r.steps });
  }
  return data;
}
function collect() {
  const N = require("../../road/nets.js");
  const models = require("../../road/trained.js");
  const finish = instrument({ N });
  const { play } = require("./study.js");
  const pulse = require("../../road/premonition.js");
  const runs = [];
  for (const [i, seed] of [3358200, 3358201, 3358202].entries()) {
    const diff = i ? "torment" : "vigil";
    const trace = [];
    const options = { seed, diff, route: i === 1 ? "early" : "counsel", profile: i === 1 ? "touch" : "double" };
    const r = play(options, (s, phase) => {
      if (phase === "step") pulse.listen(s);
      if (phase === "exit") {
        const plan = s.road.current;
        trace.push([
          plan.site.id,
          plan.proposal,
          +!!plan.called,
          s.tick,
          s.kills,
          Math.round(s.player.hp),
          s.lights.filter(Boolean).length,
        ]);
      }
    });
    runs.push({ ...options, nights: r.nights.length, trace });
  }
  return { runs, data: annotate(finish(models)), runtime: "node " + process.version };
}
if (require.main === module) process.stdout.write(JSON.stringify(collect()));
module.exports = { instrument, annotate };
