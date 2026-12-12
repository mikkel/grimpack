/* Local CPU inference. Unpack each tiny fixed-point model once. Scratch
   buffers belong to the forward function. Consume its result before the
   next call. No state here depends on previous frames, clocks or input. */
(function (root, build) {
  if (typeof module !== "undefined" && module.exports) module.exports = build();
  else root.RoadNets = build();
})(globalThis, function () {
  "use strict";
  function dense(layer, scale, leaky = false) {
    const [n, m, weights] = layer;
    if (weights.length !== (n + 1) * m) throw Error("Invalid layer shape");
    const w = Float64Array.from(weights, (x) => x / scale),
      out = new Float64Array(m);
    return (input) => {
      if (input.length !== n) throw Error("Invalid observation size");
      let at = 0;
      for (let i = 0; i < m; i++) {
        let x = 0;
        for (let j = 0; j < n; j++) x += w[at++] * input[j];
        x += w[at++];
        out[i] = leaky && x < 0 ? 0.2 * x : x;
      }
      return out;
    };
  }
  function routed(model) {
    const { scale, encode, query, decode } = model,
      n = query[0],
      k = query[1],
      count = model.mass.length;
    const expand = (v) => Float64Array.from(v, (x) => x / scale);
    const table = expand(model.particles),
      mass = expand(model.mass),
      sd = expand(model.std),
      mu = expand(model.mean);
    const enter = dense(encode[0], scale, true),
      embed = dense(encode[1], scale, true),
      router = dense(query, scale);
    const hidden = dense(decode[0], scale, true),
      output = dense(decode[1], scale);
    const weights = new Float64Array(count),
      mix = new Float64Array(n + k);
    const temperature = 1 / Math.sqrt(k);
    if (table.length !== count * k) throw Error("Invalid particle bank");
    return (input) => {
      const context = embed(enter(input)),
        q = router(context);
      let peak = -Infinity,
        at = 0;
      for (let i = 0; i < count; i++) {
        let dot = 0;
        for (let j = 0; j < k; j++) dot += q[j] * table[at++];
        weights[i] = dot * temperature + mass[i];
        peak = Math.max(peak, weights[i]);
      }
      let sum = 0;
      for (let i = 0; i < count; i++) sum += weights[i] = Math.exp(weights[i] - peak);
      mix.set(context);
      mix.fill(0, n);
      at = 0;
      for (let i = 0; i < count; i++) {
        const w = weights[i] / sum;
        for (let j = 0; j < k; j++) mix[n + j] += table[at++] * w;
      }
      const y = output(hidden(mix));
      for (let i = 0; i < y.length; i++) y[i] = mu[i] + sd[i] * y[i];
      return y;
    };
  }
  function generator(model) {
    const hidden = dense(model.layers[0], model.scale, true);
    const last = dense(model.layers[1], model.scale);
    return (z) => {
      const out = last(hidden(z));
      for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]);
      return out;
    };
  }
  function draw(model, contrast = 2.25) {
    const forward = generator(model),
      width = model.layers[0][0];
    const inputs = new Float64Array(width);
    const at = (random) => model.bank[Math.floor(model.bank.length * random())];
    return (random) => {
      const a = at(random),
        b = at(random);
      // Blend independent served latents with unit sum of squared
      // coefficients. Never blend or rescale the finished tile grid.
      const u = random() * 0.54,
        v = Math.sqrt(1 - u * u);
      for (let i = 0; i < width; i++) inputs[i] = (a[i] * v + b[i] * u) / model.scale;
      // Match the support of the tile controls. The served output has
      // about half the target standard deviation before quantisation into
      // tiles. Preserve ordering and sign, expand near the origin.
      const out = forward(inputs);
      if (contrast !== 1) for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * contrast);
      return out;
    };
  }
  return { dense, routed, generator, draw };
});
