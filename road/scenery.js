/* Artwork for the journey. One atlas of wall crowns and one floor per
   district, loaded as the road becomes visible. The same geometry drives
   the preview, the actor layer and the builder. This file runs no AI. */
window.RoadScenery = function (settings, retry, invalidate) {
  "use strict";
  const W = 960,
    H = 640,
    tau = 2 * Math.PI;
  const photos = new Map(),
    crowns = [];
  const regions = ["gate", "fen", "kiln", "tomb", "wood", "abbey", "ice", "rust", "spire"];
  // Hand measured source rectangles in the transparent 1254px sheet.
  const pieces = [
    [43, 6, 339, 397],
    [456, 22, 337, 384],
    [866, 0, 362, 397],
    [45, 412, 348, 401],
    [435, 411, 391, 404],
    [857, 406, 367, 405],
    [36, 819, 358, 424],
    [439, 821, 388, 425],
    [858, 815, 372, 427],
  ];
  let peek;
  function request(name, priority = "auto") {
    if (photos.has(name)) return photos.get(name);
    const img = new Image();
    photos.set(name, img);
    img.decoding = "async";
    img.fetchPriority = priority;
    img.onerror = retry;
    img.onload = () => {
      if (name === "reliquaries") {
        for (const [x, y, w, h] of pieces) {
          const tile = document.createElement("canvas");
          tile.width = 120;
          tile.height = 144;
          const g = tile.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(img, x, y, w, h, 0, 0, 120, 144);
          crowns.push(tile);
        }
      }
      invalidate?.();
      if (peek?.canvas.isConnected) survey(peek.canvas, peek.s, peek.plan);
    };
    img.src = name === "rubble" ? "assets/spr/spr-rubble.webp" : "assets/road/" + name + ".webp";
    return img;
  }
  function prepare(plan, priority) {
    request(plan.site.region, priority);
    request("reliquaries");
    request("sigils");
    request("rubble");
  }
  function plate(g, map) {
    if (!map.site) return false;
    const image = request(map.site.region, "high");
    request("reliquaries");
    request("sigils");
    if (!image.complete || !image.naturalWidth) return false;
    g.drawImage(image, 0, 0, W, H);
    g.fillStyle = map.site.region === "ice" ? "#05080f44" : "#04030415";
    g.fillRect(0, 0, W, H);
    return true;
  }
  function color(g, x, y, r, light, dark) {
    const gradient = g.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, dark);
    g.fillStyle = gradient;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function ring(g, p, r, ink, width, amount = 1, fill = null) {
    g.beginPath();
    g.arc(p.x, p.y, r, -tau / 4, (amount - 0.25) * tau);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    g.lineWidth = width;
    g.strokeStyle = ink;
    g.stroke();
  }
  function crown(g, map, x, y, small = false) {
    if (!map.site || !crowns.length) return false;
    const c = x / 40,
      r = y / 40;
    const has = (dx, dy) => map.tile(c + dx, r + dy) === "#";
    const south = has(0, 1),
      through = (has(-1, 0) && has(1, 0)) || (has(0, -1) && south);
    const key = (c * 53 + r * 137 + map.arch * 31 + map.site.seed) % 41;
    const heart = map.site.region === "heart";
    let n = regions.indexOf(map.site.region);
    if (heart) n = key % 5 === 0 ? 2 : key % 3 === 1 ? 3 : 8;
    if (!small) {
      g.fillStyle = map.climate.accent + (south ? "38" : "28");
      g.fillRect(x + 1, y, 38, 37);
      if (through || key % 5 === 1) return false;
      if (n === 2 && key % 3 === 0) n = 7;
      if (n === 6 && key % 5 === 0) n = 5;
    }
    g.save();
    g.globalAlpha = key % 3 ? 0.99 : 0.82;
    const h = (south ? 44 : 50) + (n === 4 || n === 8 ? 5 : 0);
    const w = n === 4 ? 52 : 44;
    g.translate(x + 20, y + 41);
    if (key % 2) g.scale(-1, 1);
    g.drawImage(crowns[n], -w / 2, -h, w, h + 1);
    g.restore();
    return true;
  }

  // Each circle was painted on alpha, including the figure below the ice.
  // The bright combat rim always uses the simulated radius.
  function disk(g, i, r, opacity = 1) {
    const image = request("sigils");
    if (!image.complete || !image.naturalWidth) return false;
    const [x, y, w, h] = [
      [9, 4, 304, 308],
      [322, 5, 308, 308],
      [7, 317, 305, 311],
      [316, 316, 320, 314],
    ][i];
    g.save();
    g.globalAlpha *= opacity;
    g.drawImage(image, x, y, w, h, -r, -r, 2 * r, 2 * r);
    g.restore();
    return true;
  }
  function seal(g, p, lit, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2 + p.y);
    const ink = lit ? "#fff3b3" : "#d1ecf6";
    color(g, p.x, p.y, 52, lit ? "#ffbb4e88" : "#abdcfe74", "#afdaff00");
    ring(g, p, 27, "#070c1bdb", 5, 1, "#11141ed9");
    ring(g, p, 27, ink, 1.7);
    ring(g, p, 23, ink + "88", 1);
    g.save();
    g.translate(p.x, p.y);
    for (let i = 0; i < 8; i++) {
      g.rotate(tau / 8);
      g.beginPath();
      g.moveTo(-4, -27);
      g.lineTo(0, -32);
      g.lineTo(4, -27);
      g.fillStyle = ink;
      g.fill();
    }
    if (disk(g, 1, 27)) {
      color(g, 0, 0, 28, lit ? "#fff2bb8e" : "#e1ffff46", "#8be5fc00");
      g.restore();
      return;
    }
    g.beginPath();
    g.moveTo(0, -19);
    for (const [x, y] of [
      [5, -4],
      [17, 0],
      [5, 4],
      [0, 19],
      [-5, 4],
      [-17, 0],
      [-5, -4],
    ])
      g.lineTo(x, y);
    g.closePath();
    g.fillStyle = ink;
    g.globalAlpha = 0.74 + pulse * 0.26;
    g.fill();
    g.strokeStyle = "#f9faff";
    g.stroke();
    g.restore();
  }
  function vent(g, p, field, i, tick, prep, t) {
    const time = field.remaining(tick, i);
    const active = !prep && time <= 60,
      hit = !prep && time > field.period - 23;
    const power = active ? 1 - time / 60 : hit ? (time + 23 - field.period) / 23 : 0;
    const r = field.radius;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(-0.21);
    const o = { x: 0, y: 0 };
    color(g, 0, 0, r + 18, active || hit ? "#ff4d00dd" : "#fc290078", "#f1380400");
    ring(g, o, r, "#140406ad", 5, 1, hit ? "#ff831f55" : active ? "#f51b083c" : "#58050024");
    ring(g, o, r, active ? "#ff4d24" : "#ef683398", 1.8);
    if (!prep) ring(g, o, r, active ? "#fff2b3" : "#ff9c52", active ? 4.5 : 2.2, 1 - time / field.period);
    if (disk(g, 0, r - 2, hit || active ? 1 : 0.82)) {
      if (active || hit) {
        g.globalCompositeOperation = "lighter";
        color(g, 0, 0, r, hit ? "#ffdc7def" : "#ff4e18d8", "#ffa20000");
        g.globalCompositeOperation = "source-over";
      }
    } else {
      ring(g, o, 24, "#190f10", 7, 1, hit ? "#fffad8" : active ? "#ff8734" : "#ac300f");
      ring(g, o, 26, "#b88d6b", 1.8);
      for (let x = -18; x <= 18; x += 9) {
        const h = Math.sqrt(24 * 24 - x * x);
        g.fillStyle = "#1e1011";
        g.fillRect(x - 2.7, -h, 5.4, h * 2);
        g.fillStyle = "#cc895577";
        g.fillRect(x - 2.7, -h, 1.3, h * 2);
      }
    }
    for (let j = 0; j < 12; j++) {
      g.rotate(tau / 12);
      g.beginPath();
      g.moveTo(-3, -r - 1);
      g.lineTo(0, -r + (active ? 12 : 5));
      g.lineTo(3, -r - 1);
      g.fillStyle = active ? "#fff6ad" : "#f07447";
      g.fill();
    }
    if (active || hit) {
      color(g, 0, 0, r * 1.12, hit ? "#fff7a1e0" : "#ff7a114d", "#ff990000");
      if (!settings.reduced) {
        for (let j = 0; j < 22; j++) {
          const f = (t * 1.6 + j * 0.23) % 1;
          g.globalAlpha = (1 - f) * power;
          g.fillStyle = j % 2 ? "#ff7d21" : "#fff5b0";
          g.fillRect(Math.sin(j * 8.2 + t) * 26, -43 * f - 3, 2, 3 + 18 * f);
        }
      }
    }
    g.restore();
    if (active && time > 0) {
      g.save();
      g.strokeStyle = "#280400";
      g.fillStyle = "#fff3db";
      g.lineWidth = 4;
      g.font = "700 25px Source, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.strokeText("!", p.x, p.y);
      g.fillText("!", p.x, p.y);
      g.restore();
    }
  }
  function mire(g, p, r, t, ice) {
    const ink = ice ? "#9cdcff" : "#58f1d7";
    color(g, p.x, p.y, r + 12, ice ? "#094777dc" : "#045657e8", "#24555900");
    ring(g, p, r, "#05090999", 4, 1, "#08192861");
    ring(g, p, r, ink + "a8", 1.5);
    g.save();
    g.translate(p.x, p.y);
    const painted = disk(g, ice ? 3 : 2, r + 1, 0.84);
    g.lineWidth = 1.4;
    g.strokeStyle = ink;
    for (let i = 0; i < (painted ? 5 : 12); i++) {
      const a = i * 1.31;
      const f = (t * 0.26 + i * 0.41) % 1;
      g.globalAlpha = (1 - f) * (painted ? 0.5 : 0.75);
      g.beginPath();
      g.ellipse(32 * Math.sin(a), 38 * Math.cos(a), 3 + 21 * f, 1 + 8 * f, 0.04, a, a + 4.94);
      g.stroke();
    }
    if (painted) {
      g.globalAlpha = 1;
      g.globalCompositeOperation = "screen";
      color(g, 0, 0, r, ice ? "#489ee036" : "#2edcb629", "#12dde000");
      g.restore();
      return;
    }
    g.globalAlpha = 0.84;
    g.lineWidth = 2.8;
    for (const y of [-6, 2, 10]) {
      g.beginPath();
      g.moveTo(-18, y);
      g.bezierCurveTo(-8, y - 9, 2, y + 8, 18, y - 1);
      g.stroke();
    }
    g.restore();
  }
  function terrain(g, map, tick, prep, t, towers) {
    const field = map.field;
    for (const [i, p] of field.marks.entries()) {
      if (field.kind === "echo")
        seal(
          g,
          p,
          towers.some((o) => Math.hypot(p.x - o.x, p.y - o.y) <= field.radius),
          t,
        );
      if (field.kind === "vent") vent(g, p, field, i, tick, prep, t);
      if (field.kind === "mire") mire(g, p, field.radius, t, map.site.region === "ice");
    }
  }
  const sigil = new Map();
  function advice(g, tips, mouse, compact, clock) {
    if (!tips?.length) return;
    for (const h of tips) {
      const d = mouse.inside ? Math.hypot(mouse.x - h.x, mouse.y - h.y) : 9999;
      if (d < 26) continue;
      const r = compact ? 24 : 17,
        accent = h.icon === "flame" ? "#ffca70" : h.icon === "skull" ? "#eee6d3" : "#ff9a9c";
      if (!sigil.has(h.icon)) {
        const paths = document.querySelectorAll("#i-" + h.icon + " path");
        sigil.set(
          h.icon,
          Array.from(paths, (p) => [new Path2D(p.getAttribute("d")), p.hasAttribute("fill")]),
        );
      }
      g.save();
      const on = !settings.reduced ? 2 * Math.sin(clock * 2.2) : 0;
      color(g, h.x, h.y, 2 * r + on, accent + "77", accent + "00");
      ring(g, h, r + 4 + 0.7 * on, accent + "b8", 1.3);
      ring(g, h, r, "#160e0abc", 5);
      ring(g, h, r, accent, 1.6, 1, "#0c0805ef");
      g.translate(h.x, h.y);
      g.scale(r / 16, r / 16);
      g.translate(-12, -12);
      g.fillStyle = g.strokeStyle = accent;
      g.lineWidth = 2;
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const [path, fill] of sigil.get(h.icon))
        if (fill) g.fill(path);
        else g.stroke(path);
      g.restore();
    }
  }
  function binding(g, s, t, labels, compact) {
    if (!s.cords?.length) return;
    g.save();
    for (const [i, c] of s.cords.entries()) {
      const a = c.from,
        b = c.tower,
        dx = b.x - a.x,
        dy = b.y - a.y;
      const n = Math.hypot(dx, dy),
        alarm = !b.bound;
      const progress = alarm ? (s.tick - c.first) / (c.ties - c.first) : (c.end - s.tick) / (c.end - c.ties);
      const pulse = settings.reduced ? 0 : Math.sin(7 * t);
      if (!labels) {
        // A cut is tested against the exact straight segment. The braided
        // silk winds around it, never distorting the endpoints or hit area.
        g.save();
        g.translate(a.x, a.y);
        g.rotate(Math.atan2(dy, dx));
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(n, 0);
        g.strokeStyle = "#210306ef";
        g.lineWidth = alarm ? 7 : 9;
        g.stroke();
        g.lineWidth = alarm ? 3 : 5;
        g.strokeStyle = alarm ? "#ff4e3b" : "#ce0f2f";
        g.stroke();
        const shift = settings.reduced ? 0 : -t * 44;
        g.setLineDash([6, 10]);
        g.lineDashOffset = shift;
        g.lineWidth = 2.2;
        g.strokeStyle = alarm ? "#ffd5b9" : "#ff7060";
        g.stroke();
        g.setLineDash([]);
        for (let x = 17; x < n - 11; x += 29) {
          g.fillStyle = x / n < progress ? "#ffac73" : "#862134";
          g.beginPath();
          g.moveTo(x - 3, 0);
          g.lineTo(x - 5, 6);
          g.lineTo(x + 3, 0);
          g.lineTo(x + 5, -6);
          g.fill();
        }
        g.restore();
        color(g, b.x, b.y, 58, alarm ? "#ff6d3045" : "#df091799", "#91001500");
        ring(g, b, 31, "#210510", 6);
        ring(g, b, 31, "#c4202a", 3);
        ring(g, b, 31, alarm ? "#fff2c9" : "#ff8173", 3.4, progress);
        continue;
      }
      // Bell seal at a silenced tower. The cut instruction follows the
      // rope and disappears on contact, including before silence starts.
      if (b.bound) {
        g.save();
        g.translate(b.x, b.y - 19);
        ring(g, { x: 0, y: 0 }, 15, "#f65d48", 2, 1, "#280509ed");
        g.fillStyle = "#ffbc89";
        g.beginPath();
        g.moveTo(-9, 5);
        g.quadraticCurveTo(-5, 3, -5, -4);
        g.quadraticCurveTo(0, -11, 5, -4);
        g.quadraticCurveTo(5, 3, 9, 5);
        g.fill();
        ring(g, { x: 0, y: 7 }, 1.5, "#ffbc89", 1);
        g.beginPath();
        g.moveTo(9, -10);
        g.lineTo(-9, 10);
        g.lineWidth = 5;
        g.strokeStyle = "#290006";
        g.stroke();
        g.strokeStyle = "#fa4e4a";
        g.lineWidth = 2;
        g.stroke();
        g.restore();
      }
      if (i === 0 && (s.tick - c.first < 154 || s.wave === 2)) {
        const x = Math.max(62, Math.min(898, a.x + 0.54 * dx));
        const y = Math.max(28, Math.min(604, a.y + 0.54 * dy));
        const align = y < 70 ? 27 : -22;
        g.save();
        g.translate(x, y);
        if (Math.hypot(s.player.x - x, s.player.y - y - align) > 66) {
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "bold " + (compact ? 18 : 15) + "px Source, sans-serif";
          g.lineWidth = 4;
          g.strokeStyle = "#1a0404";
          g.fillStyle = "#ffdfbf";
          g.strokeText("Cross to cut", 0, align);
          g.fillText("Cross to cut", 0, align);
          g.strokeStyle = "#390103";
          g.lineWidth = 6;
          const h = 7 + 1.6 * pulse;
          g.beginPath();
          g.moveTo(-5, -h - 4);
          g.lineTo(0, -h);
          g.lineTo(5, -h - 4);
          g.moveTo(-5, h + 4);
          g.lineTo(0, h);
          g.lineTo(5, h + 4);
          g.stroke();
          g.strokeStyle = "#ffe5b1";
          g.lineWidth = 2.5;
          g.stroke();
        }
        g.restore();
      }
    }
    g.restore();
  }
  function animation(g, s, time) {
    const map = s.map;
    if (!map.site) return;
    const t = settings.reduced ? 0 : time;
    g.save();
    terrain(g, map, s.tick, s.phase !== "wave", t, s.towers);
    const region = map.site.region;
    if (!settings.reduced) {
      const snow = region === "ice",
        water = region === "fen" || region === "abbey",
        ash = region === "kiln" || region === "rust" || region === "heart";
      const n = snow ? 107 : water ? 88 : 42;
      g.fillStyle = snow ? "#d6eefc" : water ? "#a8d3da" : ash ? "#ff9b4a" : map.climate.accent;
      g.strokeStyle = "#9fd2e2";
      g.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const k = (i * 337.27) % 1;
        const y = (i * 67.14 + t * (water ? 350 + 154 * k : ash ? -34 - 25 * k : 18 + 28 * k)) % H;
        const x = (i * 221.24 + t * (water ? 112 : 8 + k * 17) + (!water ? Math.sin(i * 37 + t) * 15 : 0)) % W;
        g.globalAlpha = (settings.subdued ? 0.34 : 0.76) * (0.23 + k * 0.77);
        if (water) {
          g.globalAlpha *= 0.4;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 3, y + 11);
          g.stroke();
        } else {
          const size = snow ? 0.94 + k * 1.75 : 1.33;
          g.fillRect(x, (y + H) % H, size, ash ? 3 : size);
        }
      }
    }
    g.restore();
  }
  // A small, skimmable drawing of the offered floor. Use the real wall
  // tiles, fired gates, walking routes and curved thief path. No labels
  // inside the picture, so the same drawing works in the small preview.
  function survey(canvas, s, plan) {
    peek = { canvas, s, plan };
    const { map, forecast } = plan;
    const g = canvas.getContext("2d");
    g.save();
    g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    g.fillStyle = "#211c1b";
    g.fillRect(0, 0, W, H);
    plate(g, map);
    g.fillStyle = "#03060a33";
    g.fillRect(0, 0, W, H);
    for (let r = 0; r < 16; r++)
      for (let c = 0; c < 24; c++) {
        const tile = map.tile(c, r),
          x = c * 40,
          y = r * 40;
        if (tile === "f" || tile === "r") {
          if (tile === "f") color(g, x + 20, y + 20, 45, "#9fb8c082", "#74899000");
          else {
            const rubble = request("rubble");
            if (rubble.naturalWidth) {
              g.save();
              g.translate(x + 20, y + 20);
              g.rotate(0.23 * Math.sin(x + y));
              g.scale(c % 2 ? 1 : -1, 1);
              g.drawImage(rubble, -25, -25, 50, 50);
              g.restore();
            } else ring(g, { x: x + 20, y: y + 20 }, 14, "#847369", 2, 1, "#453e39");
          }
          continue;
        }
        if (tile !== "#") continue;
        g.fillStyle = "#080610";
        g.fillRect(x - 3, y + 4, 46, 42);
        g.fillStyle = "#544b46";
        g.fillRect(x, y, 40, 40);
        if (!crown(g, map, x, y, true)) {
          g.fillStyle = map.climate.accent;
          g.fillRect(x + 1, y, 38, 13);
        }
      }
    ring(g, map.circle, map.circle.r, "#f0ba6599", 5, 1, "#ddb66612");
    ring(g, map.circle, map.circle.r - 11, "#f0ba6573", 3);
    terrain(g, map, 0, true, 0, []);
    function lane(path, ink, w) {
      g.beginPath();
      for (const p of path) g.lineTo(p.x, p.y);
      g.strokeStyle = "#000a";
      g.lineWidth = w + 5;
      g.stroke();
      g.lineWidth = w;
      g.strokeStyle = ink;
      g.stroke();
      g.setLineDash([5, 14]);
      g.lineWidth = 3;
      g.strokeStyle = "#fff9dfdf";
      g.stroke();
      g.setLineDash([]);
    }
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const d of forecast.busy) {
      if (d.total > (d.types.thief || 0) + (d.types.wraith || 0))
        lane(map.approaches()[d.side], "#ea5748df", d.total > 25 ? 10 : 6);
      else if (d.types.wraith) lane([d, map.circle], "#9fd8ff", 6);
      ring(g, d, d.boss ? 37 : 25, "#ffab81", 5, 1, "#bd2b0d");
    }
    for (const p of map.seats) {
      color(g, p.x, p.y, 44, "#00dfff99", "#003aff00");
      g.save();
      g.translate(p.x, p.y);
      g.rotate(tau / 8);
      g.fillStyle = "#143651";
      g.fillRect(-14, -14, 28, 28);
      g.strokeStyle = "#8eebff";
      g.lineWidth = 5;
      g.strokeRect(-14, -14, 28, 28);
      g.restore();
    }
    const w = forecast.watch;
    if (w) lane(w.path, "#ffbd3d", 10);
    for (const [i, p] of map.fires.entries()) {
      if (!s.lights[i]) {
        ring(g, p, 13, "#9c9085", 3, 1, "#040310");
        continue;
      }
      color(g, p.x, p.y, 68, "#ff990ad6", "#e14b0700");
      ring(g, p, 14, "#ffb817", 5, 1, "#fff6b7");
      if (i === w?.id) ring(g, p, 36, "#ffde75", 6);
    }
    // Only the enlarged inspector has room for compass marks. Keep
    // their names aligned with the timeline, even when a gate is quiet.
    if (canvas.width >= W) {
      g.font = "700 27px Source, system-ui";
      g.textBaseline = "middle";
      g.textAlign = "center";
      for (const d of forecast.busy) {
        const x = Math.max(23, Math.min(W - 23, d.x)),
          y = Math.max(23, Math.min(H - 23, d.y));
        ring(g, { x, y }, 20, "#ffd395", 2, 1, "#260905f0");
        g.fillStyle = "#ffeabc";
        g.fillText(d.abbr, x, y);
      }
    }
    g.restore();
  }
  return {
    prepare,
    plate,
    crown,
    animation,
    binding,
    advice,
    survey,
    release() {
      peek = null;
    },
  };
};
