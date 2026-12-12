/* The overworld is another view of the live campaign. Moving the camera,
   comparing floors and looking into the future never roll an encounter. */
window.BellAtlas = function (controls) {
  "use strict";
  const { settings, icon, book, options, cue, travel } = controls;
  const $ = (id) => document.getElementById(id);
  const box = $("pilgrimage"),
    hills = $("hills"),
    land = $("parchment"),
    stones = $("stones");
  const picture = $("valley"),
    panel = $("scouting"),
    close = $("close-scout"),
    details = $("road-inspect");
  const survey = $("floor-preview").querySelector("canvas");
  const fork = $("fork"),
    ring = $("summon"),
    go = $("road-travel"),
    G = GRIM,
    J = BellRoad;
  const corners = ["NW", "NE", "SW", "SE"];
  const giftIcons = {
    rampart: "tower",
    relic: "moon",
    steel: "cards",
    coin: "flame",
    guard: "heart",
    forge: "cards",
    hush: "wall",
    power: "tower",
    storm: "dash",
  };

  let s, paint, plans, act, selected, early, review, here, scout, first, closing;
  function company(band) {
    return band.map((b) => b.count + " " + b.name.toLowerCase()).join(" · ");
  }
  const available = () => plans[selected];
  const inView = () => (early ? available().early : available());
  const coord = (point) => J.coords(point, act);
  // Break up the lines with short spurs. A fixed seed, not fresh jitter
  // on each selection, gives them a stable place in the painting.
  function line(a, b) {
    const from = coord(a),
      to = coord(b);
    const r = G.rng(a.seed ^ b.seed ^ 0x1a432b2a);
    const dx = to.x - from.x,
      dy = to.y - from.y,
      n = Math.ceil(Math.hypot(dx, dy) / 38);
    const bend = (r() - 0.5) * 48;
    const points = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const k = t * (1 - t) * 4;
      points.push({
        x: Math.round(from.x + dx * t + ((r() - 0.5) * 32 + bend) * k),
        y: Math.round(from.y + dy * t + ((r() - 0.5) * 19 - bend * 0.57) * k),
      });
    }
    let d = "M" + from.x + " " + from.y;
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i],
        q = points[i + 1];
      d += "Q" + p.x + " " + p.y + " " + (p.x + q.x) / 2 + " " + (p.y + q.y) / 2;
    }
    return d + "L" + to.x + " " + to.y;
  }
  function center(target = available().site, smooth = true) {
    if (!box.open) return;
    const top = land.offsetHeight * (coord(target).y / 1536) - hills.clientHeight * 0.48;
    hills.scrollTo({ top, behavior: settings.reduced || !smooth ? "instant" : "smooth" });
  }
  function markScout(site) {
    if (!site) {
      scout = null;
      panel.hidden = true;
      for (const pin of stones.children) pin.classList.remove("examined");
      return;
    }
    if (scout === site) return markScout(null);
    cue({ name: "scout", x: site.x });
    scout = site;
    const track = s.road.track.find((p) => p.id === site.id);
    const sent = s.road.track.find((p) => p.passed === site.id);
    const called = s.road.track.find((p) => p.called === site.id);
    let context = "";
    if (track) {
      const n = s.stats.nights[site.night - 1];
      context = n
        ? (n.perfect ? "Flawless · " : "Cleared · ") + n.kills + " slain" + (n.stolen ? " · Fire lost" : "")
        : "You are here";
      if (track.called) context += " · Bell rung early";
      else if (track.gift) context += " · " + J.gifts[track.gift].name;
    } else if (sent) context = company([site.company]) + " joined " + J.bossName(site.night) + ".";
    else if (called) context = "Called to battle early. None reached the bell.";
    else if (site.night <= available().site.night) context = "This road is closed to you.";
    else if (site.company) context = "Ahead · " + company([site.company]) + " · " + J.gifts[site.gift].short;
    else context = G.waveSpec(site.night).tip;
    $("landmark").innerHTML =
      '<span class="eyebrow">Night ' + site.night + "</span><b>" + site.name + "</b><p>" + context + "</p>";
    for (const pin of stones.children) pin.classList.toggle("examined", pin.dataset.point === site.id);
    panel.hidden = false;
    panel.classList.toggle(
      "at-top",
      (coord(site).y / 1536) * land.offsetHeight - hills.scrollTop > hills.clientHeight * 0.5,
    );
  }
  close.onclick = () => markScout(null);
  function markers() {
    const ink = available().site;
    const covered = s.road.track;
    const reached = new Set(covered.map((o) => o.id));
    const seen = new Set(covered.map((o) => o.passed).filter(Boolean));
    const summoned = new Set(covered.map((o) => o.called).filter(Boolean));

    const future = new Set([ink.id]);
    const labels = new Set(plans.map((o) => o.site.id));
    const roads = [],
      pins = [];
    for (const row of s.road.sites.slice(act === 1 ? 0 : 4, act === 1 ? 5 : 10)) {
      for (const site of row) {
        const { id, night } = site;
        const pt = coord(site),
          pos = plans.findIndex((p) => p.site.id === id);
        const current = site.id === here.id,
          hot = site.id === ink.id;
        const past = reached.has(id),
          missed = seen.has(id);
        const boss = night === 5 || night === 10;
        const label = labels.has(id);
        const firstChoice = plans.length === 2;
        const skipped = firstChoice && label && !hot;
        const watch = site.gift && J.gifts[site.gift].short;
        let appearance = "ashen",
          glyph = "◆";
        if (hot) appearance = "chosen";
        else if (label) appearance = "offer";
        else if (current) appearance = "current";
        else if (past) appearance = "visited";
        else if (missed) appearance = "missed";
        else if (summoned.has(id)) appearance = "dispersed";
        else if (future.has(id)) appearance = "ahead";
        else if (site.night > ink.night) appearance = "distant";
        if (label) glyph = icon(boss ? "bell" : plans[pos].gift ? giftIcons[plans[pos].gift] : "flame");
        else if (current || past) glyph = icon("flame");
        else if (boss) glyph = icon("bell");
        else if (missed) glyph = icon("skull");
        else if (summoned.has(id)) glyph = "✕";
        else if (watch && site.night > ink.night) glyph = icon(giftIcons[site.gift]);
        const tag = label
          ? site.name
          : current
            ? "You are here"
            : boss && !past
              ? night === 5
                ? "The Abbot"
                : "Vesper"
              : "";
        const pin = document.createElement("button");
        pin.type = "button";
        pin.className = "milestone " + appearance + (boss ? " great" : "");
        pin.style.left = pt.x / 10.24 + "%";
        pin.style.top = pt.y / 15.36 + "%";
        pin.dataset.point = id;
        if (pt.x < 190) pin.classList.add("near-west");
        if (pt.x > 834) pin.classList.add("near-east");
        if (label) pin.setAttribute("aria-pressed", String(hot));
        pin.setAttribute(
          "aria-label",
          (label ? "Choose " : "Scout ") +
            site.name +
            " · Night " +
            night +
            (label && plans[pos].gift ? " · " + J.gifts[plans[pos].gift].short : ""),
        );
        pin.title = site.name + (site.gift && night > ink.night ? " · " + watch : "");
        const fire = (hot && early && firstChoice) || (skipped && early);
        pin.innerHTML =
          '<span class="focus-beacon"></span><span class="glyph">' +
          (fire ? icon("bell") : glyph) +
          "</span>" +
          (tag ? '<span class="site-label">' + tag + "</span>" : "");
        if (label) pin.querySelector(".glyph").dataset.number = pos+1;
        pin.onclick = () => (label ? choose(pos) : markScout(site));
        pins.push(pin);
        if (night >= (act === 1 ? 5 : 10)) continue;
        for (const j of site.exits) {
          const target = s.road.sites[night][j],
            dest = target.id;
          let kind = "other";
          if (future.has(id)) {
            future.add(dest);
            kind = id === ink.id ? "next" : "future";
          }
          if (reached.has(id) && reached.has(dest)) kind = "passed";
          if (current && labels.has(dest)) kind = dest === ink.id ? "toward" : "fork";
          const d = line(site, target);
          roads.push({
            kind,
            svg:
              '<g class="road-path ' +
              kind +
              '"><path d="' +
              d +
              '"/><path d="' +
              d +
              '"/><path d="' +
              d +
              '"/></g>',
          });
        }
      }
    }
    const order = ["other", "future", "next", "passed", "fork", "toward"];
    $("roads").innerHTML = roads
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      .map((o) => o.svg)
      .join("");
    const focus = document.activeElement?.dataset?.point;
    stones.replaceChildren(...pins);
    if (focus) pins.find((p) => p.dataset.point === focus)?.focus({ preventScroll: true });
  }
  function readout() {
    const plan = inView(),
      site = plan.site;
    const { watch, busy, breaches, first: front, doors } = plan.forecast;
    const threat = watch
      ? (watch.armored ? "Iron thief" : "Thief") +
        " · " +
        corners[watch.id] +
        " fire · " +
        Math.round(watch.arrive / 60) +
        "s"
      : G.ENEMIES[plan.chief].name + " · " + doors[front].name;
    const weather = J.fields[plan.map.field.kind],
      gift = J.gifts[plan.gift];
    const boss = J.bossName(site.night),
      pair = plans.length === 2;
    $("road-night").textContent = "Night " + site.night + " of 10";
    $("site-name").textContent = site.name;
    $("site-line").textContent = site.line;
    for (let i = 0; i < fork.children.length; i++)
      fork.children[i].setAttribute("aria-pressed", String(selected === i));
    box.dataset.region = site.region;
    box.classList.toggle("dual", pair);
    box.classList.toggle("calling", early);
    box.classList.toggle("great-night", !!plan.chief);
    paint.survey(survey, s, plan);
    $("ground-notes").innerHTML =
      "<b>" + weather.name + "</b><span>" + weather.desc + "</span><small>" + threat + "</small>";
    let words = "";
    const display = (key, title, fine, cls = "") =>
      '<div class="' +
      cls +
      '">' +
      icon(key) +
      "<span><b>" +
      title +
      "</b><small>" +
      fine +
      "</small></span></div>";
    if (first) {
      words =
        display("cards", "Break the seal", "Keep one tower. Set it beside a red lane or on a blue perch.") +
        display(
          "dash",
          "Move to survive",
          "You fire automatically. Dash through attacks. Ring the bell to drive the dead back.",
        );
    } else if (plan.chief) {
      words =
        display(
          "bell",
          plan.band.length ? "Answering the bell" : "No reinforcements",
          plan.band.length
            ? "Returning as elites · " + company(plan.band)
            : "You called them all early. The boss fights with its own guard.",
          "rivals",
        ) + display(giftIcons[plan.gift], gift.name, gift.desc, "blessing");
    } else if (early || plan.called) {
      words =
        display("bell", "Fight both here", company(plan.band) + ". Neither group joins " + boss + ".", "rivals") +
        display("moon", "Forgo the blessing", "You still get the free pack at dawn.");
    } else {
      const foe = plan.band[0];
      words =
        display(giftIcons[plan.gift], gift.name, gift.desc, "blessing") +
        display(
          "skull",
          "Fight " + company([foe]) + " here",
          company([plan.passed]) + " join " + boss + " as elites.",
          "rivals",
        );
    }
    $("road-price").innerHTML = words;
    ring.hidden = !pair;
    ring.setAttribute("aria-pressed", String(early));
    $("summon-words").innerHTML = early
      ? "<b>Bell rung early</b> <small>Undo and take the blessing</small>"
      : "<b>Ring early</b> <small>Fight both here. Give up the blessing.</small>";
    const waiting = s.road.shadows;
    const count = waiting.reduce((n, b) => n + b.count, 0);
    const spectators = $("pursuers");
    spectators.hidden = !!plan.chief || first || !count;
    spectators.innerHTML = "<b>" + count + " already with " + boss + "</b> · " + company(waiting);
    go.querySelector("span").textContent = review
      ? "Back to building"
      : first
        ? "Open your first pack"
        : plan.chief
          ? "Face " + boss
          : early
            ? "Call both here"
            : "Take this road";
    $("carry").textContent = review
      ? "Move towers for free before the fight."
      : first
        ? "Carry at least one fire through ten nights."
        : (s.towers.length ? "Towers travel with you. " : "") + "A free pack awaits.";
    $("floor-preview").title = "Inspect " + site.name;
    $("inspection").textContent = site.name;
    $("road-recon").innerHTML =
      "<p><strong>Red</strong> · First approach &nbsp; <strong>Gold</strong> · Thief &nbsp; <strong>Blue</strong> · Perch</p>" +
      "<p>" +
      threat +
      ". " +
      weather.desc +
      "</p><div>" +
      busy
        .map(
          (g) =>
            "<p><b>" +
            g.name +
            " · " +
            g.total +
            "</b> " +
            Object.entries(g.types)
              .map(([k, v]) => v + " × " + G.ENEMIES[k].name)
              .join(", ") +
            "</p>",
        )
        .join("") +
      "</div><p>" +
      breaches +
      " rise inside. " +
      G.waveSpec(site.night).tip +
      "</p>";
    markers();
  }
  function choose(pos) {
    if (closing || !plans[pos]) return;
    markScout(null);
    selected = pos;
    cue({ name: "scout", x: available().site.x });
    readout();
    center();
  }
  function toggle() {
    if (closing || !available().early || plans.length < 2) return;
    early = !early;
    markScout(null);
    cue({ name: early ? "summon" : "scout", x: available().site.x });
    readout();
  }
  function commit() {
    if (closing || !box.open || details.open) return;
    const destination = inView();
    closing = true;
    markScout(null);
    const finish = () => {
      if (!box.open) return;
      box.close();
      paint.release();
      box.classList.remove("walking");
      travel(destination, review);
    };
    if (review || settings.reduced || settings.fast) {
      finish();
      return;
    }
    cue({ name: "travel", x: destination.site.x });
    box.classList.add("walking");
    setTimeout(finish, 430);
  }
  function open(run, scenery, visiting = false) {
    if (box.open) return;
    s = run;
    paint = scenery;
    review = visiting;
    closing = false;
    here = s.road.current.site;
    first = here.night === 1 && s.phase === "build";
    plans = s.phase === "road" ? s.road.offers : [s.road.current];
    const night = plans[0].site.night;
    act = night <= 5 ? 1 : 2;
    selected = 0;
    early = false;
    markScout(null);
    const name = act === 1 ? "valley" : "ascent";
    box.dataset.act = act;
    box.dataset.night = night;
    box.classList.toggle("first-step", first);
    picture.src = "assets/road/" + name + ".webp";
    $("province").textContent = act === 1 ? "I · The Cinder Vale" : "II · The Ascent";
    const flames = s.lights
      .map((on) => '<span class="' + (on ? "lit" : "out") + '">' + icon("flame") + "</span>")
      .join("");
    $("road-vitals").innerHTML =
      '<span class="vital-health">' +
      icon("heart") +
      Math.ceil(s.player.hp) +
      '</span><span role="img" aria-label="' +
      s.lights.filter(Boolean).length +
      ' fires lit">' +
      flames +
      "</span><span>" +
      s.ashes +
      " ash</span>";
    const result = s.result;
    $("road-last").innerHTML = review
      ? "<b>" + here.name + "</b> · " + s.diff.name
      : result
        ? "<b>Night " +
          s.wave +
          (result.perfect ? " · Flawless" : " cleared") +
          "</b><span>" +
          result.kills +
          " slain · " +
          result.swept +
          " ash recovered" +
          (result.relit
            ? " · Fire rekindled"
            : result.stolen
              ? " · Fire stolen"
              : result.saved
                ? " · Fire saved"
                : "") +
          "</span>"
        : "<b>Four fires. Ten nights.</b><span>Defeat the Abbot, then Vesper.</span>";
    fork.hidden = plans.length === 1;
    fork.replaceChildren();
    for (const [i, plan] of plans.entries()) {
      paint.prepare(plan, i ? "auto" : "high");
      const el = document.createElement("button");
      el.innerHTML =
        "<kbd>" +
        (i + 1) +
        "</kbd><span><b>" +
        plan.site.name +
        "</b><small>" +
        (J.gifts[plan.gift]?.short || "") +
        "</small></span>";
      el.onclick = () => choose(i);
      fork.appendChild(el);
    }
    box.showModal();
    readout();
    $("road-side").scrollTop = 0;
    center(available().site, false);
    go.focus({ preventScroll: true });
    if (!visiting) cue({ name: act === 2 ? "ascent" : "valley", x: 480 });
  }
  function key(e) {
    if (!box.open) return false;
    if (details.open) return true;
    const k = e.key.toLowerCase();
    if (e.repeat && [" ", "enter", "b", "f", "g", "r", "p"].includes(k)) {
      e.preventDefault();
      return true;
    }
    if (k === "g") book();
    else if (k === "p") options();
    else if (k === "r" && review) commit();
    else if (k === "b") toggle();
    else if (k === "f" && !review) commit();
    else if (["arrowleft", "1", "arrowright", "2"].includes(k)) {
      e.preventDefault();
      choose(k === "1" || k === "arrowleft" ? 0 : 1);
    }
    return true;
  }
  box.oncancel = (e) => {
    e.preventDefault();
    if (scout) markScout(null);
    else if (review) commit();
    else if (!closing) options();
  };
  $("find-me").onclick = () => {
    markScout(null);
    center();
  };
  $("road-book").onclick = book;
  $("road-options").onclick = options;
  go.onclick = commit;
  ring.onclick = toggle;
  $("floor-preview").onclick = () => {
    if (closing) return;
    cue({ name: "scout", x: 480 });
    details.showModal();
    paint.survey(details.querySelector("canvas"), s, inView());
  };
  $("finish-inspect").onclick = $("fold-map").onclick = () => details.close();
  details.onclose = () => {
    if (box.open) paint.survey(survey, s, inView());
  };
  // A resize changes both the map scale and the camera. Keep the active
  // fork in sight after a rotation, without fighting ordinary scrolling.
  const recenter = () => {
    if (box.open && available()) center(available().site, false);
  };
  if (window.ResizeObserver) new ResizeObserver(recenter).observe(hills);
  else addEventListener("resize", recenter);
  return {
    open,
    key,
    close() {
      if (details.open) details.close();
      if (box.open) box.close();
      paint?.release();
      box.classList.remove("walking");
    },
  };
};
