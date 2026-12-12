/* A marginal drawing of the last night. Scrubbing touches only pen
   strokes. The engine runs again only if the player asks to practice. */
window.RoadPractice = function (options) {
  "use strict";
  const { paint, fmt, emit, enter } = options;
  const $ = (id) => document.getElementById(id);
  const modal = $("rehearsal"),
    canvas = $("echo-floor"),
    slider = $("echo-seek"),
    message = $("echo-state");
  const HZ = GrimEngine.HZ;
  const clock = (t) => fmt(t / HZ);
  const stamp = (t) => clock(t) + "." + Math.floor(((t % HZ) * 10) / HZ);
  const gold = "#ffcf70",
    ash = "#8de4ff";
  const note = "One night only. Your records stay as they are.";
  const choices = [slider, ...modal.querySelectorAll("button:not(#echo-close)")];
  let memory,
    scene,
    wounds,
    busy = null;

  function label(node, value) {
    $(node).textContent = value;
  }

  function summary(result, title, color) {
    const row = document.createElement("div");
    const name = document.createElement("b"),
      end = document.createElement("strong"),
      score = document.createElement("small");
    name.textContent = title;
    name.style.color = color;
    const outcome = result.won ? "Cleared" : result.cause === "Last light" ? "Last light" : "Fell";
    end.textContent = outcome + " · " + stamp(result.ticks);
    score.textContent =
      result.damage +
      " damage taken · " +
      result.kills +
      " slain" +
      (result.lost ? " · Fire stolen" : result.cords ? " · " + result.cut + "/" + result.cords + " cut" : "");
    row.append(name, end, score);
    $("echo-summary").append(row);
  }
  function draw(ctx, actors) {
    const t = +slider.value,
      all = memory.first.points;
    ctx.save();
    ctx.fillStyle = "#07070be0";
    ctx.globalAlpha = 0.61;
    ctx.fillRect(0, 0, 960, 640);
    ctx.globalAlpha = 1;
    function disc(p, r, ink, edge, width = 4) {
      ctx.fillStyle = ink;
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const w of scene.map.barriers) {
      ctx.fillStyle = "#524336";
      ctx.strokeStyle = "#a7916d";
      ctx.lineWidth = 3;
      ctx.fillRect(w.c * 40 + 2, w.r * 40 + 2, 36, 36);
      ctx.strokeRect(w.c * 40 + 2, w.r * 40 + 2, 36, 36);
    }
    for (const tower of scene.towers) {
      const img = actors?.[tower.type];
      disc(tower, 28, "#170f0b", "#c5a875", 2);
      if (img?.width) ctx.drawImage(img, tower.x - 28, tower.y - 34, 56, 56);
    }
    // Draw the whole journey faintly, then retrace the last three
    // seconds in light. A dashed second trail survives monochrome.
    function stroke(points, ink, other = false) {
      const index = points.findLastIndex((p) => p.t <= t),
        mark = points[index];
      if (!mark) return;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      function line(from, until, opacity, wide) {
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        for (let i = from; i <= until; i++) ctx.lineTo(points[i].x, points[i].y);
        ctx.setLineDash(other ? [12, 11] : []);
        ctx.lineWidth = wide + 5;
        ctx.strokeStyle = "#040305f0";
        ctx.stroke();
        ctx.lineWidth = wide;
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
      line(index, points.length - 1, 0.22, 5);
      line(0, index, 0.47, 6);
      let from = index;
      while (from > 0 && points[from - 1].t > t - 3 * HZ) from--;
      line(from, index, 1, 8);
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      for (let i = from; i < index; i++)
        if (points[i].dash && !points[i + 1].dash) disc(points[i], 7, ink, "#190f0c");
      return mark;
    }
    const original = stroke(all, gold);
    const other = memory.previous && stroke(memory.previous.points, ash, true);
    for (const p of all) {
      if (!p.hit) continue;
      ctx.globalAlpha = p.t <= t ? 1 : 0.39;
      const r = Math.abs(p.t - t) < HZ ? 16 : 10;
      ctx.beginPath();
      ctx.moveTo(p.x - r, p.y - r);
      ctx.lineTo(p.x + r, p.y + r);
      ctx.moveTo(p.x + r, p.y - r);
      ctx.lineTo(p.x - r, p.y + r);
      ctx.strokeStyle = "#1a0301";
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.strokeStyle = "#ff6d55";
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (other) disc(other, 21, "#243347", ash, 6);
    disc(original, 14, gold, "#150c09");
    disc(original, 6, "#fffadc", "#fae7ae", 2);
    ctx.restore();
  }
  function sync() {
    const t = +slider.value;
    const first = memory.first;
    const here = first.points.findLast((p) => p.t <= t);
    const last = first.points.findLast((p) => p.t <= t && p.event);
    label("echo-time", stamp(t));
    label("echo-health", here.hp + " HP");
    const event =
      last && t - last.t < HZ * 2
        ? last.event
        : t >= first.ticks
          ? first.won
            ? "Dawn"
            : first.cause
          : here.dash
            ? "Dash"
            : "Your footsteps";
    label("echo-event", event);
    slider.setAttribute("aria-valuetext", stamp(t) + " · " + event + " · " + here.hp + " HP");
    label("echo-branch", t > memory.rewind ? "Retry the last 4 seconds" : "Play from " + stamp(t));
    $("echo-prev").disabled = !wounds.some((p) => p.t < t);
    $("echo-next").disabled = !wounds.some((p) => p.t > t);
    // Leave the old gate arrows off this drawing. Here both trails
    // represent movement by the knight.
    paint.survey(canvas, scene, { map: scene.map, forecast: { busy: [] } }, draw);
  }
  function reset() {
    busy = null;
    for (const element of choices) element.disabled = false;
    message.textContent = note;
  }
  function open(recording) {
    memory = recording;
    scene = memory.scene();
    reset();
    const { first, previous } = memory;
    const end = Math.max(first.ticks, previous?.ticks || 0);
    label("echo-kicker", "Practice · Night " + memory.night + " · " + scene.map.name);
    slider.max = end;
    slider.value = end;
    $("echo-summary").replaceChildren();
    summary(first, "Your run", gold);
    if (previous)
      summary(
        previous,
        previous.pilot === "knight" ? "Double" : previous.pilot === "self" ? "Practice" : "Both",
        ash,
      );
    wounds = first.points.filter((p) => p.hit);
    const track = $("echo-notches");
    track.replaceChildren();
    for (const p of wounds) {
      const notch = document.createElement("i");
      notch.style.left = (p.t / end) * 100 + "%";
      track.append(notch);
    }
    $("echo-prev").parentElement.hidden = !wounds.length;
    modal.showModal();
    modal.scrollTop = 0;
    sync();
  }
  function close() {
    busy = null;
    paint.release();
    memory = scene = wounds = null;
    modal.close();
  }
  function play(knight, from = 0) {
    if (busy || !memory) return;
    for (const element of choices) element.disabled = true;
    const token = (busy = {});
    message.textContent = from ? "Following your footsteps…" : "Returning to the night…";
    function failed(error) {
      console.error("Practice", error);
      reset();
      sync();
      message.textContent = "Couldn’t return to that moment. Try from the start.";
    }
    let attempt;
    function advance() {
      if (token !== busy || !modal.open) return;
      try {
        if (!attempt) attempt = memory.tryAgain(knight ? RoadPlayer.create("double") : null, emit, from);
        const start = performance.now();
        while (!attempt.ready && performance.now() - start < 12) attempt.seek(16);
        if (!attempt.ready) {
          message.textContent = "Following your footsteps… " + Math.round((100 * attempt.game.tick) / from) + "%";
          requestAnimationFrame(advance);
          return;
        }
      } catch (error) {
        failed(error);
        return;
      }
      close();
      enter(attempt, from);
    }
    requestAnimationFrame(advance);
  }
  modal.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  $("echo-close").onclick = close;
  slider.oninput = sync;
  $("echo-prev").onclick = () => {
    slider.value = wounds.findLast((p) => p.t < +slider.value).t;
    sync();
  };
  $("echo-next").onclick = () => {
    slider.value = wounds.find((p) => p.t > +slider.value).t;
    sync();
  };
  $("echo-branch").onclick = () =>
    play(
      false,
      +slider.value > memory.rewind
        ? Math.min(memory.rewind, Math.max(0, memory.first.ticks - 4 * HZ))
        : +slider.value,
    );
  $("echo-restart").onclick = () => play(false);
  $("echo-watch").onclick = () => play(true);
  return { open };
};
