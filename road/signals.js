/* A spectator instrument. Copy only the latest forward of each policy.
   Re-evaluate the equal-share reference lazily on private scratch. */
window.RoadSignals = function (initial, changed) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const set = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value;
  };
  const clip = (x, low = 0) => Math.max(low, Math.min(1, x));
  const px = (d) => d.toFixed(1) + " px";
  const pct = (x) => (100 * x).toFixed(1) + "%";
  const prob = (y) => pct(clip(y[0]));
  const score = (at) => (y) => y[at].toFixed(3);
  const meters = {
    pursuit: [
      "Pack · Pursuit",
      "The pack follows a sighting of the knight. It projects a path from the ground and the last few glimpses.",
      "Travel in one second",
      "pixels",
      (y) => px(288 * Math.hypot(clip(y[2], -1), clip(y[3], -1))),
      "Hunters have to wait before they can act on the sighting.",
    ],
    calls: [
      "Pack · Order",
      "The hunters weigh three formations against three replies. They can press the knight or hold a screen for a thief or caster.",
      "Favored order",
      "visible to the knight",
      (y, x) => RoadCalls.orders[RoadCalls.choose(RoadCalls.payoffs(y, x)).row].name,
      "Orders start on Night 2. The pack commits before seeing the reply.",
    ],
    raid: [
      "Pack · Raid",
      "Before you place towers, the raiders test an approach against four defenses.",
      "Harm vs a new formation",
      "score",
      (y) => (0.36 * clip(y[0]) + 0.32 * clip(y[1]) + 0.22 * clip(y[2]) + 0.1 * clip(y[3])).toFixed(3),
      "The pack also tests what happens if the knight holds position, chases the crowd or guards the fire.",
    ],
    habit: [
      "Pack · Memory",
      "The raiders read a past formation to estimate how the knight will set up next.",
      "Likely defense",
      "past placement",
      (y, x) => {
        const v = Array.from(y, (k) => clip(k));
        if (x[1] === 0) v[0] = v[1] = (v[0] + v[1]) / 2;
        return ["Adapt", "Hold", "Crowd", "Guard"][v.indexOf(Math.max(...v))];
      },
      "A formation can look like several defenses at once. The pack keeps the whole distribution.",
    ],
    stride: [
      "Bolts · Lead",
      "A shot estimates how far a visible monster will travel before impact.",
      "Target travel",
      "pixels",
      (y, x) => px(Math.hypot(y[0], y[1]) * 150 * x[0] * 0.72),
      "Bolts can correct their course in flight. Each turn spends part of a small allowance.",
    ],
    opportunity: [
      "Towers · Target",
      "A tower considers a visible target, including shots already on their way to it.",
      "Still a target at impact",
      "chance",
      prob,
      "Each kind of tower weighs survival, danger, crowds and a clear line differently.",
    ],
    pitch: [
      "Towers · Placement",
      "The knight considers a tower and the enemy paths it could cover from this post.",
      "Expected damage",
      "per second",
      (y) => Math.max(0, y[0] * 52).toFixed(2),
      "A useful spot depends on who is coming, the walls and the other towers.",
    ],
    cord: [
      "Towers · Red cord",
      "The pack looks for a tower to bind, given the next few seconds of the assault.",
      "Damage at stake",
      "five seconds",
      (y) => Math.max(0, y[0] * 275).toFixed(1),
      "When a cord appears, the knight has time to cut it.",
    ],
    garrison: [
      "Knight · Formation",
      "The Double tries moving one tower while the rest of the defense stays put.",
      "Harm for this post",
      "relative score",
      (y) => (y[0] + 0.5 * y[7]).toFixed(3),
      "Lower favors this post. A tower can protect the fire, thin the crowd or keep a path open for the knight.",
    ],
    chains: [
      "Knight · Chain",
      "With a barricade at this post, how many foes will trip its chain by dawn?",
      "Foes caught",
      "estimate",
      (y) => (clip(y[0]) * RoadChains.limit).toFixed(1),
      "The Double also weighs whether the wood will hold until the thief enters.",
    ],
    footwork: [
      "Knight · Footwork",
      "The Double weighs the danger along a possible step.",
      "Contact in 0.4 seconds",
      "chance",
      (y) => pct(clip(y[1])),
      "This reading guides the Double. Your own movement is always yours.",
    ],
    embers: [
      "Knight · Cards",
      "The Double tests a card against the others in the pack before committing.",
      "Relative risk of falling",
      "raw change",
      score(0),
      "The knight compares the whole hand, including the risk of losing a fire.",
    ],
    vow: [
      "Knight · Last bell",
      "A second reading compares the same open cards over the rest of the journey.",
      "Relative risk of losing",
      "raw change",
      score(8),
      "Each trial ran through Vesper or defeat. No future cards are visible to the knight.",
    ],
    fates: [
      "Road · Fate",
      "The Double weighs a road, its gift and the company left behind at the fork.",
      "Harm tonight",
      "relative score",
      score(4),
      "Lower favors this choice. The final advice weighs later nights as well.",
    ],
    grounds: [
      "Road · Ground",
      "Three dry runs with the carried towers help the map maker estimate the stakes of placing them well.",
      "Change in formation gap",
      "score",
      (y) => (y[8] / 2).toFixed(3),
      "A wider gap rewards careful placement. The map maker also looks for a way to survive.",
    ],
    director: [
      "Road · Pressure",
      "The director considers the forecast for a candidate crossing before opening a road.",
      "Crowd pressure",
      "score",
      score(0),
      "The director also weighs danger to the knight and the chance of losing a fire.",
    ],
    masonry: [
      "Road · Masonry",
      "One draw from the learned table gives the generator a starting point for a battlefield.",
      "Map generator",
      "V17",
      "",
      "Each draw proposes a layout. The road checks paths, lines of sight and places to build.",
    ],
    pulse: [
      "Sound · Warning",
      "The pulse estimates the danger of a blow or a broken ward from the threats around the knight.",
      "Contact in 0.75 seconds",
      "chance",
      prob,
      "Watch at normal speed with sound on to hear the warning rise.",
    ],
  };
  const streams = new Map();
  const policy = $("policy");
  for (const [key, card] of Object.entries(meters)) {
    const model = RoadModels[key];
    if (!model) continue;
    const row = { model, card, key, calls: 0 };
    if (model.rows) row.visits = new Uint32Array(model.rows);
    streams.set(model, row);
    policy.add(new Option(card[0], key));
  }
  const match = Array.from(streams.values()).find((r) => r.key === initial);
  let current = match || streams.values().next().value;
  policy.value = current.key;
  const dialog = $("experiment");
  RoadNets.observe((model, input, y, weights) => {
    if (dialog.open) return;
    const row = streams.get(model);
    if (!row) return;
    row.calls++;
    row.y ||= new Float64Array(y.length);
    row.y.set(y);
    if (weights) {
      row.x ||= new Float64Array(input.length);
      row.w ||= new Float64Array(weights.length);
      row.x.set(input);
      row.w.set(weights);
    } else {
      row.index = input;
      row.visits[input]++;
    }
  });
  const canvas = $("weights");
  const g = canvas.getContext("2d");
  function chart(row) {
    const width = canvas.width,
      height = canvas.height;
    g.clearRect(0, 0, width, height);
    const w = row.w;
    if (!w) {
      let n = 0;
      const cw = width / 32,
        ch = height / Math.ceil(row.visits.length / 32);
      row.visits.forEach((v, j) => {
        if (v) n++;
        g.fillStyle = j === row.index ? "#fff1ba" : v ? "#bd7746" : "#37302b";
        g.fillRect(
          Math.round(cw * (j % 32)) + 2,
          Math.round(ch * Math.floor(j / 32)) + 2,
          Math.floor(cw) - 4,
          Math.floor(ch) - 4,
        );
      });
      const title = "Row " + (row.index + 1) + " of " + row.visits.length;
      set("heaviest", title);
      canvas.setAttribute("aria-label", title + " selected, " + n + " different rows drawn");
      set("actual", n + " / " + row.visits.length);
      set("flat", String(row.y.length));
      return;
    }
    const peak = Math.max(...w),
      top = w.indexOf(peak);
    const ceiling = Math.min(1, Math.max(0.22, peak * 1.12)),
      band = width / w.length;
    const y = (a) => Math.round(height - 37 - ((height - 50) * a) / ceiling);
    const base = y(0);
    g.font = "700 23px Source, sans-serif";
    g.textAlign = "center";
    for (let j = 0; j < w.length; j++) {
      const a = band * (j + 0.5),
        h = Math.max(2, base - y(w[j])),
        b = band * 0.274;
      const color = g.createLinearGradient(0, base, 0, base - h);
      color.addColorStop(0, j === top ? "#a34022" : "#5d4740");
      color.addColorStop(1, j === top ? "#ffcf78" : "#c09369");
      g.fillStyle = color;
      g.fillRect(a - b, base - h, b * 2, h);
      g.fillStyle = j === top ? "#fff2c7" : "#cbb49b";
      g.fillRect(a - b, base - h, 2 * b, 2);
      g.fillText(String(j + 1), a, height - 9);
    }
    g.setLineDash([5, 6]);
    g.strokeStyle = "#f8e5b3a3";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(3, y(1 / w.length));
    g.lineTo(width - 3, y(1 / w.length));
    g.stroke();
    set("heaviest", "#" + (top + 1) + " · " + pct(peak));
    canvas.setAttribute(
      "aria-label",
      "Particle weights, " + Array.from(w, (v, j) => j + 1 + " at " + pct(v)).join(", "),
    );
  }
  let seen,
    pinned,
    open = !!match;
  function render() {
    if (!open) return;
    const row = pinned?.key === current.key ? pinned : current,
      { card, model, calls } = row;
    if (seen === calls) return;
    seen = calls;
    const prior = !!row.visits;
    set("function", card[1]);
    const n = prior ? model.rows : atob(model.mass).length / 4;
    set("family", (prior ? "V17" : "E22") + " · " + n + " particles");
    set("passes", calls.toLocaleString("en-US") + (calls === 1 ? " evaluation" : " evaluations"));
    const layers = prior ? model.layers : model.decode;
    set("size", (prior ? layers : model.encode)[0][0] + " in · " + layers[1][1] + " out");
    $("trained").hidden = !calls;
    $("silent").hidden = !!calls;
    if (!calls) {
      set(
        "silent",
        row.key === "pulse"
          ? "Watch at normal speed with sound on for a reading."
          : row.key === "calls" || row.key === "cord"
            ? "Watch from Night 2 for the first chance to see this in action."
            : "No reading yet. Play until the next time this network acts.",
      );
      return;
    }
    set("bank", prior ? "Drawn particles" : row === pinned ? "Pinned weights" : "Particle weights");
    set("meaning", card[2]);
    set("units", card[3]);
    set("interpret", card[5]);
    set("actual-label", prior ? "Distinct rows" : "Live");
    set("reference-label", prior ? "Map controls" : "Equal weights");
    chart(row);
    if (!prior) {
      row.probe ||= RoadNets.routed(model, true);
      const baseline = row.probe.inspect(row.x, true).uniform;
      set("actual", card[4](row.y, row.x));
      set("flat", card[4](baseline, row.x));
    }
  }
  function show(value, share = true) {
    open = value;
    $("signals").hidden = !value;
    $("strategy").hidden = $("timeline").hidden = value;
    $("live-particles").setAttribute("aria-pressed", String(value));
    $("play-plan").setAttribute("aria-pressed", String(!value));
    seen = undefined;
    render();
    if (share) changed();
  }
  // Show the evaluation for this particular choice. Keep the last live
  // candidate and its counters untouched for when the viewer resumes.
  function pin(event) {
    if (event === pinned?.event) return;
    pinned = null;
    if (event) {
      current.probe ||= RoadNets.routed(current.model, true);
      const { output, routing } = current.probe.inspect(event.input);
      pinned = { ...current, event, x: event.input, y: output, w: routing };
    }
    seen = undefined;
    render();
  }
  function clear() {
    pinned = null;
    for (const row of streams.values()) {
      row.calls = 0;
      row.visits?.fill(0);
    }
    seen = undefined;
  }
  policy.onchange = () => {
    current = streams.get(RoadModels[policy.value]) || current;
    seen = undefined;
    render();
    changed();
  };
  $("live-particles").onclick = () => show(true);
  $("play-plan").onclick = () => show(false);
  show(open, false);
  return { render, clear, pin, active: () => (open ? current.key : null), toggle: () => show(!open) };
};
