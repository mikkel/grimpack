/* Try the towers already travelling with the knight. The real draft,
   walls and new placements wait until a road has been chosen. */
window.RoadTable = function (dialog, controls, refresh) {
  "use strict";
  const { settings, icon, cue, remember } = controls;
  const $ = (id) => document.getElementById(id);
  const canvas = dialog.querySelector("canvas"),
    units = $("post-units"),
    start = $("try-posts");
  const G = GRIM,
    C = GrimCards,
    M = Procession;
  const gap = (p, t) => Math.hypot(p.x - t.x, p.y - t.y);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const status = $("post-response");
  let s, offer, paint, board, view, selected, aim, tips;
  const full = Math.PI * 2;
  const focus = (t) => {
    canvas.focus({ preventScroll: true });
    aim = { x: t.x, y: t.y };
  };
  function draw(g, actors) {
    const t = selected,
      st = C.towerLive(view, t);
    const compact = canvas.clientWidth < 500;
    const size = compact ? 72 : 59;
    g.save();
    // The filled area respects walls, including an intact rubble pile.
    // Show the full circle outside it as a faint range reference.
    g.strokeStyle = "#ffe3ba8f";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(t.x, t.y, st.range, 0, full);
    g.stroke();
    const high = st.high || t.type === "bell" || t.type === "font";
    const canSee = (p) => M.covers(view.map, t, st, p.x, p.y);
    if (!high) {
      g.beginPath();
      for (let j = 0; j < 154; j++) {
        const a = (full * j) / 154,
          dx = Math.cos(a),
          dy = Math.sin(a);
        const pt = (r) => ({ x: t.x + r * dx, y: t.y + r * dy });
        let r = st.range;
        if (!canSee(pt(r))) {
          let near = 0;
          for (let i = 0; i < 8; i++) {
            const middle = (near + r) * 0.5;
            if (canSee(pt(middle))) near = middle;
            else r = middle;
          }
        }
        const p = pt(r);
        g.lineTo(p.x, p.y);
      }
      g.closePath();
    }
    g.fillStyle = "#ffd68c22";
    g.strokeStyle = "#ffda85";
    g.lineWidth = 2;
    g.fill();
    g.stroke();
    const path = (points) => {
      g.beginPath();
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1],
          b = points[j],
          n = Math.ceil(gap(a, b) / 10);
        const at = (k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
        for (let k = 0; k < n; k++)
          if (canSee(at(k + 0.5))) {
            const p = at(k),
              q = at(k + 1);
            g.moveTo(p.x, p.y);
            g.lineTo(q.x, q.y);
          }
      }
      g.strokeStyle = "#fffae1";
      g.lineWidth = 5;
      g.stroke();
    };
    const paths = view.map.approaches();
    if (t.type !== "font") {
      for (const door of view.forecast.busy) {
        if (door.total > (door.types.thief || 0) + (door.types.wraith || 0)) path(paths[door.side]);
        else if (door.types.wraith) path([door, view.map.circle]);
      }
      if (view.forecast.watch) path(view.forecast.watch.path);
    }
    for (const [i, tower] of view.towers.entries()) {
      const active = tower === t,
        x = tower.x,
        y = tower.y;
      const actor = actors?.[tower.type];
      g.beginPath();
      g.arc(x, y, size * 0.44, 0, full);
      g.fillStyle = "#160e09ea";
      g.fill();
      g.strokeStyle = active ? "#fffabe" : "#dab48a";
      g.lineWidth = active ? 5 : 1.7;
      g.stroke();
      if (actor?.width) g.drawImage(actor, x - size * 0.47, y - size * 0.57, size * 0.94, size * 0.94);
      const y0 = clamp(y + (actor?.width ? size * 0.4 : 0), 17, 621);
      g.font = "700 " + (compact ? 31 : 24) + "px Source,system-ui";
      g.fillStyle = active ? "#260909" : "#100907";
      g.beginPath();
      g.arc(x, y0, compact ? 18 : 14, 0, full);
      g.fill();
      g.strokeStyle = active ? "#ffdd67" : "#bd9572";
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = active ? "#fff2b6" : "#ffe7ca";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(i + 1, x, y0 - 0.5);
    }
    if (aim && gap(aim, t) > 3) {
      g.strokeStyle = view.towerError(t, aim.x, aim.y) ? "#ff8169" : "#fff9a9";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(aim.x, aim.y, 22, 0, full);
      g.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * full) / 4,
          dx = Math.cos(a),
          dy = Math.sin(a);
        g.beginPath();
        g.moveTo(aim.x + dx * 15, aim.y + dy * 15);
        g.lineTo(aim.x + dx * 32, aim.y + dy * 32);
        g.stroke();
      }
    }
    g.restore();
  }
  function repaint() {
    paint.survey(canvas, s, offer, board ? draw : null);
  }
  function update(message = "") {
    const t = selected;
    const st = C.towerLive(view, t);
    const priority = view.forecast.watch ? "Guard fire" : "Hunt boss";
    const stats = M.survey(view, t, st);
    tips = settings.hints ? RoadCouncil.advise(view, t) : [];
    for (const [i, b] of Array.from(units.children).entries())
      b.setAttribute("aria-pressed", String(view.towers[i] === t));
    $("post-name").textContent = G.CARD[t.type].name + " · " + t.level;
    const condition = [
      st.high ? "High perch" : "",
      st.echo ? "Echo stone" : "",
      C.inside(view, t) ? "Consecrated" : "",
    ].filter(Boolean);
    $("post-site").textContent =
      (condition.join(" · ") || "Open ground") + " · " + Math.round(st.range) + " reach";
    if (t.type === "font") {
      $("post-sight").textContent = C.towerLabel(t, st) + " · " + stats.haste + " boosted";
    } else {
      const q = RoadCouncil.forecast(view, t, t);
      const n = stats.lanes.length;
      $("post-sight").textContent =
        "Est. " +
        Math.round(52 * q.production) +
        " damage/s · " +
        n +
        (n === 1 ? " lane" : " lanes") +
        "\nCovers " +
        Math.round(100 * q.coverage) +
        "% of the " +
        (view.forecast.watch ? "gold path" : "boss lane");
    }
    $("post-crowd").innerHTML =
      t.type === "font" ? icon("heart") + " Boost towers" : icon("skull") + " Hunt crowd";
    $("post-fire").innerHTML = icon("flame") + " " + priority;
    $("post-ideas").hidden = !tips.length;
    $("post-fire").hidden = !tips[1];
    const arriving = board.normal.every(([x, y], i) => view.towers[i].x === x && view.towers[i].y === y);
    $("post-use").textContent = arriving
      ? s.road.layouts?.[offer.site.id]
        ? "Clear plan"
        : "Keep positions"
      : "Use this plan";
    status.textContent = message;
    status.classList.remove("bad");
    repaint();
  }
  function choose(t) {
    aim = null;
    selected = t;
    update();
  }
  function place(point) {
    const t = selected;
    const p = GrimCrossing.snap(view, t, point, tips);
    const reason = view.towerError(t, p.x, p.y);
    if (reason) {
      aim = point;
      status.textContent = reason;
      status.classList.add("bad");
      repaint();
      return;
    }
    if (p.x === t.x && p.y === t.y) {
      aim = null;
      update("Already in position.");
      return;
    }
    t.x = p.x;
    t.y = p.y;
    cue({ name: "scout", x: t.x });
    aim = null;
    update("Moved " + G.CARD[t.type].name + ".");
  }
  function edit(active) {
    dialog.classList.toggle("laying", active);
    $("road-recon").hidden = active;
    $("finish-inspect").hidden = active;
    $("post-table").hidden = !active;
    start.setAttribute("aria-pressed", String(active));
    start.querySelector("span").textContent = active
      ? "Cancel"
      : s?.road.layouts?.[offer?.site.id]
        ? "Edit plan"
        : "Plan towers";
    canvas.tabIndex = active ? 0 : -1;
    canvas.setAttribute(
      "aria-label",
      active
        ? "Place selected tower. Arrows to move cursor. Enter to place."
        : "Approaches, perches and four fires",
    );
    dialog.scrollTop = 0;
  }
  function open(run, plan, scenery) {
    s = run;
    offer = plan;
    paint = scenery;
    start.hidden = s.phase !== "road" || !s.towers.length;
    board = null;
    edit(false);
    repaint();
  }
  start.onclick = () => {
    if (board) {
      board = view = null;
      edit(false);
      repaint();
      return;
    }
    board = GrimEngine.planTowers(s, offer);
    if (!board) return;
    view = board.view;
    edit(true);
    units.replaceChildren();
    for (const [i, t] of view.towers.entries()) {
      const b = document.createElement("button");
      b.title = i + 1 + " · " + G.CARD[t.type].name + " · Level " + t.level;
      b.setAttribute("aria-label", b.title);
      b.innerHTML = '<img alt="" src="' + G.CARD[t.type].art + '"><span>' + (i + 1) + "</span>";
      b.onclick = () => choose(t);
      units.appendChild(b);
    }
    choose(view.towers[0]);
    focus(selected);
  };
  canvas.onclick = (e) => {
    if (!board) return;
    const bounds = canvas.getBoundingClientRect();
    const p = {
      x: Math.round(((e.clientX - bounds.left) * 960) / bounds.width),
      y: Math.round(((e.clientY - bounds.top) * 640) / bounds.height),
    };
    const t = view.towers.find((t) => gap(p, t) < Math.min(36, (27 * 650) / bounds.width));
    if (t) choose(t);
    else place(p);
  };
  dialog.addEventListener("keydown", (e) => {
    if (!board || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = view.towers[Number(e.key) - 1];
    if (t) {
      e.preventDefault();
      choose(t);
      focus(t);
      return;
    }
    if (e.target !== canvas) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (aim && !e.repeat) place(aim);
      return;
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    aim ||= { x: selected.x, y: selected.y };
    const step = e.shiftKey ? 4 : 32;
    aim.x = clamp(Math.round(aim.x + d[0] * step), 20, 940);
    aim.y = clamp(Math.round(aim.y + d[1] * step), 20, 620);
    const reason = view.towerError(selected, aim.x, aim.y);
    status.textContent = reason || "Enter to move here.";
    status.classList.toggle("bad", !!reason);
    repaint();
  });
  $("post-crowd").onclick = () => {
    if (tips?.[0]) place(tips[0]);
  };
  $("post-fire").onclick = () => {
    if (tips?.[1]) place(tips[1]);
  };
  $("post-clear").onclick = () => {
    board.reset();
    aim = null;
    update("Restored the arriving formation.");
  };
  $("post-use").onclick = () => {
    if (!board?.apply()) return;
    remember();
    cue({ name: "scout", x: offer.site.x });
    refresh();
    dialog.close();
  };
  return {
    open,
    close() {
      board = view = aim = selected = tips = null;
      edit(false);
      s = offer = paint = null;
    },
  };
};
