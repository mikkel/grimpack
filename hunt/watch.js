/* Spectate the same two controllers the evaluation runs. A seek replays
   every previous night in bounded chunks so the controls stay live. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const text = (id, v) => {
    const el = $(id);
    if (el.textContent !== String(v)) el.textContent = v;
  };
  const params = new URLSearchParams(location.search);
  const valid = (v) => /^\d{1,10}$/.test(v) && Number(v) <= 0xffffffff;
  const settings = {
    muted: true,
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    subdued: matchMedia("(prefers-reduced-motion: reduce)").matches,
    music: 0.45,
    effects: 0.62,
  };
  try {
    const saved = JSON.parse(localStorage.getItem("grimpack-settings"));
    if (typeof saved?.subdued === "boolean") settings.subdued = saved.subdued;
    settings.reduced ||= saved?.reduced === true;
  } catch {
    /* Storage may be unavailable in a private tab. */
  }
  const ui = { mouse: { inside: false }, scout: true, fps: 0 };
  const D = GrimDuel,
    sound = GrimAudio(settings, { deferSamples: true });
  const rate = () => Number($("speed").value);
  const modal = $("replay-window"),
    covered = () => modal.open || $("trials-window").open,
    film = $("clip"),
    showClip = $("show-clip");
  let seed = valid(params.get("seed")) ? +params.get("seed") : Number($("seed").value);
  let difficulty = params.get("mode") === "vigil" ? "vigil" : "torment";
  let view = params.get("horde") === "classic" ? "classic" : "hunt";
  let duel,
    trail,
    paused = settings.reduced,
    seeking = 0,
    seekTick = 0,
    last = 0,
    acc = 0,
    dirty = true,
    refresh = 0,
    clockNight = 0;
  let previous,
    decision,
    shownAt = 0;
  const game = () => duel.games[view],
    other = () => (view === "hunt" ? "classic" : "hunt");
  const arena = GrimArena(
    $("duel"),
    settings,
    ({ target }) => {
      const url = new URL(target.src);
      if (!url.searchParams.has("retry")) {
        url.searchParams.set("retry", "1");
        target.src = url.href;
      }
    },
    null,
    () => {
      dirty = true;
    },
  );
  function receive(id, type, data, s) {
    if (seeking || id !== view || !s) return;
    if (type === "cue") sound.cue(data);
    if (type === "sound") sound.cue({ name: data });
    else if (type !== "banner" && type !== "log") arena.event(type, data, s);
  }
  function sync() {
    settings.muted = $("audio").getAttribute("aria-pressed") !== "true" || rate() !== 1;
    $("slash").style.display = settings.muted ? "" : "none";
    sound.sync(game(), paused || !!seeking || document.hidden || covered() || duel.over());
  }
  function updateLink(night) {
    const query = new URLSearchParams({ seed, mode: difficulty });
    if (view === "classic") query.set("horde", "classic");
    $("challenge").href = (location.protocol === "file:" ? "index.html" : "./") + "?" + query + (view==="classic"?"":"&journey=0");
    if (night > 1) query.set("night", night);
    const tick = seeking ? seekTick : paused ? game().tick : 0;
    if (tick > 0) query.set("tick", tick);
    try {
      const url = new URL(location.href);
      url.search = query;
      history.replaceState(null, "", url.href);
    } catch {
      /* A local file can play even if changing the URL is blocked. */
    }
  }
  function resetView() {
    ui.pin = null;
    previous = decision = null;
    clockNight = refresh = acc = last = 0;
    shownAt = -1000;
    arena.reset();
    dirty = true;
    sync();
  }
  function jump(night, tick = 0) {
    seekTick = tick;
    if (tick) paused = true;
    seeking = night > 1 || tick ? night : 0;
    duel = D.create(seed, difficulty, receive);
    trail = D.trail();
    if (night >= 3) arena.prepare();
    resetView();
    updateLink(night);
    updateUI();
  }
  const hints = {
    pincer: ["A wing breaks away", "Watch the copper fangs. A flanker leaves the chase to cut off an escape."],
    seals: [
      "Closing an exit",
      "The pack found a gap. One hunter is moving to cover it while another keeps up the chase.",
    ],
    pursuit: ["Closing the gap", "The pack saw a burst of speed. A hunter is closing in before the next dodge."],
    ambushes: ["An ambush", "The pack picked a breach along a likely escape route. Its mark stays put."],
    screens: ["Guarding the thief", "Gold fangs mark a hunter cutting across the approach to a threatened fire."],
    delayed: [
      "A second attack",
      "An attacker held back while another committed. The new warning locks its angle.",
    ],
    cuts: ["Leading the strike", "A hunter aimed ahead of the knight. The warning shows the committed line."],
  };
  // The angle is the commitment already visible in an attack warning.
  function lockedCast(s) {
    if (!paused || !ui.scout || ui.pin || !s.hunt || s.phase !== "wave") return null;
    const ready = (e) => e.type === "cultist" && e.aimAngle != null && !e.hiddenNow && !e.dead;
    const id = s.hunt.trace?.id;
    return s.enemies.find((e) => e.id === id && ready(e)) || s.enemies.find(ready);
  }
  // Only show waypoints that a living hunter has used. Contact and
  // stone can divert them.
  function orders(s) {
    if (!paused || ui.pin || !ui.scout || !s.hunt?.forecast || s.phase !== "wave" || s.tail) return [];
    return s.enemies.filter((e) => {
      const o = e.order;
      return (
        o?.used &&
        (o.role === "cut" || o.role === "guard") &&
        !e.dead &&
        !e.hiddenNow &&
        !e.windT &&
        !e.chargeT &&
        !e.staggerT &&
        !e.phaseT &&
        !e.route &&
        !e.centerLane &&
        s.tick <= o.until &&
        Math.hypot(o.x - e.x, o.y - e.y) > 27
      );
    });
  }
  function tactic(s) {
    const t = s.hunt,
      n = t?.counts;
    $("moves").hidden = !t;
    $("vision").disabled = !t;
    $("vision").setAttribute("aria-pressed", !!t && ui.scout);
    const pin = $("pin");
    pin.hidden = !t;
    pin.disabled = !!seeking || (!ui.pin && (!t?.forecast || s.phase !== "wave"));
    pin.setAttribute("aria-pressed", !!ui.pin);
    text("pin-caption", ui.pin ? "Clear mark" : "Test the eye");
    text("observed", t ? "Hunting pack · Night " + s.wave : "Classic pack · Night " + s.wave);
    const event = t?.trace;
    // While running, leave time to read the last hint. A paused link
    // should show the same order whether we stepped or sought to it.
    if (
      event &&
      event !== previous &&
      (paused || (s.tick - event.tick < 30 && (s.tick - shownAt > 116 || !decision)))
    ) {
      decision = hints[event.key];
      shownAt = event.tick;
      previous = event;
    }
    const rival = duel.games[other()];
    const [head, copy] = D.finished(s)
      ? [
          s.phase === "win"
            ? "Ten nights held"
            : s.stats.cause === "Last light"
              ? "All four fires lost"
              : "A killing blow",
          (s.phase === "win"
            ? "The knight held the cathedral."
            : s.stats.cause === "Last light"
              ? "The thief took the last flame."
              : "The final hit came from " + s.stats.cause + ".") +
            (D.finished(rival) ? " Pick any night to replay it." : " Switch packs to follow the other fight."),
        ]
      : s.phase === "build"
        ? ["A moment at dawn", "The knight will draft again when both fights finish this night."]
        : !t
          ? [
              "The original pursuit",
              "The classic pack uses the original routes, attack timing and aim. Switch to see the hunters on this seed.",
            ]
          : !t.forecast
            ? ["Out of sight", "The pack needs a clear view of the knight. Fog and stone can break the trail."]
            : event?.key === "cuts" && t.counts.reads && Math.abs(t.memory.side) > 0.27 && s.tick - event.tick < 88
              ? [
                  "Reading the dodge",
                  "Recent sidesteps favored one side. The hunters are biasing their aim toward it.",
                ]
              : decision && s.tick - shownAt < 180
                ? decision
                : [
                    "Tracking the knight",
                    ui.scout
                      ? "The eye shows a one-second forecast from earlier sightings. Watch for a sudden turn."
                      : "The hunters are estimating the next move. Turn on the eye to see their prediction.",
                  ];
    const inspect = orders(s).length > 0;
    text("decision", inspect ? "Inside the hunt" : head);
    text(
      "readout",
      inspect ? "Arrows show the pack’s orders. Copper cuts off a retreat. Gold guards a thief." : copy,
    );
    const casting = lockedCast(s);
    if (casting) {
      const angle = (((casting.aimAngle * 180) / Math.PI + 360) % 360).toFixed(1);
      text("decision", "Cultist · " + angle + "°");
      text("readout", "The marked cultist has locked its aim. Tap the clock to step through the cast.");
    }
    if (ui.pin) {
      const { error, travel } = ui.pin;
      text("decision", error == null ? "A prediction held still" : error + " px off target");
      text(
        "readout",
        error == null
          ? "The eye stays where the pack expected the knight to be. Blue traces the actual path."
          : "The knight ended " +
              travel +
              " px from the sighting. Blue traces the path. The eye is the one-second prediction.",
      );
    }
    if (n) {
      text("pins", n.pincer);
      text("led", n.cuts);
      text("holds", n.held + n.delayed);
    }
  }
  function updateUI() {
    const s = game(),
      end = duel.over();
    const action = end ? "Replay" : paused ? "Play" : "Pause";
    const name = end ? "again" : paused ? "play" : "pause";
    $("toggle").setAttribute("aria-label", action);
    $("toggle").title = action + " (Space)";
    $("toggle").firstElementChild.firstElementChild.setAttribute("href", "#" + name);
    $("replay").disabled = !!seeking;
    $("step").disabled = !!seeking || end;
    $("jump").value = String(seeking || s.wave);
    $("stage").setAttribute("aria-busy", !!seeking);
    for (const h of D.sides) {
      const g = duel.games[h],
        p = g.player;
      $(h).setAttribute("aria-pressed", h === view);
      const state =
        g.phase === "win"
          ? "Victory"
          : g.phase === "dying" || g.phase === "over"
            ? "Fallen"
            : g.phase === "build"
              ? "Dawn"
              : "Night " + g.wave;
      text(h + "-state", state);
      const fires = g.lights.filter(Boolean).length;
      text(h + "-hp", Math.ceil(p.hp) + " HP · " + fires + (fires === 1 ? " fire" : " fires"));
      text(h + "-hits", g.stats.hits + (g.stats.hits === 1 ? " hit" : " hits"));
      $(h + "-meter").style.width = Math.min(100, (100 * p.hp) / p.maxHp) + "%";
    }
    text("chapter", "Night " + s.wave);
    text("place", ui.pin ? (ui.pin.error == null ? "Eye fixed" : ui.pin.error + " px off") : s.map.name);
    const secs = Math.floor(s.tick / 60);
    text(
      "clock",
      Math.floor(secs / 60) +
        ":" +
        String(secs % 60).padStart(2, "0") +
        (paused ? "." + Math.floor((s.tick % 60) / 6) : ""),
    );
    tactic(s);
    const done = D.finished(s);
    $("curtain").hidden = !seeking && !done && s.phase !== "build";
    if (!$("curtain").hidden) {
      const title = seeking
        ? "Playing to Night " + seeking
        : s.phase === "win"
          ? "The knight survived"
          : s.phase === "over"
            ? s.stats.cause === "Last light"
              ? "The last fire fell"
              : "The knight fell"
            : "Dawn";
      const desc = seeking
        ? "Simulating both fights · Night " + duel.night
        : s.phase === "build"
          ? duel.games[other()].phase === "wave"
            ? "Waiting for the other fight. Switch packs to watch."
            : "The knight is preparing for the next night."
          : (s.stats.cause ? "Defeated by " + s.stats.cause + " · " : "") +
            s.kills +
            " slain" +
            (end ? "" : " · Watch the other pack");
      text(
        "overline",
        seeking
          ? "Same seed · Two packs"
          : (view === "hunt" ? "Hunting pack" : "Classic pack") + " · Night " + s.wave,
      );
      text("verdict", title);
      text("result", desc);
    }
  }
  const toggle = () => {
    ui.pin = null;
    if (duel.over()) {
      paused = false;
      jump(1);
      return;
    }
    paused = !paused;
    dirty = true;
    acc = last = 0;
    updateLink(seeking || game().wave);
    sync();
    updateUI();
  };
  for (const h of D.sides)
    $(h).onclick = () => {
      if (view === h) return;
      view = h;
      sound.sync(null, true);
      resetView();
      updateLink(seeking || game().wave);
      updateUI();
    };
  $("toggle").onclick = toggle;
  $("pin").onclick = () => {
    if (covered() || seeking) return;
    if (ui.pin) {
      paused = true;
      ui.pin = null;
    } else {
      ui.pin = trail.pin(game());
      if (!ui.pin) return;
      ui.scout = true;
      paused = false;
      // On a small phone the button can be below the fold. Keep the
      // measured floor and the error readout together when it stops.
      document.querySelector(".scene").scrollIntoView({ block: "nearest" });
    }
    dirty = true;
    acc = last = refresh = 0;
    updateLink(game().wave);
    sync();
    updateUI();
  };
  $("vision").onclick = () => {
    ui.pin = null;
    ui.scout = !ui.scout;
    dirty = true;
    updateUI();
  };
  $("audio").onclick = () => {
    const on = $("audio").getAttribute("aria-pressed") !== "true";
    $("audio").setAttribute("aria-pressed", on);
    if (on) {
      $("speed").value = "1";
      settings.muted = false;
      sound.open();
      sound.preload();
    }
    sync();
  };
  $("speed").onchange = () => {
    if (rate() !== 1) $("audio").setAttribute("aria-pressed", false);
    sync();
  };
  // Leave the live pair exactly where the spectator parked them. No
  // movie or caption bytes are requested until the recording is opened.
  // On portrait phones, keep the link next to the knight, above the
  // seed form. Move the same anchor to retain normal link behavior.
  const portrait = matchMedia("(max-width: 560px) and (orientation: portrait)");
  function placeClip() {
    if (portrait.matches) document.querySelector(".intro").append(showClip);
    else document.querySelector("footer nav").prepend(showClip);
  }
  placeClip();
  portrait.addEventListener("change", placeClip);
  function filmHash(hash) {
    try {
      const url = new URL(location.href);
      url.hash = hash;
      history.replaceState(null, "", url);
    } catch {
      /* The two recordings also work directly from disk. */
    }
  }
  const story = $("one-hex"),
    packs = $("two-packs");
  // Native video controls obscure the note at the foot of a paused
  // frame. Give it a second home outside the picture, including seeks.
  const hexNotes = [
    [2.8, "The cultist turns its aim by 8.4° in the upper fight."],
    [152 / 30, "Both bolts are in flight. The knight can still dodge."],
    [226 / 30, "The upper hex hits for 14 damage. The lower one misses."],
    [308 / 30, "Each knight reacts to its own fight."],
    [433 / 30, "A wraith kills the knight above. Below, it wins all ten."],
  ];
  const packNotes = [
    [0.1, "The eye marks the pack’s one-second prediction."],
    [166 / 30, "A flanker moves to cut off an open escape route."],
    [301 / 30, "A hunter adjusted its aim before the line locked."],
    [514 / 30, "The knight survived all ten nights against Classic."],
  ];
  function filmNote() {
    if (!modal.open) return;
    let note = film.getAttribute("aria-label");
    if (film.paused) {
      const cues = story.getAttribute("aria-pressed") === "true" ? hexNotes : packNotes;
      for (const [time, line] of cues) if (time <= film.currentTime) note = line;
    }
    text("clip-desc", note);
  }
  for (const event of ["play", "pause", "timeupdate", "seeked"]) film.addEventListener(event, filmNote);
  function playClip(hex, linked = false) {
    if (!modal.open) {
      modal.showModal();
      film.muted = linked;
      sync();
    }
    const description = hex
      ? "Same hunting pack twice. Only one cultist’s aim changes below."
      : "Hunting pack above, Classic below. Same seed and knight.";
    text("clip-desc", description);
    film.setAttribute("aria-label", description);
    story.setAttribute("aria-pressed", hex);
    packs.setAttribute("aria-pressed", !hex);
    const link = hex ? story : showClip;
    const source = hex ? story.dataset.src : showClip.href;
    $("clip-file").href = source;
    filmHash(hex ? "hex" : "duel");
    const play = () => {
      if (modal.open && !(linked && settings.reduced)) film.play().catch(() => {});
    };
    if (film.dataset.src !== source || film.error) {
      film.dataset.src = source;
      film.poster = (hex ? story : packs).dataset.poster;
      const webm = !!film.canPlayType('video/webm; codecs="vp9, opus"');
      const mp4 = !!film.canPlayType("video/mp4");
      const small =
        webm &&
        (innerWidth < 700 ||
          navigator.connection?.saveData ||
          matchMedia("(prefers-reduced-data: reduce)").matches ||
          !mp4);
      film.onerror = () => {
        if (!modal.open || !(small ? mp4 : webm)) return;
        film.onerror = null;
        film.src = small ? source : link.dataset.small;
        play();
      };
      const old = film.querySelector("track");
      const captions = old.cloneNode(false);
      captions.src = hex ? story.dataset.source : old.dataset.src;
      const showing = old.track.mode === "showing";
      old.replaceWith(captions);
      if (showing) captions.track.mode = "showing";
      film.src = small ? link.dataset.small : source;
    }
    if (film.readyState && film.currentTime) film.currentTime = 0;
    play();
  }
  showClip.onclick = (ev) => {
    if (!modal.showModal || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    playClip(false);
  };
  packs.onclick = () => playClip(false);
  story.onclick = () => playClip(true);
  $("inspect-cast").onclick = (e) => {
    if (!(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)) modal.close();
  };
  $("dismiss").onclick = () => modal.close();
  modal.onclick = (e) => {
    if (e.target === modal) modal.close();
  };
  modal.onclose = () => {
    film.pause();
    if (location.hash === "#hex" || location.hash === "#duel") filmHash("");
    last = 0;
    sync();
  };
  document.addEventListener("visibilitychange", () => {
    acc = last = 0;
    sync();
  });
  // Advance the same two simulations through one tracking interval.
  // Match the normal clock on both sides, including dawn and defeat.
  function step() {
    if (seeking || covered() || duel.over()) return;
    ui.pin = null;
    paused = dirty = true;
    acc = last = refresh = 0;
    sync();
    let ticks = 0;
    while (ticks < GrimTracking.interval && !duel.over()) {
      advance();
      ticks++;
    }
    arena.tick(ticks * GrimEngine.dt);
    updateLink(game().wave);
    updateUI();
  }
  $("step").onclick = step;
  document.addEventListener("keydown", (ev) => {
    if (
      ev.key === "ArrowRight" &&
      !covered() &&
      !ev.altKey &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.target.matches("input,select,textarea,[contenteditable]")
    ) {
      ev.preventDefault();
      step();
      return;
    }
    if (covered() || ev.target.matches("input,button,select,a") || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === " " && !ev.repeat) {
      ev.preventDefault();
      toggle();
    }
  });
  for (let i = 1; i <= 10; i++) $("jump").append(new Option("Night " + i, i));
  $("jump").onchange = () => jump(Number($("jump").value));
  $("replay").onclick = () => jump(game().wave);
  $("seed").value = seed;
  $("mode").value = difficulty;
  $("seed").oninput = () => $("seed").setCustomValidity("");
  $("match").onsubmit = (ev) => {
    ev.preventDefault();
    if (!valid($("seed").value)) {
      $("seed").setCustomValidity("Use a seed from 0 to 4294967295.");
      $("seed").reportValidity();
      return;
    }
    seed = Number($("seed").value);
    difficulty = $("mode").value;
    paused = false;
    jump(1);
  };
  function advance() {
    const prev = game().phase;
    const hunter = duel.games.hunt;
    if (hunter.phase === "wave") trail.record(hunter);
    duel.step();
    if (ui.pin) {
      if (!trail.measure(ui.pin, hunter)) ui.pin = null;
      else if (ui.pin.error != null) {
        paused = true;
        acc = last = refresh = 0;
        updateLink(game().wave);
        sync();
      }
    }
    if (clockNight !== duel.night) {
      if (duel.night >= 2) arena.prepare();
      if (clockNight) updateLink(game().wave);
      clockNight = duel.night;
      decision = previous = null;
      shownAt = -1000;
      arena.settle();
      refresh = 0;
    }
    if (game().phase !== prev) {
      refresh = 0;
      sync();
    }
  }
  function frame() {
    if (document.hidden || covered()) {
      last = 0;
      requestAnimationFrame(frame);
      return;
    }
    const now = performance.now(),
      delta = last ? Math.min(0.14, (now - last) / 1000) : 0;
    last = now;
    if (seeking) {
      const deadline = now + 13;
      // A link to a paused turn is just a clock value. Replay the
      // campaign and rebuild the recent trail so the eye is testable.
      // Stop if the selected knight fell or cleared this night early.
      const pending = () => {
        if (duel.over()) return false;
        if (duel.night !== seeking) return duel.night < seeking;
        const s = game();
        return s.phase === "dying" || (s.phase === "wave" && s.tick < seekTick);
      };
      while (pending() && performance.now() < deadline) {
        const hunter = duel.games.hunt;
        if (duel.night === seeking && hunter.phase === "wave") trail.record(hunter);
        duel.step();
      }
      if (!pending()) {
        seeking = 0;
        seekTick = 0;
        resetView();
        updateLink(game().wave);
      }
      dirty = true;
    } else if (!paused && !duel.over()) {
      acc += delta * rate();
      let count = 0;
      while (acc >= GrimEngine.dt && !paused && !duel.over() && count < 24) {
        acc -= GrimEngine.dt;
        advance();
        count++;
      }
      if (count) {
        arena.tick(count * GrimEngine.dt);
        dirty = true;
      }
      if (duel.over() || paused) sync();
      else if (!settings.muted) sound.tick(game(), acc);
    }
    if (dirty) {
      if (!seeking) {
        ui.orders = orders(game());
        ui.casting = lockedCast(game());
        arena.render(game(), ui);
      }
      if (now >= refresh || duel.over()) {
        updateUI();
        refresh = now + 90;
      }
      dirty = false;
    }
    requestAnimationFrame(frame);
  }
  try {
    const at = params.get("tick");
    jump(
      /^(?:[1-9]|10)$/.test(params.get("night")) ? +params.get("night") : 1,
      /^\d{1,4}$/.test(at) && +at < 9600 ? +at : 0,
    );
    if (modal.showModal && (location.hash === "#hex" || location.hash === "#duel")) {
      playClip(location.hash === "#hex", true);
    }
    // An unavailable optional trial browser should not stop a match.
    if (!window.GrimLedger) $("browse").href = document.querySelector(".sources").href;
    window.GrimLedger?.(
      () => {
        acc = last = 0;
        sync();
      },
      (id, night) => {
        seed = id;
        difficulty = "torment";
        view = "hunt";
        $("seed").setCustomValidity("");
        $("seed").value = id;
        $("mode").value = difficulty;
        paused = settings.reduced;
        jump(night);
        $("toggle").focus({ preventScroll: true });
        $("stage").scrollIntoView({ block: "start" });
      },
    );
    requestAnimationFrame(frame);
  } catch (e) {
    $("fault").hidden = false;
    text("fault", "The fight could not load. Reload the page to try again.");
    throw e;
  }
})();
