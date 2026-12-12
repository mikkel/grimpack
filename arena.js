/* Canvas, lighting and effects. The renderer never consumes game randomness. */
window.GrimArena = function (cv, settings, retryArt) {
  "use strict";
  const G = window.GRIM, { WORLD, TILE, COLS, ROWS } = G, { w: W, h: H } = WORLD;
  const ctx = cv.getContext("2d", { alpha: false });
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const IMG = {}, tau = Math.PI * 2;
  let groundMap = null;
  const dClamp01 = v => Math.max(0, Math.min(1, v));
  const dSmooth = v => { v = dClamp01(v); return v * v * (3 - 2 * v); };
  // Downsample the large cutouts once. A warm rim separates the player
  // from the ranks of dark armor without having to light up the floor.
  function image(id, file = "assets/spr/spr-" + id + ".webp") {
    if (IMG[id]) return;
    const i = new Image(); IMG[id] = i;
    i.alt = id;
    if (id === "arena" || id === "hero") i.fetchPriority = "high";
    i.onerror = retryArt;
    i.onload = () => {
      if (id === "wall" || id === "arena") groundMap = null;
      if (id === "arena") return;
      const sprite = document.createElement("canvas");
      const size = G.ENEMIES[id]?.r > 24 ? 320 : 176;
      sprite.width = sprite.height = size;
      const g = sprite.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.filter = "brightness(" + (id === "hero" ? 1.6 : G.ENEMIES[id] ? 1.28 : G.TOWERS[id] ? 1.16 : 1) + ")";
      if (id === "hero") {
        g.shadowColor = "#ffe4a8"; g.shadowBlur = 6;
      }
      g.drawImage(i, 0, 0, size, size);
      IMG[id] = sprite;
    };
    i.src = file;
  }
  image("arena", "assets/arena-v19.jpg");
  for (const id of ["hero", "wall", "rubble", "husk", "cultist"]) image(id);
  function prepare(night) {
    const spec = G.waveSpec(night);
    if (!spec) return;
    for (const [id, count] of Object.entries(spec.mix)) if (count) image(id);
    if (spec.boss) image(spec.boss);
    for (const id of Object.keys(G.TOWERS)) image(id);
    image("barricade");
  }
  let parts, texts, rings, trails, embers, deathEyes, hitFlash, shake, clock;
  function settle() {
    parts = []; texts = []; rings = []; trails = []; hitFlash = shake = clock = 0;
  }
  function reset() {
    settle();
    embers = Array.from({ length: 28 }, () => ({ x: Math.random() * W, y: Math.random() * H, ph: Math.random() * tau }));
    deathEyes = Array.from({ length: 28 }, (_, i) => ({
      x: 24 + Math.random() * (W - 48), y: 24 + Math.random() * (H - 48), s: 5 + Math.random() * 6,
      delay: 0.7 + i * 0.1 + Math.random() * 0.25, ph: Math.random() * 10,
    }));
  }
  function event(type, data) {
    if (type === "text" && texts.length < 25) texts.push({ ...data, t: 0 });
    if (type === "ring") rings.push({ ...data, t: 0 });
    if (type === "trail") trails.push({ ...data, t: 0 });
    if (type === "hit") hitFlash = 0.45;
    if (settings.reduced) return;
    if (type === "shake") shake = Math.max(shake, data);
    if (type === "burst") for (let i = 0; i < data.n && parts.length < 290; i++) {
      const a = Math.random() * tau, speed = 55 + Math.random() * 140;
      parts.push({ x: data.x, y: data.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        color: data.color, size: 1.5 + Math.random() * 2, t: 0, life: 0.24 + Math.random() * 0.42 });
    }
  }
  function tick(dt) {
    clock += dt;
    hitFlash = Math.max(0, hitFlash - dt * 2.3);
    shake *= Math.exp(-11 * dt);
    if (shake < 0.3) shake = 0;
    for (const em of embers) {
      em.x += Math.sin(clock + em.ph) * 7 * dt; em.y -= dt * (6 + em.ph);
      if (em.y < -5) em.y = H + 5;
    }
    const drag = Math.exp(-5 * dt);
    for (const a of parts) { a.x += a.vx * dt; a.y += a.vy * dt; a.vx *= drag; a.vy *= drag; }
    parts = parts.filter(a => (a.t += dt) < a.life);
    rings = rings.filter(r => (r.t += dt) < r.duration);
    trails = trails.filter(a => (a.t += dt) < 0.23);
    texts = texts.filter(a => (a.t += dt) < 0.78);
  }
  function eyeSpecFor(type) {
    return type === "husk" ? { oy: -1.16, cx: -0.10, sep: 0.17, col: "#ff4a2e", er: 2.6 }
      : type === "cultist" ? { oy: -1.02, cx: -0.09, sep: 0, col: "#e6ccff", er: 3.4 }
      : type === "wraith" ? { oy: -1.22, cx: 0, sep: 0, col: "#dff4ff", er: 3.2 }
      : type === "plague" ? { oy: -1.17, cx: -0.28, sep: 0, col: "#b6d94a", er: 2.6 }
      : type === "brute" ? { oy: -1.05, cx: -0.03, sep: 0.13, col: "#ffb03a", er: 2.4 }
      : type === "abbot" ? { oy: -0.68, cx: 0, sep: 0.05, col: "#ffb03a", er: 3.2 }
      : { oy: -0.97, cx: 0.01, sep: 0.06, col: "#ff2e4a", er: 3.2 };
  }
  function drawSprite(img, x, y, s, alpha) { drawSpr(img, x, y, s, { alpha }); }
  function drawSpr(img, x, y, s, o) {
    o = o || {};
    if (!img) return;
    if (!img.width) {
      // Keep obstructions and threats legible on a slow or interrupted
      // connection. The full cutout takes over as soon as it decodes.
      const id = img.alt;
      ctx.save();
      if (o.alpha != null) ctx.globalAlpha *= dClamp01(o.alpha);
      if (G.ENEMIES[id]) circle(x, y, s * 0.27, "#ff9a84", 2, "#530f1b");
      else if (id === "hero") diamond(x, y, 14, "#b58851", "#ffe5aa");
      else if (G.TOWERS[id]) diamond(x, y, 15, "#26364f", "#bcd5e4");
      else {
        ctx.fillStyle = id === "barricade" ? "#85613a" : "#51453b";
        ctx.fillRect(x - 17, y - 17, 34, 34);
      }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.globalAlpha = o.alpha == null ? 1 : dClamp01(o.alpha);
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale(o.sx || 1, o.sy || 1);
    ctx.drawImage(img, -s / 2, -s / 2, s, s);
    ctx.restore();
  }
  function shadow(x, y, r) { ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.36, 0, 0, 6.283); ctx.fill(); }
  function circle(x, y, r, stroke, width = 1, fill = null, fraction = 1) {
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + tau * fraction);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  function glow(x, y, r, color) {
    const gr = ctx.createRadialGradient(x, y, 1, x, y, r);
    gr.addColorStop(0, color); gr.addColorStop(1, "transparent");
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function label(txt, x, y, color, size = 14) {
    ctx.font = "700 " + size + "px Source, sans-serif"; ctx.textAlign = "center";
    ctx.lineWidth = 3; ctx.strokeStyle = "#070609e0"; ctx.lineJoin = "round";
    ctx.strokeText(txt, x, y); ctx.fillStyle = color; ctx.fillText(txt, x, y);
  }
  function diamond(x, y, r, fill, border) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = fill;
    ctx.fillRect(-r, -r, 2*r, 2*r);
    if (border) { ctx.lineWidth = 1.5; ctx.strokeStyle = border; ctx.strokeRect(-r, -r, 2*r, 2*r); }
    ctx.restore();
  }
  function warnings(s) {
    for (const g of s.pending) {
      const k = 1 - g.t / g.delay, r = g.boss ? 35 : 17;
      const color = g.boss ? "#ff8065" : g.type === "wraith" ? "#a0def5" : "#d26753";
      ctx.save();
      ctx.globalAlpha = 0.35 + k * 0.65;
      circle(g.x, g.y, r, color, 1, "#1e090db5");
      circle(g.x, g.y, r - 4, color, 2, null, k);
      for (let i = 0; i < 4; i++) {
        const a = tau * i / 4 + k;
        diamond(g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, 2.5, color);
      }
      ctx.restore();
    }
    for (const b of s.blasts) {
      const k = 1 - b.t / b.duration;
      if (b.volley) {
        const echo = b.kind === "echo", tint = echo ? "#fd88da" : "#b9c6ff";
        circle(b.x, b.y, b.r, tint, 2, echo ? "#3c0a2dd9" : "#151331db");
        if (!echo) drawSprite(IMG.bell, b.x, b.y, 49, 1);
        circle(b.x, b.y, b.r - 5, "#fff5fe", 3, null, k);
        for (const a of b.volley) line(b, a, echo ? 94 : 154, 2, tint);
        continue;
      }
      const color = b.kind === "plague" ? "#d5ec69" : b.kind === "ember" ? "#ff9344" : "#ff6174";
      circle(b.x, b.y, b.r, color, 2, color + "22");
      circle(b.x, b.y, b.r * k, color, 2, color + "25");
      circle(b.x, b.y, b.r + 4, color, 3, null, k);
      if (b.kind === "slam") {
        for (let i = 0; i < 12; i++) {
          const angle = i * tau / 12, d = b.r - 4;
          diamond(b.x + Math.cos(angle) * d, b.y + Math.sin(angle) * d, 4, "#ffb692", color);
        }
      } else label("!", b.x, b.y + 7, color, 24);
    }
    function line(e, a, length, width, color) {
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(a);
      if (width > 4) { ctx.fillStyle = color + "21"; ctx.fillRect(0, -width/2, length, width); }
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.setLineDash([8, 5]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(length, 0); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(length-9,-5); ctx.lineTo(length,0); ctx.lineTo(length-9,5); ctx.stroke();
      ctx.restore();
    }
    for (const e of s.enemies) {
      if (e.hiddenNow || e.dead) continue;
      if (e.aimAngle != null) line(e, e.aimAngle, 245, 1, "#d791ff");
      if (e.windT > 0) {
        if (e.type === "brute") line(e, e.lane, 220, 46, "#ff8763");
        else line(e, e.lane, 152, 26, "#abe2ff");
      }
      if (e.volley) for (const a of e.volley) line(e, a, 225, 1, "#f59995");
    }
  }
  function sparkPath(beacon) {
    const age = WORLD.beaconSeconds - beacon.t;
    if (age > 3 || beacon.path.length < 2) return;
    const steps = beacon.path;
    const distances = [0];
    for (let i = 1; i < steps.length; i++) {
      distances.push(distances[i-1] + Math.hypot(steps[i].x - steps[i-1].x, steps[i].y - steps[i-1].y));
    }
    const total = distances.at(-1);
    ctx.save();
    let i = 1;
    for (let d = 40; d < total - 48; d += 22) {
      while (d > distances[i]) i++;
      const f = (d - distances[i-1]) / (distances[i] - distances[i-1]);
      const x = steps[i-1].x * (1-f) + steps[i].x * f, y = steps[i-1].y * (1-f) + steps[i].y * f;
      const light = settings.reduced ? 0.65 : Math.max(0, 1 - Math.abs(d/total - age * 0.8) * 5);
      ctx.globalAlpha = Math.min(1, 3 - age) * (0.45 + 0.55 * light);
      diamond(x, y, 2 + light*2, "#ffe38a", "#693816");
    }
    ctx.restore();
  }
  function coverage(s, t, spot, color) {
    const r = G.TOWERS[t.type].range;
    const aura = t.type === "bell" || t.type === "font";
    ctx.save(); ctx.beginPath();
    // Clip the range to actual lines of sight. Auras ignore cover.
    for (let i = 0; i <= 120; i++) {
      const a = i * tau / 120, dx = Math.cos(a), dy = Math.sin(a);
      let length = r;
      if (!aura && s.map.blocked(spot.x, spot.y, spot.x + dx * r, spot.y + dy * r)) {
        let lo = 0;
        for (let j = 0; j < 7; j++) {
          const mid = (lo + length) / 2;
          if (s.map.blocked(spot.x, spot.y, spot.x + dx * mid, spot.y + dy * mid)) length = mid;
          else lo = mid;
        }
      }
      ctx.lineTo(spot.x + length * dx, spot.y + length * dy);
    }
    ctx.closePath(); ctx.fillStyle = color + "18"; ctx.fill();
    ctx.strokeStyle = color + "ae"; ctx.lineWidth = 1.5; ctx.setLineDash([7, 5]); ctx.stroke();
    ctx.restore();
  }
  function preview(s, ui) {
    const { mouse, selected, barrier } = ui;
    if (s.phase === "build" && selected) {
      const spot = mouse.inside ? mouse : selected.body ? selected : null;
      if (spot) {
        const error = s.towerError(selected, spot.x, spot.y);
        const color = error && mouse.inside ? "#ff625b" : GrimCards.inside(s, spot) ? "#ffd389" : "#a4daff";
        coverage(s, selected, spot, color);
        if (mouse.inside) {
          circle(spot.x, spot.y, 26, color, 2, "#00000055");
          drawSprite(IMG[selected.type], spot.x, spot.y, 64, error ? 0.45 : 0.78);
          const buff = s.reward === "blood" && selected.type !== "font" ? 60 : 30;
          const txt = error || (GrimCards.inside(s, spot) ? "Consecrated  +" + buff + "%" : "Place here");
          label(txt, Math.min(W - 89, Math.max(89, spot.x)), spot.y < H - 65 ? spot.y + 51 : spot.y - 39, color, 15);
        }
      }
    }
    if (barrier && mouse.inside) {
      const c = Cathedral.col(mouse.x), r = Cathedral.row(mouse.y);
      ctx.fillStyle = s.barrierError(c, r) ? "#da284974" : "#f3bc5477";
      ctx.fillRect(c*TILE+1, r*TILE+1, TILE-2, TILE-2);
      drawSprite(IMG.barricade, c*TILE+20, r*TILE+20, TILE*1.35, 0.8);
    }
    if (s.aim) {
      const { x, y } = s.aim;
      circle(x, y, 18, "#ffe1ab", 1.4); diamond(x, y, 3, "#fff3cc");
    }
  }
  const ground = document.createElement("canvas");
  ground.width = W; ground.height = H;
  function floor(map) {
    if (groundMap !== map) {
      const g = ground.getContext("2d");
      g.fillStyle = "#08080a"; g.fillRect(0, 0, W, H);
      if (IMG.arena.naturalWidth) g.drawImage(IMG.arena, 0, 0, W, H);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        if (map.tile(c, r) !== "#") continue;
        const x = c * TILE, y = r * TILE;
        g.fillStyle = "#0b0909e0";
        g.fillRect(x + 1, y + 2, TILE - 2, TILE + 4);
        if (IMG.wall.width) g.drawImage(IMG.wall, x - 6, y - 8, TILE + 12, TILE + 12);
        else { g.fillStyle = "#393638"; g.fillRect(x + 1, y + 1, TILE - 2, TILE - 2); }
        if (map.tile(c, r - 1) !== "#") {
          g.fillStyle = "#f8cf824a"; g.fillRect(x + 2, y + 2, TILE - 4, 1.5);
        }
      }
      groundMap = map;
    }
    ctx.drawImage(ground, 0, 0);
  }
  function render(s, ui) {
    const { player, enemies, towers, bolts, ebolts, phase: state, shards, zones, wrecks, decals,
      corpses, dyingFx, dying, zaps, radius: circleRNow, rimPulse, wave, kills } = s;
    const { grid, barriers, fog: inFogAt } = s.map;
    const inCircle = (x, y) => GrimCards.inside(s, { x, y });
    const now = clock * 1000;
    ctx.save();
    ctx.fillStyle = "#08080a"; ctx.fillRect(0, 0, W, H);
    if (shake > 0 && !settings.reduced) ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
    floor(s.map);
    for (const block of s.map.blocks.values()) {
      if (block.kind !== "rubble") continue;
      const x = block.c * TILE, y = block.r * TILE;
      shadow(x + 20, y + 34, 19);
      drawSpr(IMG.rubble, x + 20, y + 20, TILE * 1.3, { alpha: 0.55 + 0.45 * block.hp / G.TERRAIN.rubbleHp });
    }
    if (!settings.reduced) for (const em of embers) { const tw2 = 0.35 + Math.sin(now / 300 + em.ph) * 0.2; ctx.fillStyle = `rgba(255,150,60,${tw2})`; ctx.fillRect(em.x - 1.2, em.y - 1.2, 2.4, 2.4); }
    if (state === "wave") for (const bz of WORLD.braziers) {
      const hot = enemies.some(e => Math.hypot(e.x - bz.x, e.y - bz.y) < WORLD.brazierR + 6);
      const gr = ctx.createRadialGradient(bz.x, bz.y, 4, bz.x, bz.y, WORLD.brazierR);
      gr.addColorStop(0, hot ? "rgba(255,120,30,0.34)" : "rgba(255,120,30,0.10)");
      gr.addColorStop(1, "rgba(255,120,30,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bz.x, bz.y, WORLD.brazierR, 0, 6.283); ctx.fill();
      if (hot) { ctx.strokeStyle = `rgba(255,150,60,${0.35 + Math.sin(now / 130) * 0.15})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bz.x, bz.y, WORLD.brazierR - 3, 0, 6.283); ctx.stroke(); }
    }
    // Frayed stains settle into cracks, fading under more recent falls.
    for (let i = 0; i < decals.length; i++) {
      const d = decals[i], a = Math.sin(d.x + d.y) * 1.35;
      const rx = d.r * 0.92, ry = d.r * 0.45;
      ctx.globalAlpha = d.a * (0.26 + 0.65 * i / decals.length);
      ctx.fillStyle = "#700a0c";
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, rx, ry, a, 0, tau);
      ctx.moveTo(d.x, d.y);
      ctx.ellipse(d.x - 3, d.y + 2, rx * 0.67, ry * 1.25, 1 - a, 0, tau);
      ctx.fill();
      ctx.fillRect(d.x + Math.sin(a)*rx, d.y + ry, 4, 4);
      ctx.fillRect(d.x + rx, d.y - a*ry, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Show the precise placement boundary at dawn. The etching recedes
    // during combat, with one flare each time the night eats another ring.
    const cR = circleRNow > 0 ? circleRNow : WORLD.circle.r, cActive = inCircle(player.x, player.y);
    const placing = state === "build" && ui.selected;
    ctx.strokeStyle = "rgba(0,0,0,0.42)"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(WORLD.circle.x, WORLD.circle.y, cR, 0, 6.283); ctx.stroke();
    if (placing) { ctx.fillStyle = "#ffd27610"; ctx.fill(); }
    ctx.strokeStyle = placing ? "#ffda88bc" : state === "build" ? "#ebcca37f" : cActive ? "#e8e2d44d" : "#e8e2d426";
    ctx.lineWidth = placing ? 2 : 1.2;
    ctx.beginPath(); ctx.arc(WORLD.circle.x, WORLD.circle.y, cR, 0, 6.283); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283 + 0.26, lit = cActive ? 0.5 + Math.sin(now / 480 + i * 1.7) * 0.2 : 0.12;
      ctx.strokeStyle = `rgba(255,190,90,${lit})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(WORLD.circle.x + Math.cos(a) * (cR - 6), WORLD.circle.y + Math.sin(a) * (cR - 6)); ctx.lineTo(WORLD.circle.x + Math.cos(a) * (cR + 2), WORLD.circle.y + Math.sin(a) * (cR + 2)); ctx.stroke();
    }
    if (rimPulse > 0) { ctx.strokeStyle = `rgba(255,90,70,${rimPulse * 0.55})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(WORLD.circle.x, WORLD.circle.y, cR + 4, 0, 6.283); ctx.stroke(); }
    // braziers flicker
    for (const bz of WORLD.braziers) {
      const f = 0.75 + Math.sin(now / 90 + bz.x) * 0.25;
      const gr = ctx.createRadialGradient(bz.x, bz.y, 2, bz.x, bz.y, WORLD.brazierR);
      gr.addColorStop(0, `rgba(255,122,38,${0.20 * f})`); gr.addColorStop(1, "rgba(255,122,38,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bz.x, bz.y, WORLD.brazierR, 0, 6.283); ctx.fill();
    }
    // burn zones
    for (const z of zones) {
      const fl = 0.8 + Math.sin(now / 70 + z.x) * 0.2;
      ctx.fillStyle = `rgba(255,110,30,${0.22 * fl})`; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(255,190,60,${0.16 * fl})`; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * 0.55, 0, 6.283); ctx.fill();
    }
    // Ground fog pools around chunks of stone. The brightest core marks
    // the hidden tile, with a softer veil over the surrounding floor.
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (grid[r][c] !== "f") continue;
      const x = c * TILE + 20, y = r * TILE + 20;
      glow(x, y, 47, "#a7c5e778");
      for (let i = 0; i < 5; i++) {
        const a = c + i * 2.73 + clock * 0.53;
        glow(x + Math.sin(a) * 19, y + Math.cos(a * 1.3) * 14, 25, "#cbddfa4f");
      }
    }
    for (const a of shards) {
      ctx.globalAlpha = Math.min(1, 24 - a.age);
      const size = (a.value > 1 ? 4.5 : 3) + 0.55 * Math.sin(a.t);
      glow(a.x, a.y, size * 3, "#ff6d23ad");
      diamond(a.x, a.y, size, "#ffc061", "#f07733");
      ctx.globalAlpha = 1;
    }
    // towers
    for (const w of wrecks) { // wreckage: flat, splintered, and still in the way
      ctx.fillStyle = "rgba(30,22,14,0.5)"; ctx.beginPath(); ctx.ellipse(w.x, w.y + 8, w.r, w.r * 0.45, 0, 0, 6.283); ctx.fill();
      drawSpr(IMG.barricade, w.x, w.y + 4, TILE * 1.3, { rot: 1.35, sy: 0.5, alpha: Math.min(0.85, w.ttl / w.max * 1.4) });
    }
    for (const b of barriers) {
      shadow(b.c * TILE + 20, b.r * TILE + 36, 20);
      const bhf = b.hp / b.max; // v19: a chewed barricade LEANS and slumps as it goes — damage you can read at a glance
      drawSpr(IMG.barricade, b.c * TILE + 20, b.r * TILE + 20, TILE * 1.35, { rot: (1 - bhf) * 0.14 * (((b.c + b.r) % 2) ? 1 : -1), sy: 0.82 + 0.18 * bhf, alpha: 0.72 + 0.28 * bhf });
      const f = b.hp / b.max;
      if (f < 1) {
        ctx.fillStyle = "rgba(6,5,8,0.7)"; ctx.fillRect(b.c * TILE + 4, b.r * TILE + TILE - 7, TILE - 8, 4);
        ctx.fillStyle = f > 0.4 ? "#a98a54" : "#d7263d"; ctx.fillRect(b.c * TILE + 4, b.r * TILE + TILE - 7, (TILE - 8) * f, 4);
      }
    }
    for (const d of dyingFx) {
      const t = d.t, dur = d.dur;
      const jerkK = t < 0.1 ? 1 - t / 0.1 : 0;
      const jx = d.x + d.kbx * 5 * jerkK, jy = d.y + d.kby * 5 * jerkK;
      const spasm = t > 0.08 && t < 0.45 ? 1 - t / 0.45 : 0;
      const rotJ = Math.sin(t * 55) * 0.16 * spasm, xJ = Math.sin(t * 61) * 1.8 * spasm;
      const k = dSmooth((t - 0.35) / Math.max(0.05, dur - 0.35));
      const sy = 1 - 0.42 * k, rot = d.fallSide * 1.35 * Math.pow(k, 1.3) + rotJ, sinkY = 7 * k, sc = d.r * 3.4;
      const poolK = 0.3 + 0.7 * Math.min(1, t / (dur * 0.8));
      ctx.fillStyle = "rgba(96,6,12,0.5)"; ctx.beginPath(); ctx.ellipse(jx, jy + sc * 0.30, sc * 0.55 * poolK, sc * 0.26 * poolK, rot * 0.4, 0, 6.283); ctx.fill();
      shadow(jx, jy + sc * 0.42, sc * 0.5);
      let al = 0.98; if (d.type === "wraith") al *= 1 - 0.45 * k;
      al *= 1 - 0.42 * k;
      drawSpr(IMG[d.type], jx + xJ, jy + sinkY, sc, { rot, alpha: al, sy, sx: 1 + (1 - sy) * 0.35 });
      // the eyes die last: lit through the spasm, held into the fold,
      // dark only when the collapse is nearly done
      const eyeA = k < 0.75 ? (spasm > 0 ? 1 : 0.9) : Math.max(0, 1 - (k - 0.75) / 0.25);
      if (eyeA > 0.02) {
        const EYE = eyeSpecFor(d.type), cr = Math.cos(rot), sr = Math.sin(rot);
        const lx0 = EYE.cx * d.r, ly0 = EYE.oy * d.r * sy, sep = EYE.sep * d.r;
        ctx.fillStyle = EYE.col; ctx.shadowColor = EYE.col; ctx.shadowBlur = spasm > 0 ? 14 : 9;
        ctx.globalAlpha = eyeA;
        for (const sgn of (sep > 0 ? [1, -1] : [0])) {
          const lx = lx0 + sgn * sep;
          ctx.beginPath(); ctx.arc(jx + xJ + lx * cr - ly0 * sr, jy + sinkY + lx * sr + ly0 * cr, EYE.er, 0, 6.283); ctx.fill();
        }
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
    }
    for (const c of corpses) {
      const rot = (c.rotZ != null ? c.rotZ : c.dir * Math.min(1, c.t / 0.45) * 1.45) + (c.spin || 0) + (c.jerk || 0) * 0.10 * c.dir;
      const sink = c.t > 3.6 ? (c.t - 3.6) * 6 : 0;
      const al = 0.58 * dClamp01(4 - c.t);
      const csy = c.sy || 1;
      ctx.fillStyle = "rgba(96,6,12,0.5)"; ctx.beginPath(); ctx.ellipse(c.x, c.y + c.s * 0.30, c.s * 0.55, c.s * 0.26, rot * 0.4, 0, 6.283); ctx.fill();
      shadow(c.x, c.y + c.s * 0.42, c.s * 0.5);
      drawSpr(IMG[c.type], c.x, c.y + sink - (c.jerk || 0) * 2, c.s * 0.94, { rot, alpha: al, sy: csy, sx: 1 + (1 - csy) * 0.35 });
    }
    for (const t of towers) {
      const gold = inCircle(t.x, t.y);
      if (t.type === "font") circle(t.x, t.y, G.TOWERS.font.range, "#f6585f50", 1, "#ee30320e");
      if (gold) circle(t.x, t.y, 26, "#ffc46b93", 1.5, "#b9661721");
      if (ui.selected === t) circle(t.x, t.y, 32, "#ffdb93", 2);
      const rec = t.recoil * 4, x = t.x - Math.cos(t.faceA) * rec, y = t.y - Math.sin(t.faceA) * rec;
      const swing = t.type === "bell" ? Math.sin(clock * 3) * 0.04 + Math.sin(t.tollAnim * 9) * 0.13 * t.tollAnim : 0;
      const fl = t.type === "pyre" ? 1 + Math.sin(clock * 11 + t.x) * 0.04 : 1;
      shadow(t.x, t.y + 19, 24);
      drawSpr(IMG[t.type], x, y - 4, 70, { rot: swing, sx: fl, sy: 1 / fl });
      diamond(t.x, t.y + 29, 8, "#0e0d0a", G.RARITIES[t.rarityIdx].color);
      label(t.level, t.x, t.y + 33, gold ? "#ffe2a1" : "#ddd5c6", 13);
    }
    warnings(s);
    if (s.beacon) {
      const b = s.beacon;
      sparkPath(b);
      const pulse = settings.reduced ? 0 : Math.sin(clock * 6);
      glow(b.x, b.y, 74 + pulse * 6, "#ffb2219f");
      circle(b.x, b.y, 52, "#e28f46", 1.4);
      circle(b.x, b.y, 52, "#fff1b3", 4, null, b.t / WORLD.beaconSeconds);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + clock;
        diamond(b.x + Math.cos(a) * 52, b.y + Math.sin(a) * 52, 3, "#fff1ac");
      }
      const y = b.y - 13 + pulse * 3;
      glow(b.x, y, 42, "#ffc330bf");
      diamond(b.x, y, 14, "#7b3415", "#ffce50");
      diamond(b.x, y, 10, "#ffc644", "#fff1b7");
      diamond(b.x, y, 5, "#fffbd7");
      label("+" + WORLD.beaconAsh + "  ·  " + Math.ceil(b.t) + "s", b.x, b.y + 34, "#fff5aa", 19);
    }
    for (const r of rings) {
      const k = r.t / r.duration;
      ctx.globalAlpha = 1 - k;
      circle(r.x, r.y, r.r * (1 - (1 - k) ** 2), r.color, 3);
    }
    ctx.globalAlpha = 1;
    // enemies
    for (const e of enemies) {
      if (e.dead) continue;
      const ph = e.animT * 2.1;
      const bob = e.type === "wraith" ? Math.sin(ph * 0.9) * 8 : Math.abs(Math.sin(ph)) * -7;
      const squash = 1 + Math.sin(ph) * (e.type === "brute" ? 0.10 : 0.085);
      const tilt = Math.max(-0.26, Math.min(0.26, (e.vx || 0) * 0.0006 + Math.sin(ph) * 0.11));
      let sc = e.r * 3.5, sy = squash, sx = 2 - squash > 0 ? 1 / squash : 1;
      if (e.windT > 0 || e.slamT > 0.25) { sy *= 0.88; sx *= 1.1; }
      if (e.atkPop > 0) { const p = 1 + e.atkPop * 0.9; sx *= p; sy *= p; }
      const flick = e.phaseT > 0;
      if (e.hiddenNow) {
        ctx.fillStyle = "rgba(255,70,50,0.95)";
        ctx.beginPath(); ctx.arc(e.x - 5, e.y - 2, 2.1, 0, 6.283); ctx.arc(e.x + 5, e.y - 2, 2.1, 0, 6.283); ctx.fill();
        continue;
      }
      shadow(e.x, e.y + e.r * 1.15, e.r * 1.05);
      const twJ = e.twitchFx > 0 ? Math.sin(now * 1.9) * 0.20 : 0;
      const twX = e.twitchFx > 0 ? Math.sin(now * 2.3) * 2.4 : 0;
      const gsy = e.type !== "wraith" ? 0.86 + 0.24 * (e.gaitPulse != null ? e.gaitPulse : 0.45) : 1; // crouch slumps the body, the lunge stretches it — the gait in the silhouette
      drawSpr(IMG[e.type], e.x + twX, e.y + bob, sc, { rot: tilt + twJ, sx: sx * (1 + (1 - gsy) * 0.7), sy: sy * gsy, alpha: flick ? 0.25 : 0.98 });
      // EYES (v17.2): anchored to where each sprite's face actually is —
      // measured off the art, not guessed. The husk/brute/abbot/vesper art
      // already bakes in small glowing eyes; these pupils sit exactly on
      // them and AMPLIFY them with light. The wraith and cultist wear empty
      // black hoods — so theirs float in the void where a face should be.
      // The plague mask gets a single sick glow in its one dark eye-hole.
      if (!flick) {
        const EYE = eyeSpecFor(e.type);
        const ex = e.x + twX + EYE.cx * e.r, ey = e.y + bob + EYE.oy * e.r, sep = EYE.sep * e.r, er = EYE.er;
        ctx.fillStyle = EYE.col; ctx.shadowColor = EYE.col; ctx.shadowBlur = EYE.sep > 0 ? 8 : 13; // single hood-glows (cultist/wraith/plague) burn brighter — two pupils cannot fit a 5px hood void, so one light looks out instead
        ctx.globalAlpha = e.twitchFx > 0 ? 1 : 0.80 + Math.sin(now / 340 + e.wob) * 0.13;
        ctx.beginPath(); ctx.arc(ex + sep, ey, er, 0, 6.283); if (sep > 0) ctx.arc(ex - sep, ey, er, 0, 6.283); ctx.fill();
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
      if (e.flash > 0 && !settings.reduced) {
        ctx.fillStyle = `rgba(255,240,220,${e.flash * (e.boss ? 2 : 4)})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, tau); ctx.fill();
      }
      if (e.elite) circle(e.x, e.y, e.r + 5 + Math.sin(now / 200) * 1.5, s.diff.vengeance ? "#fd88da" : "#ffd94a", 2);
      if (e.enraged) { ctx.strokeStyle = "rgba(255,60,30,0.8)"; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 3, 0, 6.283); ctx.stroke(); }
      if (e.markT > 0) { ctx.fillStyle = "#ffd94a"; ctx.font = "bold 12px system-ui"; ctx.textAlign = "center"; ctx.fillText("✛", e.x, e.y - e.r - 14); }
      if (e.type === "cultist") { const chg = e.fireT != null ? Math.max(0, Math.min(1, (0.5 - e.fireT) / 0.5)) : 0; ctx.fillStyle = `rgba(200,140,255,${0.65 + chg * 0.35})`; ctx.font = `bold ${11 + chg * 5}px system-ui`; ctx.textAlign = "center"; ctx.shadowColor = "#b366ff"; ctx.shadowBlur = chg * 10; ctx.fillText("✦", e.x, e.y - e.r - 11); ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(179,102,255,0.14)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7, 0, 6.283); ctx.stroke(); if (chg > 0) { ctx.strokeStyle = `rgba(179,102,255,${0.35 + chg * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7, -Math.PI / 2, -Math.PI / 2 + chg * 6.283); ctx.stroke(); } }
      if (e.chillT > 0) { ctx.fillStyle = "rgba(160,220,255,0.85)"; ctx.font = "10px system-ui"; ctx.textAlign = "center"; ctx.fillText("❄", e.x + e.r, e.y - e.r); }
      if (e.burnT > 0) { ctx.fillStyle = "rgba(255,140,40,0.9)"; ctx.font = "10px system-ui"; ctx.textAlign = "center"; ctx.fillText("◆", e.x - e.r, e.y - e.r); }
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2, 4);
        ctx.fillStyle = e.boss ? "#d7263d" : "#c93b2e"; ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2 * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
    for (const a of trails) drawSprite(IMG.hero, a.x, a.y, 68, (1 - a.t / 0.23) * 0.26);
    if (state !== "dying") {
      glow(player.x, player.y, 52, cActive ? "#ffd66d77" : "#ffdbac50");
      circle(player.x, player.y, 27, "#1a110ae0", 4);
      circle(player.x, player.y, 27, cActive ? "#ffce6b" : "#ffefd2", 2.5, null, 1 - player.dashCd / player.dashDelay);
      // A fixed shape marks the player in a dense crowd.
      const y = player.y - 50 + (settings.reduced ? 0 : 2 * Math.sin(clock * 3));
      ctx.fillStyle = "#fff2ba"; ctx.strokeStyle = "#1c1005"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(player.x-11, y); ctx.lineTo(player.x, y+11); ctx.lineTo(player.x+11, y);
      ctx.lineTo(player.x, y+3); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const D = dying && { ...dying };
    // player
    if (state !== "over") {
      if (player.shieldMax && player.shieldCd <= 0) { ctx.strokeStyle = "rgba(170,200,255,0.7)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(player.x, player.y, 30 + Math.sin(now / 300) * 2, 0, 6.283); ctx.stroke(); }
      if (player.dashT > 0) { ctx.strokeStyle = "rgba(215,38,61,0.7)"; ctx.beginPath(); ctx.arc(player.x, player.y, 26, 0, 6.283); ctx.stroke(); }
      const moving = Math.hypot(player.vx, player.vy) > 20;
      const bobY = moving ? Math.abs(Math.sin(player.walkPh)) * -3 : Math.sin(now / 600) * 0.8;
      const lean = Math.max(-0.12, Math.min(0.12, player.vx * 0.0004));
      let psx = 1, psy = 1;
      if (player.dashT > 0) { const along = Math.abs(player.dashDx) >= Math.abs(player.dashDy); psx = along ? 1.22 : 0.86; psy = along ? 0.86 : 1.22; }
      let px = player.x, py = player.y + bobY, prot = lean;
      if (state === "dying" && dying) {
        const t = dying.t, fd = dying.fallDir;
        const kneel = dSmooth((t - 0.45) / 0.6), fl = dClamp01((t - 1.05) / 0.7), fall = fl * fl;
        prot = Math.sin(Math.min(t, 0.55) * 34) * 0.07 * Math.max(0, 1 - t / 0.55) + kneel * 0.24 * fd + fall * 1.14 * fd;
        psx = 1 + kneel * 0.04; psy = 1 - kneel * 0.15 + fall * 0.05;
        px = player.x + fall * 11 * fd; py = player.y + kneel * 8 + fall * 15;
        D._px = px; D._py = py;
        const pr = 47 * (1 - Math.pow(1 - dClamp01((t - 1.2) / 2.4), 3));
        if (pr > 1) { ctx.fillStyle = "rgba(46,2,8,0.55)"; for (const [ox, oy, rr] of [[0, 0, 1], [-16, 3, 0.55], [15, 4, 0.62], [4, -4, 0.45]]) { ctx.beginPath(); ctx.ellipse(player.x + ox, player.y + 20 + oy, pr * rr, pr * rr * 0.36, 0, 0, 6.283); ctx.fill(); } }
      }
      shadow(px, player.y + 19, 22);
      drawSpr(IMG.hero, px, py, 72, { rot: prot, sx: psx, sy: psy, alpha: (player.invuln > 0 && state === "wave" ? 0.65 : 1) * (inFogAt(player.x, player.y) ? 0.62 : 1) });
      if (state !== "dying") {
        ctx.fillStyle = "rgba(6,5,8,0.7)"; ctx.fillRect(player.x - 20, player.y + 30, 40, 5);
        ctx.fillStyle = "#9bf1b2"; ctx.fillRect(player.x - 20, player.y + 30, 40 * Math.max(0, player.hp / player.maxHp), 5);
      }
    }
    // bolts — v17: comets, not scratches. A tapering trail behind a lit head;
    // embers burn and flicker, spikes fly as darts, frost leaves a cold wake.
    for (let b of bolts) {
      if (b.kind === "ember") { const arc = 40 * Math.sin(Math.PI * b.age / b.flight); b = { ...b, y: b.y - arc, trail: b.trail.map(q => ({ x: q.x, y: q.y - arc })) }; }
      const col = b.kind === "frost" ? "#a8dcff" : b.kind === "ember" ? "#ff9a3c" : b.kind === "spike" ? "#ffe9a8" : "#ffd9c9";
      const tr = b.trail || [];
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      // v17.2: two passes — a wide faint halo the eye catches, then a
      // narrow bright core. One mid-alpha stroke read as a plain line.
      if (tr.length) {
        ctx.strokeStyle = col; ctx.globalAlpha = 0.15; ctx.lineWidth = 9.5;
        ctx.beginPath(); ctx.moveTo(tr[tr.length - 1].x, tr[tr.length - 1].y);
        for (let i = tr.length - 2; i >= 0; i--) ctx.lineTo(tr[i].x, tr[i].y);
        ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let i = tr.length - 1; i >= 0; i--) {
        const p = tr[i], q = i === 0 ? b : tr[i - 1], k = 1 - i / Math.max(1, tr.length);
        ctx.strokeStyle = col; ctx.globalAlpha = 0.85 * k; ctx.lineWidth = 1.6 + 3.4 * k;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (b.kind === "ember") {
        const fl = 7 + Math.sin(now / 37 + b.x) * 1.8;
        ctx.fillStyle = "#ff9a3c"; ctx.shadowColor = "#ff7a26"; ctx.shadowBlur = 17;
        ctx.beginPath(); ctx.arc(b.x, b.y, fl, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.arc(b.x, b.y, 2.8, 0, 6.283); ctx.fill();
      } else if (b.kind === "spike") {
        const a = Math.atan2(b.vy, b.vx);
        ctx.fillStyle = "#fff3cf"; ctx.shadowColor = "#ffd94a"; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * 16, b.y + Math.sin(a) * 16); ctx.lineTo(b.x + Math.cos(a + 2.5) * 7.5, b.y + Math.sin(a + 2.5) * 7.5); ctx.lineTo(b.x + Math.cos(a - 2.5) * 7.5, b.y + Math.sin(a - 2.5) * 7.5); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(b.x, b.y, 6.4, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, 6.283); ctx.fill();
      }
    }
    // enemy bolts — v17: they wobble as they come, breathing violet, with afterimages
    for (const b of ebolts) {
      const hex = b.kind === "hex", bx = b.rx != null ? b.rx : b.x, by = b.ry != null ? b.ry : b.y;
      const pulse = 1 + Math.sin((b.wob || 0) * 1.7) * 0.22, wsp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / wsp, uy = b.vy / wsp;
      ctx.fillStyle = hex ? "rgba(179,102,255,0.20)" : "rgba(143,162,255,0.20)";
      ctx.beginPath(); ctx.arc(bx - ux * 13, by - uy * 13, b.r * 0.72 * pulse, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(bx - ux * 6.5, by - uy * 6.5, b.r * 0.86 * pulse, 0, 6.283); ctx.fill();
      ctx.fillStyle = b.kind === "echo" ? "#fd88da" : hex ? "#d9a5ff" : "#b9c6ff"; ctx.shadowColor = hex ? "#b366ff" : "#8fa2ff"; ctx.shadowBlur = 11;
      ctx.beginPath(); ctx.arc(bx, by, b.r * pulse, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(bx, by, b.r * 0.34 * pulse, 0, 6.283); ctx.fill();
    }
    // lightning
    for (const z of zaps) {
      ctx.strokeStyle = `rgba(255,233,168,${1 - z.t / z.ttl})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
      const mx = (z.x1 + z.x2) / 2 + (Math.random() * 18 - 9), my = (z.y1 + z.y2) / 2 + (Math.random() * 18 - 9);
      ctx.lineTo(mx, my); ctx.lineTo(z.x2, z.y2); ctx.stroke();
    }
    // particles & texts
    for (const p of parts) { const la = 1 - p.t / p.life; if (p.wisp) { ctx.globalAlpha = la * 0.15; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 3.4, 0, 6.283); ctx.fill(); } ctx.globalAlpha = la; ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
    ctx.globalAlpha = 1;
    for (const t of texts) {
      ctx.globalAlpha = 1 - Math.pow(t.t / 0.78, 2);
      label(t.txt, t.x, t.y - (settings.reduced ? 0 : t.t * 36), t.color, 15);
    }
    ctx.globalAlpha = 1;
    preview(s, ui);
    ctx.restore();
    // full-arena dark vignette + damage flash
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.32)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (hitFlash > 0) { ctx.fillStyle = `rgba(215,38,61,${hitFlash * 0.30})`; ctx.fillRect(0, 0, W, H); }
    if (player.hp < player.maxHp * 0.30 && state === "wave") { const pulse = 0.10 + Math.sin(now / 240) * 0.05; ctx.fillStyle = `rgba(215,38,61,${pulse})`; ctx.fillRect(0, 0, W, H); }
    if (state === "dying" && dying) {
      const t = dying.t, cx = D._px, cy = D._py;
      const inner = 720 - 590 * dSmooth(t / 3.6);
      const vg2 = ctx.createRadialGradient(cx, cy, Math.max(60, inner), cx, cy, Math.max(60, inner) + 400);
      vg2.addColorStop(0, "rgba(2,0,2,0)"); vg2.addColorStop(1, `rgba(2,0,2,${0.97 * Math.min(1, 0.2 + t / 3.4)})`);
      ctx.fillStyle = vg2; ctx.fillRect(0, 0, W, H);
      const bh = 48 * dSmooth(t / 1.4);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
      if (t > 1.45 && !D.snatched) {
        const k = dClamp01((t - 1.45) / 1.55), oy = cy - (1 - Math.pow(1 - k, 2)) * 118;
        D._orbY = oy;
        const og = ctx.createRadialGradient(cx, oy, 0, cx, oy, 30);
        og.addColorStop(0, "rgba(234,244,255,0.85)"); og.addColorStop(0.35, "rgba(160,200,255,0.28)"); og.addColorStop(1, "rgba(160,200,255,0)");
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(cx, oy, 30, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#f4faff"; ctx.beginPath(); ctx.arc(cx, oy, 5 - 1.6 * k, 0, 6.283); ctx.fill();
      }
      if (D.snatched && D.snatchT && t < D.snatchT + 0.45) {
        ctx.strokeStyle = `rgba(160,200,255,${0.5 * (1 - (t - D.snatchT) / 0.45)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, D._orbY != null ? D._orbY : cy - 118); ctx.lineTo(cx, cy + 6); ctx.stroke();
      }
      for (const de of deathEyes) {
        const o = dClamp01((t - de.delay) / 0.6); if (o <= 0) continue;
        if (((t * 0.37 + de.ph) % 3.7) > 3.55) continue;
        const grow = 1 + 0.3 * dClamp01((t - 2.2) / 1.4);
        for (const sgn of [-1, 1]) {
          const ex = de.x + sgn * de.s * grow, ey = de.y;
          ctx.fillStyle = `rgba(224,52,31,${0.85 * o})`;
          ctx.beginPath(); ctx.ellipse(ex, ey, 2.6 * grow, 1.7 * grow, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = `rgba(255,179,92,${0.9 * o})`;
          ctx.beginPath(); ctx.arc(ex, ey, 0.9 * grow, 0, 6.283); ctx.fill();
        }
      }
    }
    if (DEBUG) {
      ctx.fillStyle = "#000b"; ctx.fillRect(8,8,350,60);
      ctx.fillStyle = "#adff98"; ctx.font = "bold 13px monospace"; ctx.textAlign = "left";
      ctx.fillText(state + " N" + wave + " · " + s.tick + " ticks · " + enemies.length + " foes · " + kills + " kills", 15, 25);
      ctx.fillText("Seed " + s.seed + " · " + s.map.name,15,43);
      ctx.fillText("Dash " + player.dashCd.toFixed(1) + " · fallen " + corpses.length + " · " + ui.fps + " fps",15,61);
    }
  }
  reset();
  return { reset, settle, event, prepare, tick, render };
};
