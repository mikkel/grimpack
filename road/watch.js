/* The player can rewind to any dawn or compare a decision in isolation.
   No clock, renderer, experiment or UI action writes to a game save. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const text = (id, v) => {
    const el = $(id);
    if (el.textContent !== String(v)) el.textContent = v;
  };
  const pressed = (id, v) => $(id).setAttribute("aria-pressed", String(!!v));
  const G = GRIM,
    J = BellRoad,
    W = RoadWitness,
    E = GrimEngine;
  const params = new URLSearchParams(location.search);
  const ashglass = params.get("art") === "ashglass" || (!params.has("art") && /^https?:$/.test(location.protocol));
  document.body.classList.toggle("ashglass", ashglass);
  const classic = params.get("art") === "classic";
  const signals = RoadSignals(params.get("net"), () => {
    decisions.refresh();
    link();
    ready();
  });
  const valid = (x) => /^\d{1,10}$/.test(x) && Number(x) <= 0xffffffff;
  const nightOf = (x) => (/^(?:[1-9]|10)$/.test(x) ? +x : 1);
  const start = {
    seed: valid(params.get("seed")) ? +params.get("seed") : 100,
    mode: params.get("mode"),
    way: params.get("way"),
    posts: params.get("posts"),
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prefs = { muted: true, subdued: reduced, reduced, music: 0.45, effects: 0.62 };
  try {
    const saved = JSON.parse(localStorage.getItem("grimpack-settings"));
    prefs.reduced ||= saved?.reduced === true;
    prefs.subdued ||= saved?.subdued === true;
  } catch {}
  const ui = { mouse: { inside: false }, scout: true, fps: 0 };
  const cover = () => !!document.querySelector("dialog[open]");
  const rate = () => +$("speed").value;
  const corners = ["NW", "NE", "SW", "SE"];
  const silent = () => $("audio").getAttribute("aria-pressed") !== "true";
  const sound = GrimAudio(prefs, { deferSamples: true, ashglass, impact: ashglass });
  let movie,
    paused = prefs.reduced,
    seeking,
    acc = 0,
    last = 0,
    draw = true,
    update = 0,
    wait = 0,
    scrubbing = false;
  let shown,
    activeFire = "",
    noteTimer,
    sample,
    token = 0;
  const game = () => movie.game;
  const ready = () => {
    draw = true;
    update = 0;
  };
  const clock = (n) => {
    const m = Math.floor(n / 3600);
    return m + ":" + String(Math.floor(n / 60) % 60).padStart(2, "0");
  };
  const fix = (x) => {
    const url = new URL(x.target.src);
    if (!url.searchParams.has("retry")) {
      url.searchParams.set("retry", 1);
      x.target.src = url.href;
    }
  };
  const arena = GrimArena($("battle"), prefs, fix, null, ready);
  const floors = RoadFloors(arena.scenery, () => link());
  const initialFloor = params.get("plans");
  let pendingFloor =
    initialFloor === "built" ? -1 : /^[1-8]$/.test(initialFloor) ? Number(initialFloor) - 1 : null;
  let pendingTrial =
    pendingFloor == null && ["roads", "towers"].includes(params.get("compare")) ? params.get("compare") : null;
  let pendingDecision =
    !pendingTrial && pendingFloor == null && signals.active() && /^[1-9]\d{0,3}$/.test(params.get("decision"))
      ? Number(params.get("decision"))
      : 0;
  const decisions = RoadDecisions({
    state: () => ({
      key: signals.active(),
      night: seeking?.night ?? game().wave,
      tick: seeking?.tick ?? game().tick,
      paused,
      seeking: !!seeking,
      options: movie.options,
      site: movie.view.plan.site.name,
      dawn: movie.dawn,
    }),
    pause() {
      paused = true;
      last = acc = 0;
      sync();
      link();
      ready();
    },
    seek: (n) => jump(game().wave, n, true),
    signals,
    link,
  });
  let comparing;
  function notify(message) {
    text("notice", message);
    $("notice").hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => ($("notice").hidden = true), 3200);
  }
  function emit(type, data, s) {
    if (!s || seeking || s.phase === "build" || s.phase === "pack") return;
    if (type === "cue") sound.cue(data);
    if (type === "sound") sound.cue({ name: data });
    else if (type !== "log" && type !== "banner") arena.event(type, data, s);
  }
  function sync() {
    prefs.muted = silent() || rate() !== 1;
    $("slash").style.display = prefs.muted ? "" : "none";
    sound.sync(game(), paused || !!seeking || document.hidden || cover() || movie.ended() || scrubbing);
  }
  function link(instant = paused) {
    const o = movie.options;
    const params = new URLSearchParams({ seed: o.seed, mode: o.mode });
    if (classic) params.set("art", "classic");
    const target = new URL("index.html", document.baseURI);
    target.search = params;
    $("play").href = target.href;
    const duel = new URL("hunt/index.html", document.baseURI);
    duel.search = params;
    $("duel").href = duel.href;
    if (o.way) params.set("way", o.way);
    if (o.posts) params.set("posts", o.posts);
    if (signals.active()) params.set("net", signals.active());
    const choice = decisions.number();
    if (choice) params.set("decision", choice);
    if (floors.selected()) params.set("plans", floors.selected());
    if (comparing && $("experiment").open) params.set("compare", comparing);
    const n = seeking ? seeking.night : game().wave;
    if (n > 1) params.set("night", n);
    const tick = seeking ? seeking.tick : game().tick;
    if (instant) params.set("tick", tick);
    const url = new URL(location.href);
    url.search = params;
    try {
      history.replaceState(null, "", url.href);
    } catch {}
    return url.href;
  }
  // Crop the same two plates at this actual landmark and plot the incoming
  // road and its unchosen brother. These are site coordinates, not a seed icon.
  function landscape(s, view) {
    const at = view.plan.site;
    const { sites, track } = s.road;
    const place = J.coords(at);
    const x = Math.min(424, Math.max(0, place.x - 300));
    const y = place.y - 78;
    const before = sites[at.night - 2]?.find((v) => v.id === track.at(-2)?.id);
    const atXY = (p) => p.x + "," + p.y;
    function line(a, b, ink, width) {
      const d = J.coords(a),
        e = J.coords(b),
        i = (d.y + e.y) / 2;
      return (
        '<path d="M' +
        atXY(d) +
        " Q" +
        (d.x * 0.65 + e.x * 0.35) +
        "," +
        i +
        " " +
        atXY(e) +
        '" stroke="' +
        ink +
        '" stroke-width="' +
        width +
        '" fill="none"/>'
      );
    }
    const art = at.night < 6 ? "valley" : "ascent";
    const pic =
      '<image width="1024" height="1536" y="' +
      (at.night < 6 ? 864 : 0) +
      '" href="assets/road/' +
      art +
      '.webp"/>';
    const branches = at.exits.map((j) => line(at, sites[at.night][j], "#ffcd916e", 2)).join("");
    const passed = before ? line(before, at, "#20100d", 8) + line(before, at, "#ffad4f", 3) : "";
    const other = before?.exits.find((i) => i !== at.index);
    const spare = other == null ? "" : line(before, sites[at.night - 1][other], "#db6754", 2);
    $("map").setAttribute("viewBox", [x, y, 600, 205].join(" "));
    $("map").setAttribute("preserveAspectRatio", "xMidYMid slice");
    $("map").innerHTML =
      pic +
      branches +
      spare +
      passed +
      '<g transform="translate(' +
      atXY(place) +
      ') rotate(45)" stroke="#ffd797"><rect fill="#4a2013" stroke-width="2" x="-14" y="-14" width="28" height="28"/><rect x="-6" y="-6" width="12" height="12" fill="#ffd38d"/></g>';
  }
  const band = (b) => b.count + " " + b.name.toLowerCase();
  function burden(p) {
    const boss = J.bossName(p.site.night);
    if (p.chief)
      return p.band.length
        ? "Returning as elites · " + RoadTimetable.company(p.band)
        : "Every company was called early. Only the usual guard remains.";
    if (!p.band.length) return "Four fires. Keep at least one lit through ten nights.";
    if (p.called) return "Fight " + p.band.map(band).join(" and ") + " here. Neither joins " + boss + ".";
    return "Fight " + band(p.band[0]) + " here. " + band(p.passed) + " join " + boss + " as elites.";
  }
  function matrix(s, v) {
    const f = v.plan.strategy;
    const towers = s.towers.map(
      (t) =>
        '<span style="color:' +
        G.RARITIES[t.rarityIdx].color +
        '"><img alt="" src="' +
        (ashglass ? "assets/ashglass/card-" + t.type + ".webp" : G.CARD[t.type].art) +
        '">' +
        G.CARD[t.type].name +
        " · " +
        t.level +
        "</span>",
    );
    $("towers").innerHTML = towers.join("");
    const names = v.draft.map((c) => G.CARD[c.id].name);
    $("council").innerHTML =
      "<p><b>Drafted</b> · " +
      names.join(", ") +
      "<br><b>" +
      W.orders[v.post].name +
      "</b> · " +
      W.orders[v.post].hint +
      " " +
      (v.moved.length === 1
        ? "One returning tower moved."
        : v.moved.length
          ? v.moved.length + " returning towers moved."
          : "") +
      "</p>";
    $("matrix").innerHTML = "";
    text(
      "scheme",
      v.plan.chief
        ? "At a great bell, every returning company can silence a tower for eleven seconds. Crossing the red cord cuts it."
        : "The thief chooses before the knight opens its pack. Every gate in the timetable is locked.",
    );
    if (!f?.orders) return;
    const difference =
      f.neutral === f.pick
        ? ""
        : " On this floor, ignoring past placements would give " +
          RoadRaid.names[f.orders[f.neutral].form] +
          ".";
    text(
      "scheme",
      "The thief chose the lit row before the draft. Higher scores mean more danger on a 0–100 scale, combining approach, theft, injury and nearby foes. The last line shows how often it expects each defense." +
        difference +
        (v.plan.called ? " The estimates precede the early bell." : ""),
    );
    const rows = f.matrix.map((row, i) => {
      const order = f.orders[i],
        gate = v.plan.forecast.doors[order.i];
      return (
        '<tr class="' +
        (f.pick === i ? "held" : "") +
        '"><th scope="row">' +
        RoadRaid.names[order.form] +
        " · " +
        gate.abbr +
        " → " +
        corners[order.j] +
        "</th>" +
        row
          .map(
            (v, j) =>
              '<td class="' + (movie.view.post === j ? "chosen" : "") + '">' + Math.round(100 * v) + "</td>",
          )
          .join("") +
        "</tr>"
      );
    });
    const weights = f.mix.map((n) => Math.floor(n * 100));
    const leftovers = f.mix.map((v, i) => ({ i, rest: v * 100 - weights[i] })).sort((a, b) => b.rest - a.rest);
    for (let n = 100 - weights.reduce((a, b) => a + b); n > 0; n--) weights[leftovers[n - 1].i]++;
    $("matrix").innerHTML =
      '<table aria-label="Predicted danger by attack and defense"><thead><tr><th>Raid</th><th>Read</th><th>Hold</th><th>Crowd</th><th>Fire</th></tr></thead><tbody>' +
      rows.join("") +
      '</tbody><tfoot><tr><th scope="row">Expected</th>' +
      weights.map((w) => "<td>" + w + "%</td>").join("") +
      "</tr></tfoot></table>";
  }
  function prepare() {
    const s = game(),
      v = movie.view,
      { plans, plan, post, pick, night } = v;
    const o = movie.options;
    shown = v;
    text("night", "Night " + night + " · " + (night < 6 ? "Cinder Vale" : "The Ascent"));
    text("site", plan.site.name);
    landscape(s, v);
    $("settings").querySelector("span").textContent = s.diff.name + " · " + s.seed;
    $("posts").value = String(post);
    $("posts").title = W.orders[post].hint;
    $("offered").hidden = plans.length < 2;
    for (const [i, el] of Array.from($("nights").children).entries()) {
      el.classList.toggle("past", i + 1 < night);
      if (i + 1 === night) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
      el.title = s.road.track[i]
        ? s.road.sites[i].find((v) => v.id === s.road.track[i].id).name
        : "Simulate to Night " + (i + 1);
    }
    if (plans.length > 1) {
      for (const [i, id] of ["left", "right"].entries()) {
        const p = plans[i];
        $(id).innerHTML =
          "<b>" + p.site.name + "</b><small>" + (pick >= 2 ? "Call both" : J.gifts[p.gift].short) + "</small>";
        $(id).title = J.gifts[p.gift].desc + " " + burden(p);
        pressed(id, pick % 2 === i);
      }
      pressed("ring", pick >= 2);
      $("ring").querySelector("small").textContent =
        pick >= 2 ? "Undo · Take blessing" : "Give up the blessing";
      $("ring").querySelector("b").textContent = pick >= 2 ? "Rang early" : "Ring early";
    }
    text("debt", burden(plan));
    text(
      "what",
      o.way
        ? "The knight follows the marked turns and drafts its own cards. Change a choice to replay from this dawn."
        : "A ParticleGAN knight chooses cards and fights. Change a choice to replay this night from dawn.",
    );
    $("compare").innerHTML =
      (plans.length > 1 ? "Play out the fork" : "Compare defenses") + ' <span aria-hidden="true">↗</span>';
    $("timeline").innerHTML = RoadTimetable.show(plan, prefs.subdued);
    $("seek").max = Math.max(...s.forecast.tickets.map((t) => t.arrive)) + 60 * (plan.chief ? 30 : 10);
    matrix(s, v);
    arena.scenery.prepare(plan, "high");
    if (night > 1) arena.prepare();
    link();
  }
  const stories = {
    seals: ["An exit closes", "A hunter covers a gap while the pack chases the knight."],
    pincer: ["The pack splits", "Copper fangs mark a hunter breaking away to cut off the knight."],
    screens: ["Protecting the thief", "Gold fangs mark the hunter that steps between the knight and the fire."],
    pursuit: ["Closing the gap", "The pack saw a burst of speed. A hunter is pressing the chase."],
    delayed: ["A second attack", "A hunter held back while another struck. Watch for the second warning."],
    cuts: ["Aiming ahead", "The mark is fixed. A change of direction can waste the shot."],
    ambushes: ["Something stirs", "The pack has marked a place along a likely escape."],
  };
  function tell(s, v) {
    const watch = s.forecast.watch;
    const cord = s.cords[0];
    const chief = v.plan.chief;
    const f = watch ? corners[watch.id] : "";
    if (s.phase === "win")
      return [
        "The bell falls silent",
        s.stats.stolen
          ? "One knight came through. The valley still remembers the lost fires."
          : "An unbroken journey. All four fires survived.",
        "vesper",
      ];
    if (s.phase === "dying" || s.phase === "over")
      return [
        "The road ends here",
        s.stats.cause === "Last light"
          ? "The last fire is out."
          : "The final blow came from " + s.stats.cause + ".",
        chief || "thief",
      ];
    if (s.phase === "road")
      return [
        s.result.perfect ? "Flawless" : "Dawn",
        s.result.kills + " slain · " + s.result.swept + " ash recovered. The next road awaits.",
      ];
    if (s.thief?.stealAt)
      return [
        "The " + f + " fire is failing",
        "The thief will take it in " +
          Math.max(0, (s.thief.stealAt - s.tick) / 60).toFixed(1) +
          " seconds unless stopped.",
        "thief",
      ];
    if (cord) {
      const t = cord.tower,
        bound = t.bound,
        returning = cord.elder && s.road.current.band.find((o) => o.id === cord.home);
      return [
        G.CARD[t.type].name + (bound ? " falls silent" : " is marked"),
        returning
          ? "The company from " +
            returning.home +
            " has returned. Its cord can silence the tower for eleven seconds."
          : bound
            ? "Crossing the red cord frees the tower before the spell ends."
            : "The company has chosen a tower. Its aim is fixed. The knight can still cut the cord.",
        chief || "thief",
      ];
    }
    if (s.thief || (watch && s.tick >= watch.from && s.tick < watch.arrive))
      return [
        "Thief at the " + s.forecast.doors[watch.edge].name.toLowerCase() + " gate",
        "The " +
          f +
          " fire is the target. " +
          (s.thief?.armor ? "A chain can crack the armor." : "The gold path leads to the fire."),
        "thief",
      ];
    if (s.boss && !s.boss.dead && (!s.hunt?.trace || s.tick % 300 < 157))
      return [
        G.ENEMIES[s.boss.type].name,
        Math.max(1, Math.round((s.boss.hp * 100) / s.boss.maxHp)) +
          "% health · " +
          (s.boss.enraged
            ? "Enraged. Watch the closing rings."
            : "Defeat the boss and every last guard to see dawn."),
        chief,
      ];
    const order = s.hunt?.call;
    if (order) {
      const intent = [
        "The pack spreads to close the exits.",
        "The pack breaks ranks and charges.",
        "The hunters hold back to draw a dodge.",
      ][order.row];
      const answer = [
        "The knight holds course.",
        "The knight looks for a gap through the pack.",
        "The knight tries to draw them wide.",
      ][order.reply];
      return [order.name, intent + " " + answer];
    }
    const trace = s.hunt?.trace;
    if (trace && s.tick - trace.tick < 120 && stories[trace.key]) return stories[trace.key];
    if (s.tick < 196) {
      if (v.plan.called) return ["The bell rang early", burden(v.plan)];
      const gift = J.gifts[v.plan.gift];
      if (gift) return [gift.name, gift.desc];
      return [
        "Cinder Gate",
        "The knight chose " + G.CARD[v.draft[0].id].name + ". The thief will come for the " + f + " fire.",
      ];
    }
    if (!s.lights[watch?.id] && watch && s.tick > watch.arrive)
      return [
        "A fire goes dark",
        "Protect one flame to survive. A lost fire changes the next thief’s options.",
        "thief",
      ];
    if (ui.scout && !s.hunt?.forecast)
      return ["Out of sight", "The pack needs a clear view of the knight. Stone and fog can break its trail."];
    if (watch && s.tick < watch.from)
      return [
        v.plan.raid ? RoadRaid.names[v.plan.raid.form] : "The thief is coming",
        RoadTimetable.intent(v.plan),
        "thief",
      ];
    if (s.volley.cut && s.tick % 450 < 145)
      return ["The cord is cut", "The freed tower can fire again immediately."];
    return ui.scout
      ? [
          "The pack watches",
          "The eye marks where the dead expect the knight in one second. A dash can fool them.",
        ]
      : [v.plan.site.name, J.fields[s.map.field.kind].desc];
  }
  function curtain(s) {
    const done = movie.ended(),
      dawn = s.phase === "road";
    const busy = !!seeking;
    $("curtain").hidden = !(done || dawn || busy);
    if ($("curtain").hidden) return;
    text("where", busy ? "On the way to Night " + seeking.night : "Night " + s.wave + " · " + s.map.name);
    text(
      "ending",
      busy
        ? "Following the knight"
        : done
          ? s.phase === "win"
            ? "Ten nights held"
            : "The last vigil"
          : s.result.perfect
            ? "Flawless"
            : "Dawn",
    );
    text(
      "why",
      busy
        ? "Playing Night " + s.wave + " · " + clock(s.tick)
        : done
          ? s.phase === "win"
            ? s.kills + " slain · " + s.stats.stolen + " fires lost"
            : (s.stats.cause === "Last light" ? "No fires remain." : "Felled by " + s.stats.cause + ".") +
              " Change a decision and try again."
          : s.result.kills + " slain · " + s.result.swept + " ash recovered",
    );
    $("continue").hidden = !done && !paused;
    text("continue", busy ? "Watch from here" : done ? "Start over" : "Next night →");
  }
  function status() {
    decisions.refresh();
    signals.render();
    const s = game();
    if (!seeking && shown !== movie.view) prepare();
    const active = !paused && !seeking && !movie.ended();
    $("step-in").disabled = !!seeking;
    const act = seeking ? "Stop seeking" : movie.ended() ? "Restart" : paused ? "Play" : "Pause";
    $("pause").setAttribute("aria-label", act);
    $("playing").style.display = active ? "" : "none";
    $("paused").style.display = active ? "none" : "";
    text(
      "status",
      seeking
        ? "Seeking"
        : movie.ended()
          ? "Ended"
          : paused
            ? "Paused"
            : s.phase === "road"
              ? "Dawn"
              : s.diff.name,
    );
    text("clock", clock(s.tick));
    text("life", Math.ceil(s.player.hp));
    $("meter").max = s.player.maxHp;
    $("meter").value = Math.max(0, s.player.hp);
    text("kills", s.kills + " slain");
    const flames = s.lights.map(Number).join("");
    if (activeFire !== flames) {
      $("fires").innerHTML = s.lights
        .map(
          (a) =>
            '<svg viewBox="0 0 24 24" aria-hidden="true" class="' +
            (a ? "lit" : "out") +
            '"><use href="#flame"/></svg>',
        )
        .join("");
      $("fires").setAttribute("aria-label", s.lights.filter(Boolean).length + " fires left");
      activeFire = flames;
    }
    for (const id of [
      "left",
      "right",
      "ring",
      "posts",
      "compare",
      "show-floors",
      "seek",
      "step",
      "back",
      "copy",
    ])
      $(id).disabled = !!seeking;
    curtain(s);
    if (seeking) return;
    $("step").disabled = movie.ended();
    if (!scrubbing) {
      if (movie.ended() || s.phase === "road") $("seek").max = Math.max(1, s.tick);
      else if (s.tick > +$("seek").max) $("seek").max = s.tick + 300;
      $("seek").value = s.tick;
      $("seek").setAttribute("aria-valuetext", clock(s.tick) + " · tick " + s.tick);
    }
    const [head, body, actor] = tell(s, movie.view);
    text("heading", head);
    text("context", body);
    $("figure").className = "effigy " + (prefs.subdued ? "" : actor || "");
    let next;
    for (const el of $("timeline").querySelectorAll("li")) {
      const time = +el.dataset.tick;
      const past = s.tick >= time;
      el.classList.toggle("past", past);
      el.classList.toggle("incoming", !past && !next);
      if (!past) next = el;
    }
    const { landed, launches, leads, turns, cut, cords } = s.volley;
    text("aim", landed + " / " + launches);
    text("lead", leads);
    text("curve", turns);
    text("freed", cut + " / " + cords);
  }
  function reset() {
    shown = null;
    last = acc = wait = 0;
    arena.reset();
    ready();
    sync();
    link();
    status();
  }
  function jump(n, tick = 0, pause = paused) {
    paused = pause;
    seeking = { night: n, tick };
    movie.jump(n);
    if (game().wave === n && !tick) seeking = null;
    reset();
  }
  function startMovie(o, n = 1, tick = 0, pause = paused) {
    seeking = { night: n, tick };
    signals.clear();
    movie = W.create(o, emit);
    if (!tick && n === 1) seeking = null;
    paused = pause;
    reset();
  }
  function revise(key, index) {
    if (seeking) return;
    const old = game().wave;
    if ((key === "posts" && index === movie.view.post) || (key === "way" && index === movie.view.pick))
      return jump(old, 0, prefs.reduced);
    movie.revise(key, index);
    paused = prefs.reduced;
    reset();
  }
  function go() {
    if (!movie.next()) return;
    reset();
  }
  function toggle() {
    if (cover()) return;
    if (seeking) {
      seeking = null;
      pendingDecision = 0;
      pendingFloor = pendingTrial = null;
      paused = true;
      reset();
    } else if (movie.ended()) jump(1, 0, false);
    else {
      paused = !paused;
      if (!paused && game().phase === "road") go();
      last = acc = 0;
      link();
      sync();
      ready();
    }
  }
  function one() {
    if (seeking || movie.ended()) return;
    paused = true;
    if (game().phase === "road") go();
    else {
      movie.step();
      arena.tick(E.dt);
    }
    last = acc = 0;
    sync();
    link();
    ready();
  }
  function move(k) {
    if (seeking) return;
    jump(game().wave, Math.max(0, game().tick + k), true);
  }
  function mute() {
    const on = silent() || rate() !== 1;
    pressed("audio", on);
    if (on) {
      $("speed").value = 1;
      sound.open();
      sound.preload();
    }
    sync();
    ready();
  }
  $("pause").onclick = $("battle").onclick = toggle;
  $("continue").onclick = () => {
    if (seeking || movie.ended()) return toggle();
    paused = false;
    go();
  };
  $("back").onclick = () => move(-120);
  $("step").onclick = one;
  $("speed").onchange = () => {
    last = 0;
    sync();
  };
  // Offer the actual tick in the picture, even during fast playback.
  // Returning to the spectator should find the very same moment paused.
  function stepIn() {
    if (seeking || cover() || !movie) return;
    paused = true;
    link(true);
    transfer({take: game().wave, tick: game().tick});
  }
  function transfer(when) {
    const o = movie.options;
    const url = new URL("index.html", document.baseURI);
    const params = new URLSearchParams({ seed: o.seed, mode: o.mode, ...when });
    if (classic) params.set("art", "classic");
    if (o.way) params.set("way", o.way);
    if (o.posts) params.set("posts", o.posts);
    url.search = params;
    RoadPassage.leave(url.search, movie.dawn);
    location.assign(url.href);
  }
  $("step-in").onclick = stepIn;
  $("play-fork").onclick = () => {
    if (!seeking && movie && comparing === "roads" && J.forks.includes(game().wave))
      transfer({cross: game().wave});
  };
  $("audio").onclick = mute;
  $("eye").onclick = () => {
    ui.scout = !ui.scout;
    pressed("eye", ui.scout);
    ready();
  };
  $("seek").oninput = () => {
    scrubbing = true;
    sync();
    text("clock", clock(+$("seek").value));
  };
  $("seek").onchange = () => {
    const n = game().wave,
      tick = +$("seek").value;
    scrubbing = false;
    jump(n, tick, true);
  };
  $("seek").onblur = $("seek").onpointercancel = () => {
    if (scrubbing) {
      scrubbing = false;
      sync();
      ready();
    }
  };
  for (let i = 1; i <= 10; i++) {
    const b = document.createElement("button");
    b.textContent = i;
    b.setAttribute("aria-label", "Night " + i);
    b.onclick = () => jump(i, 0, paused || prefs.reduced);
    $("nights").append(b);
  }
  for (const [i, row] of W.orders.entries()) $("posts").append(new Option(row.name, i));
  $("posts").onchange = () => revise("posts", +$("posts").value);
  $("left").onclick = () => revise("way", movie.view.pick & 2);
  $("right").onclick = () => revise("way", (movie.view.pick & 2) + 1);
  $("ring").onclick = () => revise("way", movie.view.pick ^ 2);
  // Keep the current fight paused during an experiment. The counterfactual
  // uses a separate engine and controller. Yield frequently for input.
  function open(id) {
    $(id).showModal();
    $(id).scrollTop = 0;
    last = 0;
    sync();
  }
  for (const modal of document.querySelectorAll("dialog")) {
    modal.querySelector(".close").onclick = () => modal.close();
    modal.addEventListener("close", () => {
      if (modal.id === "experiment") {
        token++;
        stopTrials();
        comparing = null;
        link();
      }
      last = 0;
      sync();
      ready();
    });
  }
  let halt;
  function stopTrials() {
    halt?.();
    halt = null;
  }
  function compare(key) {
    stopTrials();
    const n = game().wave,
      stop = n < 6 ? 5 : 10,
      ways = key === "way";
    const marker = ++token;
    const v = movie.view;
    if (sample?.view !== v) sample = { view: v, way: [], posts: [] };
    const records = sample[key];
    comparing = ways ? "roads" : "towers";
    text("copy-trial", "Copy comparison");
    link(true);
    const label = (i) => {
      const p = v.plans[i];
      return ways ? [p.site.name, i < 2 ? J.gifts[p.gift].short : "Ring early"] : [W.orders[i].name, ""];
    };
    const rows = [],
      chosen = ways ? v.pick : v.post;
    $("play-fork").hidden = !ways;
    pressed("roads", ways);
    pressed("defenses", !ways);
    $("roads").disabled = v.plans.length === 1;
    text("exp-kicker", game().diff.name + " · Night " + n + " · " + game().seed);
    text(
      "explain",
      ways
        ? "Before the draft, the Double marked its picks for fewer wounds tonight and a safer climb to the bell."
        : "Same floor, cards and gates this night. Only the tower placement rule changes. Select a row to watch.",
    );
    text("end-head", stop === 5 ? "Through the Abbot" : "Through Vesper");
    $("results").replaceChildren();
    for (let i = 0; i < 4; i++) {
      const el = document.createElement("button");
      const [title, second] = label(i);
      el.className = "choice-row" + (i === chosen ? " active" : "");
      el.innerHTML =
        "<span><b>" + title + "</b><small>" + second + "</small></span><span>Waiting</span><span>—</span>";
      if (ways && v.tonight >= 0) {
        if (i === v.tonight)
          el.children[0].insertAdjacentHTML("beforeend", '<span class="omen">Fewer wounds</span>');
        if (i === v.auto)
          el.children[0].insertAdjacentHTML("beforeend", '<span class="omen climb">Safer climb</span>');
      }
      el.disabled = true;
      el.onclick = () => {
        token++;
        $("experiment").close();
        revise(key, i);
      };
      rows.push(el);
      $("results").append(el);
    }
    const fire = (n) => n + " fire" + (n === 1 ? "" : "s");
    function thisNight(f) {
      const duration = (f.ticks / 60).toFixed(1) + "s";
      const loss = f.loss ? "<small>" + fire(f.loss) + " lost</small>" : "";
      return f.hurt + " damage<small>" + duration + "</small>" + loss;
    }
    function display(m) {
      const el = rows[m.index];
      el.disabled = false;
      el.children[1].innerHTML = thisNight(m.first);
      el.children[2].innerHTML = m.cleared
        ? '<b class="held">Survived</b><small>' + fire(m.fires) + " lit<br>" + m.hurt + " damage</small>"
        : '<b class="lost">Fell on ' + m.end + "</b><small>" + m.cause + "</small>";
    }
    records.forEach(display);
    const dawn = movie.dawn,
      options = movie.options;
    const remaining = () => [0, 1, 2, 3].filter((i) => !records[i]);
    const valid = () => token === marker && $("experiment").open;
    function summary() {
      const left = remaining().length;
      if (left) {
        text("working", "Simulating through Night " + stop + " · " + (4 - left) + " of 4 finished");
        return;
      }
      stopTrials();
      const wins = records.filter((t) => t.cleared).length;
      // The viewer orders the two gifts first, then both early calls.
      // This is a strict crossover only if each site has a DIFFERENT
      // winning time, with exactly one survivor on each side.
      if (
        ways &&
        wins === 2 &&
        records[0].cleared !== records[1].cleared &&
        records[0].cleared !== records[2].cleared
      ) {
        const gift = records[0].cleared ? 0 : 1;
        text(
          "working",
          "Timing reversed the result. The knight survived with the blessing at " +
            v.plans[gift].site.name +
            " or the early bell at " +
            v.plans[1 - gift].site.name +
            ".",
        );
        return;
      }
      text(
        "working",
        wins === 4
          ? "The knight survived all four choices."
          : !wins
            ? "The knight fell each time. Try changing an earlier choice."
            : wins + " of 4 choices brought the knight through the bell.",
      );
    }
    function receive({ index, result, progress }) {
      if (!valid()) return;
      if (result) {
        records[index] = result;
        display(result);
        summary();
      } else {
        const row = rows[index];
        if (progress.first) {
          row.children[1].innerHTML = thisNight(progress.first);
        } else {
          const cell = row.children[progress.night === n ? 1 : 2];
          cell.textContent = "Night " + progress.night + " · " + clock(progress.tick);
        }
      }
    }
    summary();
    if (!remaining().length) return;
    halt = RoadComparison({ dawn, options, key, indices: remaining() }, receive, (err) => {
      if (!valid()) return;
      text("working", "The comparison stopped. Close to resume the current fight.");
      console.error(err);
    });
  }
  function showFloors(id) {
    if (seeking || cover()) return;
    open("floors");
    floors.inspect(movie, id);
  }
  $("show-floors").onclick = () => showFloors();
  function showTrials(mode) {
    open("experiment");
    compare(mode === "towers" || movie.view.plans.length === 1 ? "posts" : "way");
  }
  $("compare").onclick = () => showTrials();
  $("return").onclick = () => $("experiment").close();
  $("roads").onclick = () => compare("way");
  $("defenses").onclick = () => compare("posts");
  $("settings").onclick = () => {
    $("seed").value = game().seed;
    $("mode").value = game().difficulty;
    $("seed").setCustomValidity("");
    open("match");
  };
  $("help").onclick = () => open("guide");
  $("random").onclick = () => {
    $("seed").value = crypto.getRandomValues(new Uint32Array(1))[0];
    $("seed").setCustomValidity("");
  };
  $("seed").oninput = () =>
    $("seed").setCustomValidity(valid($("seed").value) ? "" : "Use a whole number between 0 and 4294967295.");
  $("new").onsubmit = (e) => {
    e.preventDefault();
    if (!valid($("seed").value)) return;
    $("match").close();
    startMovie({ seed: +$("seed").value, mode: $("mode").value }, 1, 0, prefs.reduced);
  };
  $("copy").onclick = $("copy-trial").onclick = async (event) => {
    const sharedTrial = event.currentTarget.id === "copy-trial";
    const url = link(true);
    try {
      await navigator.clipboard.writeText(url);
      if (sharedTrial) text("copy-trial", "Link copied");
      else notify("Link copied");
    } catch {
      $("address").value = url;
      open("share");
      $("address").select();
    }
  };
  addEventListener("keydown", (e) => {
    if (cover() || e.altKey || e.metaKey || e.ctrlKey || e.target.matches("select,input,textarea")) return;
    if (e.key === " " && e.target.matches("summary,button,a")) return;
    const act = {
      " ": toggle,
      ".": one,
      ArrowLeft: () => move(-120),
      ArrowRight: () => move(120),
      t: stepIn,
      T: stepIn,
      m: mute,
      M: mute,
      f: () => showFloors(),
      F: () => showFloors(),
      i: signals.toggle,
      I: signals.toggle,
    }[e.key];
    if (act) {
      e.preventDefault();
      if (!e.repeat || e.key === ".") act();
    }
  });
  document.addEventListener("visibilitychange", () => {
    last = 0;
    sync();
    ready();
  });
  function pending() {
    if (movie.ended()) return false;
    const s = game();
    return s.wave < seeking.night || s.phase === "dying" || (s.phase === "wave" && s.tick < seeking.tick);
  }
  function seek() {
    const until = performance.now() + 15;
    while (pending() && performance.now() < until) {
      if (!movie.next()) movie.step();
    }
    if (!pending()) {
      const target = seeking.night;
      seeking = null;
      if (game().wave < target) {
        pendingTrial = pendingFloor = null;
        pendingDecision = 0;
        notify("The knight fell before Night " + target + ". Change a choice to try again.");
      }
      reset();
    }
    draw = true;
  }
  function simulate(delta) {
    const s = game();
    if (s.phase === "road") {
      wait += delta;
      if (wait > 1.9) go();
      return;
    }
    acc += delta * rate();
    let ticks = 0;
    while (acc >= E.dt && !movie.ended() && s.phase !== "road" && ticks < 24) {
      acc -= E.dt;
      movie.step();
      ticks++;
    }
    if (ticks) {
      arena.tick(ticks * E.dt);
      draw = true;
    }
    if (s.phase === "road" || movie.ended()) {
      if (movie.ended()) paused = true;
      acc = 0;
      sync();
      link();
      ready();
    } else if (!prefs.muted) sound.tick(s, acc);
  }
  function render() {
    const s = game();
    const explain = paused && ui.scout && s.hunt?.forecast && s.phase === "wave";
    ui.orders = explain
      ? s.enemies.filter((e) => {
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
        })
      : [];
    ui.casting = explain
      ? s.enemies.find((e) => e.type === "cultist" && e.aimAngle != null && !e.hiddenNow && !e.dead)
      : null;
    arena.render(s, ui);
  }
  function fail(err) {
    console.error(err);
    $("fatal").hidden = false;
  }
  function frame() {
    try {
      if (document.hidden || cover()) {
        last = 0;
        requestAnimationFrame(frame);
        return;
      }
      const now = performance.now(),
        dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (seeking) seek();
      else if (pendingFloor != null) {
        showFloors(pendingFloor);
        pendingFloor = null;
      } else if (pendingTrial) {
        showTrials(pendingTrial);
        pendingTrial = null;
      } else if (pendingDecision) {
        decisions.find(pendingDecision);
        pendingDecision = 0;
      } else if (!paused && !scrubbing && !movie.ended()) simulate(dt);
      if (draw) {
        if (!seeking) render();
        if (now >= update) {
          status();
          update = now + 87;
        }
        draw = false;
      }
      requestAnimationFrame(frame);
    } catch (err) {
      fail(err);
    }
  }
  try {
    const at = params.get("tick");
    const fixed = /^\d{1,4}$/.test(at) && +at < 9600;
    startMovie(start, nightOf(params.get("night")), fixed ? +at : 0, fixed || prefs.reduced || !!pendingDecision);
    requestAnimationFrame(frame);
  } catch (err) {
    fail(err);
  }
})();
