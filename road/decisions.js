/* Paused spectator only. Keep a short list of marked events for this
   particular route, night and network. Rewind the real film to inspect
   one, and discard all marks as soon as its inputs no longer match. */
window.RoadDecisions = function (controller) {
  "use strict";
  const { state, pause, seek, signals, link } = controller;
  const $ = (id) => document.getElementById(id);
  const el = $("decision"),
    canvas = $("decision-map"),
    button = $("decision-find"),
    count = $("decision-count"),
    example = $("decision-example");
  const choices = {
    opportunity: [7385029, 1, "targets", "Find a changed target"],
    stride: [7385005, 1, "shots", "Compare a shot"],
    footwork: [7385001, 1, "moves", "Find a changed move"],
    calls: [7385011, 2, "orders", "Find a changed order"],
    cord: [7385176, 2, "bindings", "Find a changed binding"],
    pursuit: [7385030, 1, "sightings", "Compare a prediction"],
  };
  const ink = "#ffcc76",
    blue = "#8fe4f4";
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function paint(v) {
    const scale = Math.min(1.8, Math.max(1, 540 / (canvas.clientWidth || 960)));
    const inset = 22 * scale + 2;
    const bound = (v, max) => Math.max(inset, Math.min(max - inset, v));
    const mark = (p) => [bound(p[0], 960), bound(p[1], 640)];
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, 960, 640);
    const circle = (p, r) => g.arc(...p, r, 0, Math.PI * 2);
    const line = (start, to) => {
      g.moveTo(...start);
      g.lineTo(...to);
    };
    function stroke(color, fn, width = 2 + scale) {
      g.beginPath();
      fn();
      g.lineWidth = width + 4;
      g.strokeStyle = "#080403e5";
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.save();
    g.lineJoin = "round";
    g.lineCap = "round";
    const from = v.origin;
    if (v.live) {
      // An arrow is the choice at this instant. Neither line is a
      // claim about a future hit or a path through a wall.
      const a = v.live,
        b = v.fixed;
      g.setLineDash([7, 9]);
      stroke(blue, () => line(from, b));
      g.setLineDash([]);
      stroke(ink, () => line(from, a));
      const r = distance(a, b) < 46 ? 10 : 22;
      stroke(blue, () => {
        const [x, y] = b;
        g.moveTo(x, y - r);
        g.lineTo(x + r, y);
        g.lineTo(x, y + r);
        g.lineTo(x - r, y);
        g.closePath();
      });
      stroke(ink, () => circle(a, r));
      const labels = [];
      for (const [p, q, color, letter] of [
        [a, b, ink, "A"],
        [b, a, blue, "B"],
      ]) {
        // Find room on the side away from the other endpoint. Even
        // almost coincident predictions need distinguishable labels.
        const angle = Math.atan2(p[1] - q[1], p[0] - q[0]);
        let top = -Infinity,
          at;
        for (let i = 0; i < 16; i++) {
          const theta = angle + (i * Math.PI) / 8;
          const t = mark([
            p[0] + (r + 34 * scale) * Math.cos(theta),
            p[1] + (r + 34 * scale) * Math.sin(theta),
          ]);
          const score =
            11 * Math.cos(theta - angle) +
            Math.min(64, distance(q, t)) +
            Math.min(38, distance(t, from)) -
            Math.max(0, r + 26 * scale - distance(p, t)) * 4 -
            Math.max(0, 51 * scale - distance(t, labels[0] || q)) * 5;
          if (score > top) {
            at = t;
            top = score;
          }
        }
        labels.push(at);
        const len = distance(at, p) || 1;
        stroke(
          color,
          () => line([p[0] + ((at[0] - p[0]) * r) / len, p[1] + ((at[1] - p[1]) * r) / len], at),
          2,
        );
        g.fillStyle = "#120e0b";
        stroke(color, () => circle(at, 19 * scale));
        g.fill();
        g.fillStyle = color;
        g.font = "700 " + Math.round(26 * scale) + "px Source, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(letter, ...at);
      }
    }
    g.setLineDash([3, 6]);
    stroke("#fff1ce", () => circle(from, v.live ? 14 : 28));
    g.restore();
  }
  let job,
    received,
    active,
    stamp,
    searchingAt,
    note,
    pendingScroll = false;
  const supported = () => !!window.Worker && location.protocol !== "file:";
  const id = (s) => JSON.stringify([s.key, s.night, s.options]);
  const waiting = (s) => s.seeking || !s.paused;
  const cancel = () => {
    if (job) {
      job.onmessage = null;
      job.onerror = (e) => e.preventDefault();
      job.terminate();
      job = null;
    }
  };
  function hide() {
    if (!el.hidden) {
      $("figure").hidden = $("scene").hidden = false;
      el.hidden = canvas.hidden = true;
      signals.pin();
    }
  }
  function reset() {
    cancel();
    active = received = note = null;
    stamp = null;
    pendingScroll = false;
    hide();
  }
  function show(s) {
    const { key } = s;
    const v = received.results[active];
    signals.pin(v);
    const title = GRIM.CARD[v.type]?.name || "Knight";
    const heading = {
      footwork: "Knight’s move",
      calls: "Pack order",
      opportunity: title + " target",
      cord: "Red cord",
      pursuit: "One second ahead",
      stride: title + " aim",
    }[key];
    $("decision-at").textContent =
      heading + " · " + (active + 1) + "/" + received.results.length + " · tick " + v.tick;
    const left = key === "stride" ? "lead on " + v.enemy : key === "pursuit" ? "pack forecast" : v.left;
    const second =
      key === "stride" ? "speed alone" : key === "pursuit" ? "equal weights" : "equal weights · " + v.right;
    const suffix = v.delta ? " · " + Math.round(v.delta) + " px apart" : "";
    $("decision-live").textContent = (v.live ? "A · " : "") + "Live · " + left;
    $("decision-other").textContent = (v.live ? "B · " : "") + second + suffix;
    const many = received.results.length > 1;
    $("decision-prev").hidden = $("decision-next").hidden = !many;
    $("figure").hidden = $("scene").hidden = true;
    el.hidden = canvas.hidden = false;
    paint(v);
    if (pendingScroll) {
      pendingScroll = false;
      const theatre = $("theatre");
      if (theatre.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > innerHeight)
        theatre.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
  function refresh() {
    const s = state(),
      spec = choices[s.key],
      valid = supported() && !!spec;
    $("changes").hidden = !valid;
    if (stamp && (!valid || stamp !== id(s))) reset();
    if (!valid) return;
    if (job && (waiting(s) || s.tick !== searchingAt)) reset();
    if (active != null) {
      const v = received.results[active];
      if (!s.paused || s.tick !== v.tick) {
        active = null;
        hide();
      } else if (s.seeking) hide();
      else if (el.hidden) show(s);
    }
    const [seed, night, what, label] = spec;
    button.disabled = !!s.seeking;
    const title = job ? "Cancel search" : active != null ? "Back to live readings" : label;
    if (button.textContent !== title) button.textContent = title;
    example.hidden = !received || received.results.length > 0;
    let message = note;
    if (job) message = "Checking Night " + s.night + "…";
    else if (received) {
      const n = received.results.length,
        k = received.decisions;
      const unit = k === 1 ? what.slice(0, -1) : what;
      const limit = s.key === "stride" || s.key === "pursuit";
      const baseline = s.key === "stride" ? "ordinary lead" : "equal weights";
      message = k
        ? n +
          " of " +
          k +
          " " +
          unit +
          (n === 1 ? " differs" : " differ") +
          (limit ? " by 8 px or more" : "") +
          " from " +
          baseline +
          "."
        : "No eligible " + what + " on Night " + s.night + ".";
      if (!n && example.dataset.change !== s.key) {
        example.dataset.change = s.key;
        const url = new URL("road/", document.baseURI);
        url.search = new URLSearchParams({ seed, mode: "torment", night, net: s.key, decision: 1 });
        example.href = url.href;
        example.hidden = false;
      }
    }
    if (count.textContent !== (message || "")) count.textContent = message || "";
  }
  function go(i, scroll = false) {
    const n = received?.results.length;
    if (!n) return;
    active = (i + n) % n;
    pendingScroll = scroll;
    const tick = received.results[active].tick;
    if (state().tick !== tick) seek(tick);
    else {
      show(state());
      refresh();
      link();
    }
  }
  function dismiss() {
    reset();
    refresh();
    link();
  }
  function find(requested = 0) {
    const s = state();
    if (!supported() || !choices[s.key] || s.seeking) return;
    if (job || active != null) {
      dismiss();
      return;
    }
    pause();
    function select() {
      const n = received.results.length;
      const next = received.results.findIndex((v) => v.tick >= s.tick);
      if (n) go(requested > 0 && requested <= n ? requested - 1 : Math.max(0, next), true);
      else refresh();
    }
    if (received && stamp === id(s)) {
      select();
      return;
    }
    reset();
    stamp = id(s);
    searchingAt = s.tick;
    function fail() {
      cancel();
      note = "The replay could not load. Try again.";
      refresh();
    }
    try {
      const worker = new Worker(new URL("road/run-decisions.js?v=24.1.0", document.baseURI));
      job = worker;
      worker.onmessage = ({ data }) => {
        if (worker !== job) return;
        cancel();
        const now = state();
        if (stamp !== id(now) || waiting(now) || now.tick !== searchingAt) {
          reset();
          refresh();
          return;
        }
        if (data.night !== now.night || data.key !== now.key || data.site !== now.site) {
          fail();
          return;
        }
        received = data;
        select();
      };
      worker.onerror = (e) => {
        e.preventDefault();
        if (worker === job) fail();
      };
      worker.onmessageerror = () => {
        if (worker === job) fail();
      };
      worker.postMessage({ key: s.key, night: s.night, dawn: s.dawn, options: s.options });
      refresh();
    } catch {
      fail();
    }
  }
  button.onclick = () => find();
  $("decision-next").onclick = () => go(active + 1);
  $("decision-prev").onclick = () => go(active - 1);
  $("decision-hide").onclick = () => {
    dismiss();
    button.focus({ preventScroll: true });
  };
  window.addEventListener("resize", () => {
    if (!canvas.hidden && active != null) paint(received.results[active]);
  });
  window.addEventListener("pagehide", cancel);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refresh();
  });
  function number() {
    if (active == null) return;
    const s = state();
    if (s.paused && s.tick === received.results[active].tick && stamp === id(s)) return active + 1;
  }
  return { find, refresh, number };
};
