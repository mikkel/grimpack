/* The same engine as the road. Scenery, effects and audio cannot
   advance a fight. Both clocks move in integer simulation steps. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function set(id, value) {
    const el = $(id);
    if (el.textContent !== String(value)) el.textContent = value;
  }
  const letters = ["A", "B"];
  const W = RoadWitness,
    E = GrimEngine,
    duels = RoadDuels.cases;
  const qs = new URLSearchParams(location.search);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prefs = { muted: true, reduced, subdued: reduced, music: 0.45, effects: 0.62 };
  try {
    const p = JSON.parse(localStorage.getItem("grimpack-settings"));
    prefs.reduced ||= p?.reduced === true;
    prefs.subdued ||= p?.subdued === true;
  } catch {}
  const sound = GrimAudio(prefs, { deferSamples: true });
  const rate = () => Number($("speed").textContent.slice(0, -1));
  const enabled = () => $("audio").getAttribute("aria-pressed") === "true";
  const clock = (t) => Math.floor(t / 3600) + ":" + String(Math.floor(t / 60) % 60).padStart(2, "0");
  let match,
    posts,
    focus,
    playing = false,
    seeking = null,
    last = 0,
    debt = 0,
    redraw = true,
    nextUI = 0,
    expired = false;
  function invalidate() {
    redraw = true;
  }
  function retry(ev) {
    const url = new URL(ev.target.src);
    if (url.searchParams.has("retry")) return;
    url.searchParams.set("retry", 1);
    ev.target.src = url.href;
  }
  const arenas = letters.map((ch) => GrimArena($("floor-" + ch), prefs, retry, null, invalidate));
  const audible = () => (match?.round.lanes[0]?.game.phase === "wave" ? 0 : 1);
  const hidden = () => document.hidden || $("rules").open;
  function sync() {
    prefs.muted = !enabled() || rate() !== 1;
    $("mute").style.display = prefs.muted ? "" : "none";
    $("waves").style.display = prefs.muted ? "none" : "";
    $("audio").disabled = rate() !== 1;
    sound.sync(match?.last(audible()).game, !playing || seeking != null || hidden());
  }
  function events(i) {
    return (type, data, s) => {
      if (!s || seeking != null || s.phase === "build" || s.phase === "pack") return;
      if (type === "cue" || type === "sound") {
        if (i === audible() && playing) sound.cue(type === "cue" ? data : { name: data });
      } else if (type !== "log" && type !== "banner") arenas[i].event(type, data, s);
    };
  }
  function url() {
    const s = match.scenario;
    const q = new URLSearchParams({ case: s.slug, order: match.post });
    if (location.protocol !== "file:") history.replaceState(null, "", "?" + q);
    $("trial").href = "index.html?challenge=" + s.slug;
    const link = new URL(s.link, document.baseURI);
    if (location.protocol === "file:") link.pathname += "index.html";
    link.searchParams.set("posts", match.last(1).start.options.posts);
    $("solo").href = link.href;
  }
  function start(scenario, post) {
    if (match?.scenario !== scenario) focus = null;
    playing = false;
    seeking = null;
    last = debt = 0;
    sync();
    match = TwinWatch.create(scenario, post, [events(0), events(1)]);
    $("challenge").value = scenario.slug;
    $("change").value = String(match.post);
    set("order-A", W.orders[0].name);
    set("order-B", W.orders[match.post].name);
    $("order-A").title = W.orders[0].hint;
    $("order-B").title = $("change").title = W.orders[match.post].hint;
    url();
    prepare();
  }
  function select(t) {
    focus = t;
    for (const btn of $("towers").children)
      btn.setAttribute("aria-pressed", String(btn.dataset.type === t.type));
    update();
  }
  function prepare() {
    const r = match.round;
    for (const [i, lane] of r.lanes.entries()) {
      if (!lane) continue;
      const arena = arenas[i];
      arena.reset();
      arena.prepare();
      arena.scenery?.prepare(lane.game.road.current, "high");
    }
    const floors = new Set(r.lanes.flatMap((l) => (l ? [l.game.map.name] : [])));
    set("place", Array.from(floors).join(" / "));
    const p = r.lanes.find(Boolean).game.road.current;
    const toll =
      r.number === match.night
        ? p.called
          ? "Ring early"
          : BellRoad.gifts[p.gift].name
        : r.lanes.every(Boolean)
          ? "Both read the field"
          : "Last stand";
    set("toll", toll);
    $("night").replaceChildren(...match.history.map((x) => new Option("Night " + x.number, x.number)));
    $("night").value = String(r.number);
    $("night").disabled = match.history.length === 1;
    posts = match.formation();
    const changed = posts.filter((t) => t.moved);
    $("towers").replaceChildren(
      ...posts.map((t) => {
        const btn = document.createElement("button");
        btn.dataset.type = t.type;
        const img = new Image();
        img.src = "assets/tower-" + (t.type === "spire" ? "bone" : t.type) + ".jpg";
        img.alt = "";
        const span = document.createElement("span");
        span.textContent = t.name;
        const note = document.createElement("small");
        btn.append(img, span, note);
        const detail =
          t.pair[0] && t.pair[1]
            ? t.moved
              ? "Different posts"
              : "Same post"
            : t.pair[0]
              ? "A only"
              : "B only";
        btn.title = t.name + " · " + detail;
        btn.setAttribute("aria-label", btn.title);
        btn.onclick = () => select(t);
        return btn;
      }),
    );
    const moved = changed.length;
    const both = r.lanes.every(Boolean);
    set(
      "moved",
      both
        ? moved === 0
          ? "Same posts"
          : moved === 1
            ? "One tower moved"
            : moved + " towers moved"
        : "One knight remains",
    );
    const at =
      r.number === match.night
        ? "B · " + W.orders[match.post].hint
        : "Both use Read the field after Night " + match.night + ".";
    set("line", at);
    select(
      posts.find((t) => t.type === focus?.type) ||
        changed[0] ||
        posts.find((t) => t.pair.every(Boolean)) ||
        posts[0],
    );
    pause();
  }
  function render() {
    for (const [i, a] of arenas.entries()) {
      const l = match.last(i),
        s = l.view;
      const selected = s.phase === "build" ? s.towers.find((t) => t.type === focus.type) : null;
      a.render(s, { mouse: { inside: false }, nativeSize: true, scout: false, fps: 0, selected });
    }
    redraw = false;
  }
  function laneInfo(key, i) {
    const l = match.last(i),
      g = l.game;
    const stats = match.stats(i);
    const t = focus.pair[i];
    set("hp-" + key, stats.hp + " HP");
    const fires = $("fires-" + key);
    const fireKey = g.lights.map(Number).join("");
    if (fires.dataset.fires !== fireKey) {
      fires.dataset.fires = fireKey;
      fires.setAttribute("aria-label", stats.fires + " fires still lit");
      fires.innerHTML = g.lights.map((on) => '<i class="' + (on ? "lit" : "") + '"></i>').join("");
    }
    set("wounds-" + key, stats.hurt + " taken");
    set("lost-" + key, stats.lost + " stolen");
    set("kills-" + key, stats.kills + " slain");
    const past = !match.round.lanes[i];
    let result = stats.out ? "Fell · N" + stats.night : stats.cleared ? "Survived" : l.done ? "Dawn" : "";
    set(
      "state-" + key,
      result || (match.round.tick === 0 ? "Posts" : seeking != null ? "Seeking" : playing ? "Live" : "Paused"),
    );
    $("stage-" + key).classList.toggle("dead", stats.out);
    $("stage-" + key).classList.toggle("safe", !stats.out && l.done);
    const cover = $("shade-" + key);
    cover.hidden = !result;
    if (result)
      set(cover.id, stats.out ? "Fell on Night " + stats.night : stats.cleared ? "Vesper falls" : "Dawn");
    $("take-" + key).disabled = seeking != null;
    $("take-" + key).title = l.done
      ? "Take over four seconds before this fight ends"
      : "Take over at this instant";
    set("card-" + key, past ? "Night " + stats.night : focus.name + (t ? " · Lv " + t.level : ""));
    const target = l.start.build.forecast.watch ? "thief" : "boss";
    const report = past
      ? "Fell at " + clock(g.tick)
      : !t
        ? "No post"
        : t.type === "font"
          ? t.range + " reach · " + t.heal.toFixed(1) + " HP/s"
          : !match.round.tick
            ? t.range + " reach · " + Math.round(100 * t.coverage) + "% of " + target + " path"
            : l.dealt(t).toLocaleString("en-US") + " dealt · " + (t.range + " reach");
    set("effect-" + key, report);
  }
  const thiefTick = () =>
    Math.min(...match.round.entries.map((e) => e?.build.forecast.watch?.arrive ?? Infinity));
  const woundTick = () => Math.min(...match.round.lanes.map((l) => l?.firstHit ?? Infinity));
  function update() {
    const r = match.round;
    const moving = seeking != null;
    const clockText = clock(r.tick);
    set("time", clockText);
    $("time").title = r.tick + " ticks";
    $("run").disabled = false;
    $("controls").setAttribute("aria-busy", String(moving));
    set(
      "run",
      moving ? "Stop" : playing ? "Pause" : match.canGo ? "Next night" : match.done ? "Replay" : "Play",
    );
    $("back").disabled = moving || r.tick === 0;
    $("next").disabled = moving || match.done;
    $("end").disabled = moving || match.done;
    $("hit").disabled = moving || (match.done && !Number.isFinite(woundTick()));
    $("thief").disabled = moving || !Number.isFinite(thiefTick());
    $("restart").disabled = !moving && !playing && r.tick === 0;
    const active = r.lanes.filter(Boolean);
    if (match.done) {
      const escape = active.filter((l) => l.game.phase === "win");
      const won = match.stats(0).cleared ? "A" : "B";
      const result = match.canGo
        ? "Continue to Night " +
          (r.number + 1) +
          " with the surviving knight" +
          (active.every((l) => l.game.phase === "road") && active.length === 2 ? "s." : ".")
        : escape.length === 2
          ? "Both survive. Compare their wounds and stolen fires."
          : escape.length === 1
            ? won + " survives. Can you save " + (won === "A" ? "B" : "A") + "?"
            : "Neither survived. Try another order or step in.";
      set("line", result);
    }
    letters.forEach(laneInfo);
    for (const [j, t] of posts.entries()) {
      const el = $("towers").children[j].lastElementChild;
      let value = t.pair.every(Boolean) ? (t.moved ? "Moved" : "Same post") : t.pair[0] ? "A only" : "B only";
      if (r.tick > 0)
        value =
          t.type === "font"
            ? "Healing"
            : t.pair.map((p, i) => (p ? match.last(i).dealt(p).toLocaleString("en-US") : "–")).join(" / ");
      if (el.textContent !== value) el.textContent = value;
    }
    nextUI = performance.now() + 100;
    invalidate();
  }
  function pause() {
    playing = false;
    seeking = null;
    last = debt = 0;
    sync();
    update();
  }
  function restart(n) {
    match.rewind(n);
    prepare();
  }
  function play() {
    if (seeking != null || playing) return pause();
    if (match.canGo) {
      match.next();
      prepare();
      return;
    }
    if (match.done) return restart(match.night);
    playing = true;
    last = debt = 0;
    sync();
    update();
  }
  function jump(goal) {
    if (seeking != null) return;
    if (goal === "hit" && Number.isFinite(woundTick())) goal = woundTick() - 2 * E.HZ;
    if (goal !== "hit") {
      goal = Math.max(0, goal);
      if (goal < match.round.tick) restart();
    }
    playing = false;
    seeking = goal;
    debt = last = 0;
    sync();
    update();
  }
  // Yield regularly, including on touch devices. No recorded impulses
  // can run backwards. Rewinding replays the same legal decisions.
  function seek() {
    const began = performance.now();
    do {
      if (seeking === "hit" && Number.isFinite(woundTick())) {
        const goal = woundTick() - 2 * E.HZ;
        restart();
        jump(goal);
        return;
      }
      if (match.done || match.round.tick >= seeking) {
        pause();
        return;
      }
      match.step();
    } while (performance.now() - began < 13);
  }
  function advance(now) {
    if (last) debt += Math.min(0.22, Math.max(0, now - last) / 1000) * rate();
    last = now;
    const then = performance.now();
    const who = audible();
    let ticks = 0;
    while (debt >= E.dt && match.step()) {
      debt -= E.dt;
      ticks++;
      if (performance.now() - then >= 15) break;
    }
    debt = Math.min(debt, 0.25);
    if (ticks) {
      arenas.forEach((a) => a.tick(E.dt * ticks));
      invalidate();
    }
    if (match.done) pause();
    else if (!prefs.muted) {
      if (who !== audible()) sync();
      sound.tick(match.last(audible()).game, debt);
    }
  }
  function fail(err) {
    console.error(err);
    expired = true;
    playing = false;
    seeking = null;
    $("fatal").hidden = false;
    sync();
  }
  function frame(now) {
    if (expired) return;
    try {
      if (hidden()) last = 0;
      else {
        if (seeking != null) seek();
        else if (playing) advance(now);
        if ((playing || seeking != null) && now >= nextUI) update();
        if (redraw) render();
      }
      requestAnimationFrame(frame);
    } catch (e) {
      fail(e);
    }
  }
  function stepIn(i) {
    pause();
    const { query, dawn } = match.enter(i);
    const link = new URL("index.html", document.baseURI);
    link.search = query;
    RoadPassage.leave(link.search, dawn);
    location.assign(link.href);
  }
  function controls() {
    duels.forEach((c) => $("challenge").add(new Option(c.title, c.slug)));
    W.orders.slice(1).forEach((o, i) => $("change").add(new Option(o.name, i + 1)));
    $("challenge").onchange = () => start(duels.find((d) => d.slug === $("challenge").value));
    $("change").onchange = () => start(match.scenario, +$("change").value);
    $("run").onclick = play;
    $("restart").onclick = () => restart();
    $("back").onclick = () => jump(match.round.tick - 5 * E.HZ);
    $("next").onclick = () => jump(match.round.tick + 5 * E.HZ);
    $("thief").onclick = () => jump(thiefTick() - 2 * E.HZ);
    $("hit").onclick = () => jump("hit");
    $("end").onclick = () => jump(Infinity);
    $("night").onchange = () => restart(+$("night").value);
    $("speed").onclick = () => {
      set("speed", rate() === 1 ? "2×" : rate() === 2 ? "4×" : "1×");
      sync();
    };
    $("audio").onclick = () => {
      $("audio").setAttribute("aria-pressed", String(!enabled()));
      prefs.muted = !enabled();
      if (enabled()) {
        sound.open();
        sound.preload();
      }
      sync();
    };
    $("help").onclick = () => {
      $("rules").showModal();
      sync();
    };
    $("rules").onclose = sync;
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("resize", invalidate);
    document.addEventListener("keydown", (event) => {
      if (
        hidden() ||
        !match ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target.closest("select,input,textarea")
      )
        return;
      const k = event.key;
      if (k === " " && (!event.target.closest("button,a") || event.target === $("run"))) play();
      else if (k === "Home") restart();
      else if (k === "ArrowLeft") $("back").click();
      else if (k === "ArrowRight") $("next").click();
      else return;
      event.preventDefault();
    });
    letters.forEach((ch, i) => {
      $("take-" + ch).onclick = () => stepIn(i);
      const floor = $("floor-" + ch);
      floor.onclick = (ev) => {
        const b = floor.getBoundingClientRect();
        const x = ((ev.clientX - b.left) * GRIM.WORLD.w) / b.width,
          y = ((ev.clientY - b.top) * GRIM.WORLD.h) / b.height;
        const found = posts
          .map((t) => ({ t, post: t.pair[i] }))
          .filter((v) => v.post)
          .map((v) => ({ ...v, gap: Math.hypot(v.post.x - x, v.post.y - y) }))
          .sort((a, b) => a.gap - b.gap)[0];
        if (found && found.gap < Math.max(36, (18 * GRIM.WORLD.w) / b.width)) select(found.t);
        else if (seeking == null && !match.done) play();
      };
    });
  }
  try {
    controls();
    const scenario = duels.find((d) => d.slug === qs.get("case")) || duels.find((d) => d.slug === "graves");
    const arg = qs.get("order");
    start(scenario, /^[1-3]$/.test(arg) ? Number(arg) : undefined);
    document.fonts.ready.then(invalidate);
    requestAnimationFrame(frame);
  } catch (e) {
    fail(e);
  }
})();
