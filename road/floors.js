/* The eight proposals for the current site. Keep the experiment and its
   optional worker entirely separate from the game and the live readings. */
window.RoadFloors = function (paint, changed) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const text = (id, v) => {
    $(id).textContent = v;
  };
  const dialog = $("floors"),
    sheets = $("sheets"),
    busy = $("plan-busy");
  const large = $("plan-large"),
    gallery = $("eight"),
    stages = $("plan-stages");
  const play = $("play-plan-trial"),
    results = $("plan-results");
  let group,
    tile,
    stop,
    generation = 0,
    seen,
    last;
  function cancel() {
    generation++;
    stop?.();
    stop = null;
  }
  function close() {
    cancel();
    paint.release();
    changed();
  }
  dialog.addEventListener("close", close);

  function overlay(start) {
    return (g, actors) => {
      const size = large.getBoundingClientRect().width < 400 ? 79 : 63;
      g.save();
      for (const { c, r } of start.walls) {
        g.fillStyle = "#271511";
        g.fillRect(c * 40, r * 40, 40, 40);
        g.strokeStyle = "#ecd196";
        g.lineWidth = 3;
        g.strokeRect(c * 40 + 2, r * 40 + 2, 36, 36);
        g.beginPath();
        g.moveTo(c * 40 + 5, r * 40 + 8);
        g.lineTo(c * 40 + 35, r * 40 + 32);
        g.moveTo(c * 40 + 5, r * 40 + 32);
        g.lineTo(c * 40 + 35, r * 40 + 8);
        g.stroke();
      }
      g.font = "700 " + Math.round(0.43 * size) + "px Source,system-ui";
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (const { type, x, y, level } of start.towers) {
        const actor = actors?.[type];
        const y0 = Math.max(size * 0.41, Math.min(y, 640 - size * 0.41));
        g.beginPath();
        g.arc(x, y0, size * 0.47, 0, Math.PI * 2);
        g.fillStyle = "#100c0aee";
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = "#bbe6e7";
        g.stroke();
        if (actor?.width) g.drawImage(actor, x - size * 0.46, y0 - size * 0.54, size * 0.92, size * 0.92);
        const v = actor?.width ? Math.min(y0 + size * 0.4, 620) : y0;
        g.lineWidth = 8;
        g.strokeStyle = "#080408";
        g.strokeText(level, x, v);
        g.fillStyle = "#fff1ce";
        g.fillText(level, x, v);
      }
      g.restore();
    };
  }

  function draw() {
    const at = tile.record,
      opening = at?.open[at.show];
    paint.survey(large, group, tile.plan, opening ? overlay(opening) : null, opening?.paths);
    const names = opening?.cards.map((id) => GRIM.CARD[id].name);
    text("plan-loadout", names?.length ? "Drafted · " + names.join(" · ") : "");
    for (const [k, el] of Array.from(results.children).entries())
      el.setAttribute("aria-pressed", String(k === at?.show));
  }

  function feedback(r) {
    const box = tile.record,
      button = results.children[r];
    const row = box.done[r];
    button.disabled = !box.open[r];
    if (!row) return;
    button.classList.toggle("fatal", !row.cleared);
    const outcome = row.cleared ? (row.loss ? "Fire lost" : "Fire safe") : row.loss ? "Fell · fire lost" : "Fell";
    button.children[1].textContent = row.hurt + " dmg";
    button.children[2].textContent = outcome;
    const ready = box.done.filter(Boolean);
    if (ready.length < 4) return;
    const safe = ready.filter((t) => t.cleared && !t.loss);
    const deaths = ready.filter((t) => !t.cleared).length;
    const losses = ready.filter((t) => t.loss).length;
    const largest = Math.max(...ready.map((t) => t.hurt)),
      least = Math.min(...ready.map((t) => t.hurt));
    let note;
    if (safe.length === 4)
      note =
        largest === least
          ? "All four held. Same damage each time."
          : "All four held. Moving towers changed damage by " + (largest - least) + ".";
    else if (deaths === 4) note = "The Double fell with all four defenses.";
    else if (!safe.length) note = "No defense kept both knight and fire safe.";
    else if (deaths)
      note = "The knight lived with " + (4 - deaths) + " defenses. " + safe.length + " kept every fire.";
    else note = "All four lived. " + losses + (losses === 1 ? " defense cost a fire." : " defenses cost a fire.");
    text("plan-outcome", note + " Tap a row to see its posts.");
  }

  function rows() {
    const at = tile.record;
    results.replaceChildren();
    play.hidden = !!at;
    results.hidden = !at;
    text("plan-outcome", "Same dawn, four tower priorities. The Double drafts and fights for one night.");
    if (!at) return;
    text("plan-outcome", "Testing the same night four ways…");
    for (const [i, order] of RoadWitness.orders.entries()) {
      const b = document.createElement("button");
      b.innerHTML = "<span>" + order.name + "</span><small></small><b>Preparing…</b>";
      b.title = order.hint;
      b.onclick = () => {
        at.show = i;
        draw();
      };
      results.append(b);
      feedback(i);
    }
  }
  function run() {
    if (!tile || tile.index < 0 || play.hidden) return;
    cancel();
    const token = generation;
    const at = (tile.record ||= { open: [], done: [], show: 0 });
    rows();
    draw();
    const indices = [0, 1, 2, 3].filter((i) => !at.done[i]);
    if (!indices.length) return;
    function receive({ index: i, result, progress }) {
      if (generation !== token || !dialog.open) return;
      const row = results.children[i];
      if (progress?.opening) at.open[i] = progress.opening;
      if (result) {
        at.done[i] = result.first;
        at.open[i] = result.first.opening;
      } else if (progress) {
        row.lastElementChild.textContent = Math.floor(progress.tick / 60) + "s";
      }
      feedback(i);
      if (i === at.show && (progress?.opening || result)) draw();
    }
    function failed(err) {
      if (generation !== token) return;
      text("plan-outcome", "This trial stopped. Pick the floor again to retry.");
      tile.record = null;
      console.error(err);
    }
    requestAnimationFrame(() => {
      if (generation !== token || !dialog.open) return;
      try {
        const dawn = group.prepare(tile.id);
        stop = RoadComparison({ dawn, options: {}, key: "posts", single: true, indices }, receive, failed);
      } catch (err) {
        failed(err);
      }
    });
  }
  play.onclick = run;

  function reason(t) {
    if (t.index < 0)
      return "The survey ranked this floor " + (t.rank + 1) + " of eight. Only the top three get a full test.";
    if (t.built) {
      if (group.built !== group.selected)
        return (
          "Plan " + (group.selected + 1) + " led by a little. This floor made a better pair with the other road."
        );
      if (group.built !== group.front)
        return (
          "The tower forecast put this floor ahead of Plan " +
          (group.front + 1) +
          ". It weighs how much a better post can change the fight."
        );
      if (group.built !== group.first) return "This floor moved into first place after the pack chose its attack.";
      if (t.plan.site.company)
        return "This plan led the survey and kept its lead after the pack announced its attack.";
      return "This plan led the survey and held first place through the final comparison.";
    }
    if (t.score === -Infinity)
      return "This plan lost too much ground in the survey. Even the best tower forecast could not put it first.";
    if (group.selected === t.id)
      return "This plan led after the tower forecast. A close rival made a better pair with the other road.";
    if (group.first === t.id && group.front !== t.id)
      return "This plan led the survey. The attack changed the order of the three finalists.";
    return (
      "The survey ranked this plan " +
      (t.rank + 1) +
      " of eight. Compare its defenses with those on Plan " +
      (group.built + 1) +
      "."
    );
  }
  function describe(t) {
    const f = t.plan.forecast,
      w = f.watch;
    const thief = w ? "Thief · " + f.doors[w.edge].abbr + " → " + ["NW", "NE", "SW", "SE"][w.id] : "No thief";
    return [thief, t.plan.map.seats.length + " perches", f.tickets.length + " foes"].join("   /   ");
  }
  function select(t) {
    cancel();
    tile = t;
    for (const b of [...gallery.children, ...stages.children]) {
      b.setAttribute("aria-pressed", String(+b.dataset.id === t.id));
    }
    text("draw-number", "Plan " + (t.id + 1) + " of 8");
    text("plan-atom", "V17 · Row " + (t.atom + 1) + " of " + group.rows);
    text("plan-rank", t.built ? "The chosen floor" : t.index >= 0 ? "An unbuilt finalist" : "Set aside");
    text("plan-why", reason(t));
    text("plan-lanes", describe(t));
    large.setAttribute("aria-label", group.name + " plan " + (t.id + 1) + ". " + describe(t));
    $("plan-battle").hidden = t.index < 0;
    rows();
    draw();
    if (t.record && t.record.done.filter(Boolean).length < 4) {
      play.hidden = false;
      run();
    }
    changed();
  }
  function button(t, content, label) {
    const b = document.createElement("button");
    b.dataset.id = t.id;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.innerHTML = content;
    b.onclick = () => {
      if (tile !== t) select(t);
    };
    return b;
  }
  function display(requested) {
    sheets.hidden = false;
    busy.hidden = true;
    const path = [["Survey", group.first]];
    if (group.plates[0].plan.site.company) path.push(["Attack", group.front]);
    if (group.plates[0].estimate) path.push(["Towers", group.selected]);
    path.push(["Built", group.built]);
    stages.replaceChildren();
    for (const [name, id] of path) {
      const t = group.plates.find((v) => v.id === id);
      stages.append(
        button(t, "<small>" + name + "</small><b>#" + (id + 1) + "</b>", name + " · Plan " + (id + 1)),
      );
    }
    gallery.replaceChildren();
    for (const t of group.plates) {
      const name = t.built ? "Built" : t.index >= 0 ? "Finalist" : "";
      const label = "Plan " + (t.id + 1) + " · " + (name || "Set aside") + ". " + describe(t);
      const b = button(
        t,
        '<canvas width="288" height="192" aria-hidden="true"></canvas><span>' +
          (t.id + 1) +
          "</span>" +
          (name ? "<b>" + name + "</b>" : ""),
        label,
      );
      b.className = t.built ? "built" : t.index >= 0 ? "shortlist" : "rough";
      gallery.append(b);
      paint.survey(b.firstElementChild, group, t.plan);
    }
    select(group.plates.find((t) => t.id === requested) || group.plates.find((t) => t.built));
  }
  function inspect(movie, id) {
    cancel();
    const token = generation;
    const { plan, night } = movie.view;
    const dawn = movie.dawn;
    busy.hidden = false;
    busy.textContent = "Unrolling the floor plans…";
    sheets.hidden = true;
    tile = null;
    text("plan-heading", "Unbuilt floors · Night " + night);
    text("floor-heading", plan.site.name);
    $("plan-help").open = false;
    requestAnimationFrame(() => {
      if (!dialog.open || generation !== token) return;
      try {
        if (seen !== dawn || last !== plan.site.id + ":" + !!plan.called) {
          group = RoadPlans.inspect(dawn, plan);
          group.name = plan.site.name;
          seen = dawn;
          last = plan.site.id + ":" + !!plan.called;
        }
        display(id);
      } catch (err) {
        console.error(err);
        sheets.hidden = true;
        busy.hidden = false;
        busy.textContent = "The plans could not be recovered. Close to resume this fight.";
      }
    });
  }
  return { inspect, selected: () => (dialog.open && tile ? tile.id + 1 : null) };
};
