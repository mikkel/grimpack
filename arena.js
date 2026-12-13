/* Canvas, lighting and effects. The renderer never consumes game randomness. */
window.GrimArena = function (cv, settings, retryArt, onCastReady, invalidate) {
  "use strict";
  const G = window.GRIM, { WORLD, TILE, COLS, ROWS } = G, { w: W, h: H } = WORLD;
  const ctx = cv.getContext("2d", { alpha: false });
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const IMG = {}, tau = Math.PI * 2;
  let groundMap = null, compact = false, pixels = W;
  if (window.ResizeObserver) new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    compact = width > 0 && width < 570;
    // Paint at the displayed resolution on large and high-density
    // screens. Detached replays retain the native 960 by 640 frame.
    if (width>0) pixels = Math.max(W, Math.min(1632, 3*Math.round(width*(window.devicePixelRatio||1)/3)));
    invalidate?.();
  }).observe(cv);
  const dClamp01 = v => Math.max(0, Math.min(1, v));
  const dSmooth = v => { v = dClamp01(v); return v * v * (3 - 2 * v); };
  function surface(w, h = w) {
    const tile = document.createElement("canvas");
    tile.width = w; tile.height = h;
    return tile;
  }
  // Prioritize the first night's combatants before the later portraits
  // compete for the connection with the score and card art.
  let deferredArt = [];
  function image(file, onload, high = false) {
    const i = new Image();
    if (high) i.fetchPriority = "high";
    i.onerror = retryArt;
    // The strategy viewer paints a still position on demand. It needs
    // another draw as the art arrives, without running the game clock.
    i.onload = () => { onload(i); invalidate?.(); };
    const sketch = window.RoadSketches?.[file];
    if (sketch) {
      // Only the original settles the cast preload. If it's cached,
      // a late thumbnail must never replace it.
      const small = new Image();
      small.onload = () => {
        if (i.complete && i.naturalWidth) return;
        onload(small, sketch.size);
        invalidate?.();
      };
      small.src = sketch.url;
    }
    if (high || !deferredArt) i.src = file;
    else deferredArt.push(() => { i.src = file; });
    return i;
  }
  const paint = GrimPaint(surface);
  function portrait(id, file, high = false) {
    IMG[id] = { alt: id, width: 0 };
    return image(file, (i, sourceSize) => {
      IMG[id] = paint.paint(id, i, sourceSize);
      if (id === "wall") groundMap = null;
    }, high);
  }
  IMG.arena = image("assets/arena-v19.jpg", () => { groundMap = null; }, !window.RoadSketches);
  const actors = [
    portrait("hero", "assets/spr/spr-hero.webp", true),
    portrait("husk", "assets/husk.jpg", true),
    portrait("cultist", "assets/cultist.jpg", true),
  ];
  portrait("wall", "assets/wall.jpg", true);
  portrait("rubble", "assets/spr/spr-rubble.webp", true);
  portrait("barricade", "assets/spr/spr-barricade.webp");
  for (const id of Object.keys(G.TOWERS)) portrait(id, G.CARD[id].art);
  const relics = ["altar", "skull", "candles", "brazier", "flame", "gate", "maw", "sunBell"];
  for (const id of relics) IMG[id] = { alt: id, width: 0 };
  image("assets/choir/crypt.webp", i => {
    const w = i.naturalWidth / 4, h = i.naturalHeight / 2;
    for (const [index, id] of relics.entries()) {
      const n = index;
      const sprite = surface(144), g = sprite.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(i, n % 4 * w + 1, Math.floor(n / 4) * h + 1, w - 2, h - 2, 0, 0, 144, 144);
      IMG[id] = sprite;
    }
    groundMap = null;
  });
  const crossing = GrimCrossing(ctx, settings, {
    IMG, surface, image, circle, glow, diamond, label, shadow, repaint: () => { groundMap = null; },
  });
  const scenery = window.RoadScenery?.(settings, retryArt, () => { groundMap = null; invalidate?.(); }, IMG);
  // A failed portrait can retry in place. A stalled request must not
  // hold up the instruments, the pack or the rest of the cast forever.
  function loadExtras() {
    if (!deferredArt) return;
    clearTimeout(deadline);
    onCastReady?.();
    for (const start of deferredArt) start();
    deferredArt = null;
  }
  const deadline = setTimeout(loadExtras, 4000);
  const pending = new Set(actors);
  for (const actor of actors) {
    const ready = () => { pending.delete(actor); if (!pending.size) loadExtras(); };
    actor.addEventListener("load", ready, { once: true });
    actor.addEventListener("error", ready, { once: true });
  }
  function prepare() {
    if (IMG.vesper) return;
    portrait("brute", "assets/brute.jpg");
    portrait("plague", "assets/plague.jpg");
    portrait("wraith", "assets/wraith.jpg");
    IMG.abbotArt = portrait("abbot", "assets/abbot.jpg");
    IMG.vesperArt = portrait("vesper", "assets/boss.jpg");
    IMG.visions = image("assets/choir/visions.webp", () => {});
  }
  const grasp = GrimGrasp(ctx, settings, image, glow);
  const impact = GrimImpact(ctx, settings, { IMG, surface, circle, glow, label, drawSpr });
  let hurtAt, kneltAt, facing = 1;
  let parts, rings, trails, embers, deathEyes, shake, clock, lastFalls, delta = 0;
  function settle() {
    grasp.reset(); impact.reset();
    kneltAt = hurtAt = -5;
    parts = []; rings = []; trails = []; lastFalls = []; shake = clock = 0;
  }
  function reset() {
    settle(); facing = 1;
    embers = Array.from({ length: 28 }, () => ({ x: Math.random() * W, y: Math.random() * H, ph: Math.random() * tau }));
    deathEyes = Array.from({ length: 28 }, (_, i) => ({
      x: 24 + Math.random() * (W - 48), y: 24 + Math.random() * (H - 48), s: 5 + Math.random() * 6,
      delay: 0.7 + i * 0.1 + Math.random() * 0.25, ph: Math.random() * 10,
    }));
  }
  function event(type, data, run) {
    if (type === "cue") { grasp.resolve(data); impact.cue(data); }
    // The engine removes all moving bodies on the last kill. Let just
    // their painted counterparts finish falling on the release of the bell.
    if (type === "cue" && data.name === "dawn" && run && !settings.reduced) {
      lastFalls = run.dyingFx.map(d => ({ ...d }));
    }
    if (type === "cue" && data.name === "knell") kneltAt = clock;
    if (type === "cue" && data.name === "hurt") hurtAt = clock;
    if (type === "text") impact.text(data);
    if (type === "ring") rings.push({ ...data, t: 0 });
    if (type === "trail") trails.push({ ...data, t: 0 });
    if (settings.reduced) return;
    if (type === "shake") shake = Math.max(shake, data * .67);
    if (type === "burst") for (let i = 0; i < data.n * .62 && parts.length < 149; i++) {
      const a = Math.random() * tau, speed = 55 + Math.random() * 140;
      parts.push({ x: data.x, y: data.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        color: data.color, size: 1.5 + Math.random() * 2, t: 0, life: 0.24 + Math.random() * 0.42 });
    }
  }
  // A render-only copy of the things dawn clears. No hitboxes or further
  // game steps. The real knight and checkpoint stay on the winning tick.
  function afterHit(s) {
    const copy = list => list.map(item => ({ ...item }));
    const p = s.player;
    const distance = p.speed / 6 + 420 * p.dashT;
    return {
      player: { ...p, hp: p.hp - s.result.heal }, knell: { ...s.knell }, radius: s.radius, rimPulse: s.rimPulse,
      brake: Math.max(6, Math.hypot(p.vx, p.vy) / distance),
      towers: copy(s.towers), dyingFx: copy(s.dyingFx), corpses: copy(s.corpses),
      bolts: copy(s.bolts), ebolts: copy(s.ebolts), zaps: copy(s.zaps),
      map: s.map, zones: s.zones, blasts: s.blasts, wrecks: s.wrecks, decals: s.decals.slice(),
    };
  }
  function followThrough(scene, dt) {
    const p = scene.player, speed = Math.hypot(p.vx, p.vy);
    // Integrate a short coast with a bounded stopping distance, including
    // mid-dash kills. Test the whole path past walls on slow frames.
    const drag = Math.exp(-scene.brake * dt), travel = (1 - drag) / scene.brake;
    const steps = Math.ceil(speed * travel / 4);
    for (let i = 0; i < steps; i++) {
      const x = p.x + p.vx * travel / steps, y = p.y + p.vy * travel / steps;
      if (!scene.map.open(x, y, p.r, true)) { p.vx = p.vy = 0; break; }
      p.x = x; p.y = y;
    }
    p.walkPh += 2 * dt + speed * travel / 22;
    p.vx *= drag; p.vy *= drag;
    p.dashT = Math.max(0, p.dashT - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.firedAt -= dt * GrimEngine.HZ;
    scene.rimPulse = Math.max(0, scene.rimPulse - dt * 3);
    for (const t of scene.towers) {
      t.recoil = Math.max(0, t.recoil - dt * 6);
      t.tollAnim = Math.max(0, t.tollAnim - dt * 2.6);
    }
    const friction = Math.exp(-5 * dt);
    for (const d of scene.dyingFx) {
      d.t += dt;
      d.vx *= friction; d.vy *= friction;
      d.x = Math.max(17, Math.min(W - 17, d.x + d.vx * dt));
      d.y = Math.max(17, Math.min(H - 17, d.y + d.vy * dt));
    }
    for (const c of scene.corpses) {
      c.t += dt; c.jerk = Math.max(0, c.jerk - dt * 3.2);
    }
    for (const b of scene.bolts) {
      const step = b.kind === "ember" ? Math.min(dt, b.flight - b.age) : dt;
      b.x += b.vx * step; b.y += b.vy * step; b.age += step;
    }
    for (const b of scene.ebolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.wob += dt * 9;
    }
    for (const z of scene.zaps) z.t += dt;
  }
  function tick(dt, coda) {
    if (coda && !coda.reduced) {
      dt *= .65 + .35 * dSmooth(coda.time / .7);
      followThrough(coda.scene, dt);
    }
    clock += dt; delta = dt; impact.tick(dt);
    shake *= Math.exp(-11 * dt);
    if (shake < 0.3) shake = 0;
    for (const em of embers) {
      em.x += Math.sin(clock + em.ph) * 7 * dt; em.y -= dt * (6 + em.ph);
      if (em.y < -5) em.y = H + 5;
    }
    const drag = Math.exp(-5 * dt);
    for (const d of lastFalls) {
      d.t += dt * (d.boss ? 1.12 : 1.34);
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= drag; d.vy *= drag;
    }
    for (const a of parts) { a.x += a.vx * dt; a.y += a.vy * dt; a.vx *= drag; a.vy *= drag; }
    parts = parts.filter(a => (a.t += dt) < a.life);
    rings = rings.filter(r => (r.t += dt) < r.duration);
    trails = trails.filter(a => (a.t += dt) < 0.23);
  }
  // Source coordinates for the painted eyes, in fractions of the canvas.
  // Light catches the sockets just before a strike, then dies with the body.
  const faces = {
    husk:    ["#ff331a", .474, .168, .036, -.006],
    cultist: ["#ebc4ff", .513, .144, .023, 0],
    thief:   ["#ffbf4c", .505, .134, .02, .005],
    wraith:  ["#c9eaff", .501, .073, .016, 0],
    brute:   ["#ff9b43", .454, .166, .031, -.003],
    plague:  ["#e9d77a", .477, .155, 0, 0],
    abbot:   ["#ff9137", .516, .244, .019, 0],
    vesper:  ["#ff401e", .503, .219, .018, 0],
  };
  function eyes(type, size, bright, twitch, signal) {
    const [base,u,v,sep,slant] = faces[type];
    const ink = signal || base;
    const r = (size > 100 ? 1.76 : sep ? 1.03 : 1.56) * (bright ? 1.37 : 1);
    const x = (u - .5) * size, y = (v - .5) * size;
    glow(x, y, bright || twitch ? 15 : 7, ink + (bright ? "a1" : "61"));
    for (let side = sep ? -1 : 1; side <= 1; side += 2) {
      const px = x + side * sep * size, py = y + side * slant * size;
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * .81, -side * .21, 0, tau); ctx.fill();
      if (bright) {
        ctx.fillStyle = "#fff5c4"; ctx.fillRect(px - .74, py - .64, 1.48, 1.28);
        ctx.fillStyle = ink + "96"; ctx.fillRect(px - 6, py, 12, .69);
      }
    }
  }
  const stature = { husk: 3.61, cultist: 3.97, wraith: 4.21, thief: 4.32, brute: 3.27, plague: 3.58, abbot: 3.96, vesper: 4.08 };
  function scaleOf(e) { return e.r * stature[e.type] * (compact && !e.boss ? 1.07 : 1); }
  function monster(s, e) {
    if (e.dead) return;
    if (e.hiddenNow) {
      glow(e.x, e.y - 2, 18, "#210525bc");
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#ff361b"; ctx.fillRect(e.x + side * 4 - 1.5, e.y - 3, 3, 2);
      }
      return;
    }
    const hero = s.player, ghost = e.type === "wraith" || e.type === "thief", moving = !settings.reduced;
    const wind = e.windT > 0 ? 1 - e.windT / e.windMax : e.volley ? 1 - e.tollCd / e.tollWind :
      e.aimAngle != null ? 1 - e.fireT / .71 : 0;
    const striking = wind > .35 || e.chargeT > 0 || e.atkPop > 0 || e.slamT > .15;
    const sprite = IMG[e.type];
    const twitch = moving && !settings.subdued && e.twitchFx > 0;
    const ph = e.animT * 1.94, spawn = dSmooth((s.tick - e.born) / 13);
    const bob = ghost || e.type === "vesper" ? Math.sin(ph * .78) * 4.4 : Math.abs(Math.sin(ph)) * -2.6;
    const stride = (e.gaitPulse || 0) - .45;
    const recoil = dClamp01(e.flash / .085) ** 1.5;
    const side = e.boss || e.type === "cultist" ? 1 : (e.chargeT > 0 ? Math.cos(e.lane) : hero.x - e.x) < 0 ? -1 : 1;
    const size = scaleOf(e);
    const phase = e.phaseT > 0;
    const impact = moving ? recoil * (e.boss ? 2 : 4) : 0;
    const punch = e.atkPop > 0 ? Math.sin(e.atkPop / .22 * Math.PI) * 5 : 0;
    const tilt = moving ? Math.sin(ph * .5) * .046 + side * (.026 * stride + (e.chargeT > 0 ? .16 : 0)) : 0;
    let x = e.x, y = e.y - e.r * (e.boss ? .31 : .23);
    if (moving) {
      x += Math.cos(e.impactA || 0) * impact + side * punch + (twitch ? Math.sin(e.twitchFx * 84) * 2 : 0);
      y += bob + 9 * (1 - spawn) - stride * 3 + Math.sin(e.impactA || 0) * impact;
    }
    if (e === s.thief) {
      y = Math.max(size*.52+5, Math.min(H-size*.44, y));
      x = Math.max(size*.39, Math.min(W-size*.39, x));
    }
    shadow(e.x, e.y + e.r * 1.23, e.r * 1.29);
    if (e === s.thief) {
      glow(x, y, size * .84, "#7c225cce");
      glow(x, y + 4, size * .49, "#ff90175a");
    }
    if (e.boss || e.elite) {
      const color = e.boss ? "#ff3f3f" : s.diff.vengeance ? "#fd88da" : "#ffd673";
      glow(x, y, size * .81, color + (e.enraged ? "a2" : "4b"));
      ctx.save(); ctx.translate(e.x, e.y + e.r * .92); ctx.scale(1, .43);
      circle(0, 0, e.r * 1.57, color, 2.1, color + "22");
      if (e.boss) circle(0, 0, e.r * 1.82, color + "aa", 1.5);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(side, 1);
    ctx.globalAlpha = phase ? .34 : .56 + .44 * spawn;
    if (moving && spawn < 1) {
      ctx.beginPath(); ctx.rect(-size, size * (.28 - .91 * spawn), size * 2, size * 2); ctx.clip();
    }
    const reach = Math.max(striking ? dSmooth(wind) : 0, e.chargeT > 0 ? .8 : 0,
      e.slamT > 0 ? Math.sin(Math.min(1, e.slamT) * Math.PI) : 0,
      punch * .21, e.type === "husk" && !settings.subdued ? Math.max(0, stride) : 0);
    drawSpr(sprite, 0, 0, size, { walk: moving ? Math.sin(ph + e.wob) : 0,
      lift: moving ? Math.cos(ph + e.wob) : 0, attack: moving ? reach : 0, impulse: moving ? recoil + (twitch ? .23 : 0) : 0,
      flash: recoil * (moving ? .63 : .23) });
    if (e === s.thief) {
      const k = moving ? .5 + .5 * Math.cos(ph * 1.61) : .5;
      glow(0, 1, 12 + k * 9, e.crossed?.size ? "#e14a1599" : "#ffcf53b8");
      if (e.armor) {
        // Two iron shutters close over the light. Keep the gold visible
        // through a slit so it still reads as a lantern at phone size.
        const plate=ctx.createLinearGradient(0,-17,0,18);
        plate.addColorStop(0,"#a8c7e0"); plate.addColorStop(.28,"#414453");
        plate.addColorStop(.71,"#150d1c");plate.addColorStop(1,"#657180");
        ctx.fillStyle=plate;ctx.strokeStyle="#c3d6ec";ctx.lineWidth=1.25;
        for (const side of [-1,1]) {
          ctx.save();ctx.scale(side,1);
          ctx.beginPath();ctx.moveTo(15,-13);ctx.lineTo(4,-18);ctx.lineTo(2,7);
          ctx.lineTo(6,18);ctx.lineTo(14,12);ctx.closePath();ctx.fill();ctx.stroke();
          diamond(9,-7,2,"#dee2db","#373333");
          ctx.restore();
        }
      }
      if (e.stealAt) glow(0, 0, 22 + k * 9, "#ffed6393");
    }
    if (!phase && sprite.width) {
      // A common glint betrays a new order. Restrict it to hunters in
      // plain sight. Never recolor a wind-up, stagger, boss or thief.
      const call = s.hunt?.call;
      const sign = call && s.tick - call.at < 42 && !settings.subdued &&
        !e.boss && e !== s.thief && !e.staggerT && !striking && !wind && e.aimAngle == null &&
        Math.hypot(e.x-hero.x,e.y-hero.y) < 330 && !s.map.blocked(e.x,e.y,hero.x,hero.y)
        ? ["#ffa451","#ff421e","#ade6f1"][call.row] : null;
      eyes(e.type, size, striking || e.enraged || !!sign, twitch, sign);
    }
    ctx.restore();
    if (e.staggerT > .14) {
      diamond(x - 7, y - size * .42, 2.4, "#b0f5ff"); diamond(x, y - size * .45, 3.4, "#fff8c7");
    }
    if (e.aimAngle != null || e.windT > 0) {
      const tint = e.type === "brute" ? "#ff8446" : ghost ? "#c8eaff" : "#e279ff";
      circle(e.x, e.y, e.r + 8, tint, 2.45, null, dClamp01(wind));
    } else if (e.jobAt != null && s.tick - e.jobAt < 48 && !e.staggerT && !e.chargeT) {
      // Copper fangs mark a flanking run. Keep the silhouette separate
      // from health bars, elite diamonds and attack telegraphs.
      ctx.save();
      ctx.translate(e.x, e.y + e.r * .8);
      ctx.globalAlpha = Math.min(1, (48 - (s.tick - e.jobAt)) / 12);
      ctx.lineWidth = 1.6; ctx.strokeStyle = "#1f0907";
      ctx.fillStyle = e.task === "guard" ? "#ffd884" : "#fe9453";
      for (const side of [-1,1]) {
        ctx.save();ctx.scale(side,1);ctx.beginPath();
        ctx.moveTo(3,1);ctx.lineTo(11,2);ctx.lineTo(16,-3);
        ctx.lineTo(12,7);ctx.lineTo(5,12);ctx.lineTo(7,6);
        ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      }
      ctx.restore();
    }
    if (e.burnT > 0) glow(e.x, e.y + e.r, e.r * 1.3, "#ff6102c0");
    if (e.chillT > 0) {
      for (let i = -1; i <= 1; i++) diamond(e.x + e.r * .62 * i, e.y + e.r, 2.5, "#b8eeff", "#478ec9");
    }
    const h = Math.max(e.elite || e.markT > 0 ? 12 : 5, y - size * .54);
    if (e.elite || e.markT > 0) {
      const color = e.markT > 0 ? "#ff783d" : s.diff.vengeance ? "#fd88da" : "#ffd673";
      diamond(e.x, h - 6, 4.3, color, "#21111e");
      for (const sign of [-1, 1]) diamond(e.x + sign * 7, h - 7, 2.2, color);
    }
    if (e === s.thief) {
      const hx = Math.max(32, Math.min(W-32,e.x));
      ctx.fillStyle = "#140804"; ctx.fillRect(hx-30, h-4, 60, 8);
      ctx.fillStyle = "#ffcb63"; ctx.fillRect(hx-28, h-2, 56*Math.max(0,e.hp/e.maxHp), 4);
      diamond(hx-30,h,3,"#ffdf92","#40240c");
      diamond(hx+30,h,3,"#ffdf92","#40240c");
      if(e.armor) {
        ctx.fillStyle="#9dcce8";ctx.fillRect(hx-26,h+4,52,3);
      }
    } else if (e.hp < e.maxHp && !e.boss) {
      const w = 2 * e.r, color = e.elite ? "#ffbc51" : "#fa4b3d";
      ctx.fillStyle = "#12070cea"; ctx.fillRect(e.x - e.r - 1, h - 2, w + 2, 5);
      ctx.fillStyle = color; ctx.fillRect(e.x - e.r, h - 1, w * Math.max(0, e.hp / e.maxHp), 3);
    }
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
    if (o.alpha != null) ctx.globalAlpha *= dClamp01(o.alpha);
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale(o.sx || 1, o.sy || 1);
    const left = -(o.center ?? .5) * s;
    if (img.rig && (o.walk || o.attack || o.impulse)) {
      paint.pose(ctx, img, s, left, o);
      ctx.restore(); return;
    }
    ctx.drawImage(img, left, -s / 2, s, s);
    if (o.flash > 0 && img.flash) {
      ctx.globalAlpha *= dClamp01(o.flash);
      ctx.drawImage(img.flash, left, -s / 2, s, s);
    }
    ctx.restore();
  }
  const shade = surface(120, 60);
  {
    const g = shade.getContext("2d");
    g.translate(60, 30); g.scale(1, .5);
    const falloff = g.createRadialGradient(0, 0, 2, 0, 0, 60);
    falloff.addColorStop(0, "#050204ec"); falloff.addColorStop(.5, "#040104af"); falloff.addColorStop(1, "#04000200");
    g.fillStyle = falloff; g.fillRect(-60, -60, 120, 120);
  }
  function shadow(x, y, r) {
    ctx.drawImage(shade, x - 1.55*r, y - .56*r, r * 3.1, r * 1.12);
  }
  function circle(x, y, r, stroke, width = 1, fill = null, fraction = 1) {
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + tau * fraction);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  // The colors come from fixed palettes. Reusing the same radial sprites
  // avoids building dozens of gradients per frame across a foggy floor.
  const lights = new Map();
  function glow(x, y, r, color) {
    let tile = lights.get(color);
    if (!tile) {
      tile = surface(104);
      const g = tile.getContext("2d"), gradient = g.createRadialGradient(52, 52, 1, 52, 52, 52);
      gradient.addColorStop(0, color); gradient.addColorStop(1, color.slice(0, 7) + "00");
      g.fillStyle = gradient; g.fillRect(0, 0, 104, 104);
      lights.set(color, tile);
    }
    ctx.drawImage(tile, x - r, y - r, r * 2, r * 2);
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
  // A scorched rim inside the actual hazard. The outer hairline and the
  // moving inner edge stay continuous so the player can judge the gap.
  const scorches = new Map();
  function scorch(x, y, r, color) {
    let tile = scorches.get(color);
    if (!tile) {
      tile = surface(256);
      const g = tile.getContext("2d"), rng = G.rng(739);
      g.translate(128,128);
      const hot = g.createRadialGradient(0,0,6,0,0,127);
      hot.addColorStop(0, "#2d0d0b17"); hot.addColorStop(.63, color + "13");
      hot.addColorStop(.91, color + "41"); hot.addColorStop(1, "#15090aab");
      g.fillStyle = hot; g.beginPath(); g.arc(0, 0, 127, 0, tau); g.fill();
      for (let i = 0; i < 119; i++) {
        const start = 126 - 6*rng(), reach = 8 + 38 * rng() ** 3;
        const n = rng() * 15 - 7, scale = 1.5 + 7 * rng();
        g.rotate((.71 + rng() * .57) * tau / 119);
        g.fillStyle = i % 2 ? color + "6a" : "#160708b4";
        g.beginPath(); g.moveTo(start, 0); g.lineTo(start - reach * .35, n * .3);
        g.lineTo(start - reach, n); g.lineTo(start - reach * .42, n * .45 + 1.6);
        g.lineTo(start + .9, scale); g.closePath(); g.fill();
      }
      scorches.set(color, tile);
    }
    ctx.drawImage(tile, x-r, y-r, r*2, r*2);
  }
  function warnings(s) {
    for (const g of s.pending) {
      const k = 1 - g.t / g.delay, r = g.boss ? 35 : 17;
      const color = g.boss ? "#ff8065" : g.type === "thief" ? "#ffdc71" : g.type === "wraith" ? "#a0def5" : "#d26753";
      ctx.save();
      ctx.globalAlpha = 0.52 + k * 0.48;
      const pit = (g.ring || g.elite || g.boss) && !settings.subdued ? IMG.maw : IMG.gate;
      if (pit.width) drawSpr(pit, g.x, g.y, r * (settings.reduced ? 2.38 : 1.41 + 1.43 * k), { rot: .4 * Math.sin(g.x) });
      circle(g.x, g.y, r, color + "86", 1, "#1e090d47");
      circle(g.x, g.y, r - 4, color, 1.9, null, k);
      ctx.restore();
    }
    for (const b of s.blasts) {
      const k = 1 - b.t / b.duration;
      if (b.volley) {
        const echo = b.kind === "echo", tint = echo ? "#fd88da" : "#b9c6ff";
        circle(b.x, b.y, b.r, tint, 2, echo ? "#3c0a2dd9" : "#151331db");
        if (!echo) drawSpr(IMG.sunBell.width ? IMG.sunBell : IMG.bell, b.x, b.y, 49, { rot: settings.reduced ? 0 : Math.sin(k * 13) * .34 });
        circle(b.x, b.y, b.r - 5, "#fff5fe", 3, null, k);
        for (const a of b.volley) line(b, a, echo ? 94 : 154, 2, tint);
        continue;
      }
      const color = b.kind === "plague" ? "#cbd873" : b.kind === "ember" ? "#ef893c" : "#f3543e";
      scorch(b.x, b.y, b.r, color);
      circle(b.x, b.y, b.r, "#180604c4", 4.1);
      circle(b.x, b.y, b.r, color, 1.85);
      circle(b.x, b.y, b.r * k, color, 2.1, color + "19");
      circle(b.x, b.y, b.r - 4, color, 2.65, null, k);
      if (b.kind === "slam") {
        ctx.save(); ctx.translate(b.x,b.y);
        ctx.fillStyle = "#efb58a";
        for (let i = 0; i < 12; i++) {
          ctx.rotate(tau / 12);
          ctx.beginPath(); ctx.moveTo(-2.6, -b.r + 2);
          ctx.lineTo(1, -b.r + (i % 3 ? 8 : 16));
          ctx.lineTo(2.6, -b.r + 2); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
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
      if (e.aimAngle != null) {
        line(e, e.aimAngle, 270, 1.5, "#d791ff");
        if (e.harmony != null) line(e, e.harmony, 270, 1.5, "#d791ff");
      }
      if (e.windT > 0) {
        if (e.type === "brute") line(e, e.lane, 220, 46, "#ff8763");
        else line(e, e.lane, 152, 26, "#abe2ff");
      }
      if (e.volley) for (const a of e.volley) line(e, a, 225, 1, "#f59995");
    }
  }
  // Pausing the spectator reveals the short waypoints of active flankers.
  // These are movement orders, separate from the solid attack warnings.
  function orderArrow(e) {
    const o = e.order, dx = o.x - e.x, dy = o.y - e.y;
    const span = Math.hypot(dx,dy);
    ctx.save();
    ctx.translate(e.x,e.y);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.fillStyle = o.role === "guard" ? "#ffe698" : "#ff984e";
    ctx.setLineDash([6,5]);
    ctx.beginPath();
    ctx.moveTo(Math.min(16,span-15),0);ctx.lineTo(span-7,0);
    ctx.lineWidth = 6;ctx.strokeStyle = "#1e0908";ctx.stroke();
    ctx.lineWidth = 3;ctx.strokeStyle = ctx.fillStyle;ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(span,0);ctx.lineTo(span-16,-9);ctx.lineTo(span-12,0);
    ctx.lineTo(span-16,9);ctx.closePath();
    ctx.lineWidth = 2;ctx.strokeStyle = "#1e0908";ctx.stroke();ctx.fill();
    ctx.restore();
  }
  // A single pinned prediction can be checked against the knight's
  // actual path, including turns made after breaking line of sight.
  function trail(mark) {
    const first = mark.path[0];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first.x,first.y);
    for (const p of mark.path) ctx.lineTo(p.x,p.y);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = 8;ctx.strokeStyle = "#090907ca";ctx.stroke();
    ctx.lineWidth = 3;ctx.strokeStyle = "#9fdfed";ctx.stroke();
    diamond(first.x,first.y,7,"#c4f6ff","#16130f");
    ctx.restore();
  }
  // Only the spectator can ask to see the pack's estimate. This is the
  // actual one-second forecast used for pursuit and expires on lost sight.
  function prediction(p, point) {
    ctx.save();
    const x=point.x,y=point.y;
    ctx.lineWidth=2;
    ctx.strokeStyle="#ffb979";
    ctx.setLineDash([4,7]);
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y);ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(x,y);
    ctx.beginPath();ctx.moveTo(-16,0);ctx.quadraticCurveTo(0,-18,16,0);
    ctx.quadraticCurveTo(0,18,-16,0);ctx.closePath();
    ctx.fillStyle="#250c0aea";ctx.fill();ctx.stroke();
    diamond(0,0,5,"#ffcf8d");
    for(const a of [-1,1]) {
      ctx.beginPath();ctx.moveTo(0,a*11);ctx.lineTo(0,a*17);ctx.stroke();
    }
    ctx.restore();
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
      const r = 2.45 + light * 1.59;
      glow(x, y, r * 2.35, "#ffa444ae");
      ctx.fillStyle = "#ffdf8c"; ctx.beginPath();
      ctx.moveTo(x-r*.49, y+r*.67); ctx.lineTo(x-r*.68, y); ctx.lineTo(x+r*.3, y-r*1.3);
      ctx.lineTo(x+r*.56, y+r*.47); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function coverage(s, t, spot, color) {
    const r = GrimCards.reach(s, {type:t.type,x:spot.x,y:spot.y});
    const aura = s.map.perch(spot.x,spot.y) || t.type === "bell" || t.type === "font";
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
  function siteLabel(txt, x, y, color) {
    // A finger covers both the tile and the line below. Leave room to
    // drag, and keep the whole message on the board at the side gates.
    const size = compact ? 32 : 16;
    ctx.save();
    ctx.font = "700 " + size + "px Source, sans-serif";
    const pad = compact ? 16 : 9;
    const half = Math.min(W / 2 - 6, Math.ceil(ctx.measureText(txt).width / 2) + pad);
    const cx = Math.max(half + 5, Math.min(W - half - 5, x));
    const cy = compact ? (y < 145 ? y + 135 : y - 96) : (y < H - 70 ? y + 54 : y - 49);
    ctx.fillStyle = "#09080af0";
    ctx.fillRect(cx - half, cy - size, 2 * half, size * 1.46);
    ctx.fillStyle = color;
    ctx.fillRect(cx - half, cy - size, compact ? 4 : 2, size * 1.46);
    label(txt, cx, cy, color, size);
    ctx.restore();
  }
  function preview(s, ui, plan) {
    const { mouse, selected, barrier } = ui;
    if (s.phase === "build" && selected) {
      if(s.road)scenery?.advice(ctx,ui.hints,mouse,compact,clock);
      const spot = plan.spot;
      if (spot) {
        const error = s.towerError(selected, spot.x, spot.y);
        const color = error && mouse.inside ? "#ff625b" : GrimCards.inside(s, spot) ? "#ffd389" : "#a4daff";
        coverage(s, selected, spot, color);
        if (mouse.inside) {
          circle(spot.x, spot.y, 26, color, 2, "#00000055");
          drawSprite(IMG[selected.type], spot.x, spot.y, 64, error ? 0.45 : 0.78);
          const buff = s.reward === "blood" && selected.type !== "font" ? WORLD.blood : WORLD.consecration;
          const stats = GrimCards.towerLive(s, {...selected, x:spot.x, y:spot.y});
          const mark = stats.echo ? "Echo · +25%" : plan.seat ? "Perch  ·  " + Math.round(stats.range) + " range" :
            GrimCards.inside(s, spot) ? "Ring  +" + Math.round((buff-1)*100) + "%" :
            Math.round(stats.range) + " range";
          const txt = error || mark + (stats.dmg ? "  ·  " + Math.round(stats.dmg) + " hit" : "  ·  +" + stats.heal.toFixed(1) + " HP/s");
          siteLabel(txt, spot.x, spot.y, color);
        }
      }
    }
    if (barrier && s.phase === "build" && ui.stakes) {
      for (const {x,y} of ui.stakes) {
        circle(x, y, 10, "#4b2607", 3.5, "#21100bdb");
        circle(x, y, 10, "#efaf4f", 1.7);
        diamond(x, y, 6.5, "#ffdc79", "#9f521f");
      }
    }
    if (barrier && mouse.inside) {
      const c = Cathedral.col(mouse.x), r = Cathedral.row(mouse.y);
      const error = s.barrierError(c, r), {wire,reclaim} = plan;
      ctx.fillStyle = reclaim ? "#79daca86" : error ? "#da284974" : wire ? "#9cf5ff66" : "#f3bc5477";
      ctx.fillRect(c*TILE+1, r*TILE+1, TILE-2, TILE-2);
      if (!reclaim) drawSprite(IMG.barricade, c*TILE+20, r*TILE+20, TILE*1.35, 0.8);
      const theft = Procession.intercept(wire, s.forecast.watch);
      const hint = reclaim ? "Reclaim barricade" : error || (theft ? "Chain  ·  intercept thief" :
        wire ? "Chain  ·  slow + " + Procession.damage(s.forecast.night,wire.source) + " damage" : "Barricade only");
      siteLabel(hint, c*TILE+20, r*TILE+20,
        error && !reclaim ? "#ff8c7e" : theft ? "#ffde87" : "#b9f9ff");
    }
    if (s.aim) {
      const { x, y } = s.aim;
      circle(x, y, 18, "#ffe1ab", 1.4); diamond(x, y, 3, "#fff3cc");
    }
  }
  // A raised stone block has the same footprint as its collision tile.
  // Bake masonry, grout and cast shadows. Firelight remains live.
  function masonry(g, x, y) {
    const img = IMG.wall;
    g.fillStyle = "#090808e8"; g.fillRect(x + 1, y + 3, TILE - 2, TILE + 2);
    if (!img.width) {
      g.fillStyle = "#48454b"; g.fillRect(x + 1, y, 38, 40);
      g.strokeStyle = "#978778"; g.strokeRect(x + 4, y + 2, 32, 32); return;
    }
    // Crop in past the frame. Chip each top differently, keeping the
    // load-bearing square and the cross at the center of the grid tile.
    const rng = G.rng(1621 + x * H + y);
    g.save(); g.translate(x + 20, y + 16);
    if (rng() < .5) g.scale(-1, 1);
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      g.lineTo(-19 + rng() * 5, -20);
      for (let a = -13; a <= 15; a += 6) {
        g.lineTo(a, -20 + rng() * 1.1);
        g.lineTo(a + 1.6, -20 + rng() ** 4 * 5);
        g.lineTo(a + 4, -20 + rng());
      }
      g.lineTo(20, -16 - rng() * 3);
      g.rotate(tau / 4);
    }
    g.closePath();
    g.clip();
    const d = img.width * (.07 + .086 * rng());
    g.drawImage(img, d, d, img.width - 2*d, img.height - 2*d, -20, -20, 40, 40);
    const edge = g.createLinearGradient(0, -20, 0, 20);
    edge.addColorStop(0, "#f4cf8a59"); edge.addColorStop(.11, "#ad75381c");
    edge.addColorStop(.61, "#00000003"); edge.addColorStop(1, "#030205ac");
    g.fillStyle = edge; g.fillRect(-20, -20, 40, 40);
    for (let i = 0; i < 31; i++) {
      g.fillStyle = i % 2 ? "#09050998" : "#efce9531";
      g.fillRect(-20 + rng() * 40, -20 + rng() * 40, .3 + rng() * 2.3, .75 + rng());
    }
    g.restore();
  }
  // Cold air lies against the stones. Prepaint the small eddies once
  // and let a thinner layer drift over the same obscured tile.
  const mist = surface(160, 126);
  {
    const g = mist.getContext("2d"), rng = G.rng(762);
    for (let i = 0; i < 45; i++) {
      const x = 80 + (rng() + rng() - 1) * 48, y = 63 + (rng() + rng() - 1) * 39;
      const r = 11 + 27 * rng(), fog = g.createRadialGradient(x, y, 0, x, y, r);
      fog.addColorStop(0, i % 3 ? "#aec1d32d" : "#c3cfe84e"); fog.addColorStop(1, "#899eac00");
      g.fillStyle = fog; g.fillRect(x - r, y - r, 2*r, 2*r);
    }
    for (let i = 0; i < 24; i++) {
      const x = 20 + rng() * 43, y = 44 + rng() * 40;
      g.beginPath(); g.moveTo(x, y);
      g.bezierCurveTo(x+18,y-17,x+64,y+15,x+72,y-13);
      g.quadraticCurveTo(x+58,y+11,x,y);
      g.fillStyle = "#b6cfe910"; g.fill();
    }
  }
  const ground = surface(W, H), marked = surface(W, H);
  let lastMark;
  function knight(s, inFog, cActive, finishing) {
    const p = s.player, dying = s.dying, motion = !settings.reduced;
    const dash = p.dashT > 0, moving = Math.hypot(p.vx, p.vy) > 25;
    const since = s.tick - (p.firedAt ?? -100), shooting = (s.phase === "wave" || finishing) && since >= 0 && since < 6;
    const angle = p.fireAngle || 0, dx = Math.cos(angle), dy = Math.sin(angle);
    if (moving && Math.abs(p.vx) > 30 && (!shooting || since > 4)) facing = Math.sign(p.vx);
    if (shooting && Math.abs(dx) > .19) facing = Math.sign(dx);
    if (dash && Math.abs(p.dashDx) > .1) facing = Math.sign(p.dashDx);
    const size = compact ? 76 : 70, center = .484;
    let x = p.x, y = p.y - 8, walk = 0, attack = 0, impulse = 0, lean = 0;
    const pain = dClamp01(1 - (clock - hurtAt) / .175);
    if (motion) {
      const step = Math.sin(p.walkPh), ringing = dClamp01(1 - (clock - kneltAt) * 2.93);
      if (dash) {
        impulse = finishing ? dSmooth(p.dashT / .11) : 1;
        lean = facing * (.37 + p.dashDy * .24) * impulse;
        y += 4 * impulse;
      } else {
        walk = moving ? step : .08 * Math.sin(clock * 2.8);
        y += moving ? -Math.abs(step) * 2.7 : Math.sin(clock * 3) * .86;
        lean = Math.max(-.095, Math.min(.095, p.vx / 1980)) - facing * (pain * .25 + ringing * .14);
        impulse = pain * -.42;
        attack = -ringing * .75;
        if (shooting) {
          const back = (1 - since / 6) ** 2;
          x -= dx * back * 5; y -= dy * back * 5;
          attack += dy * .88 - back * .72;
        }
      }
    }
    if (dying) {
      const t = dying.t, kneel = dSmooth((t - .28) / .46), fall = dSmooth((t - 1.13) / .68);
      lean = (motion ? Math.sin(t * 35) * .08 * (1 - kneel) : 0) + fall * 1.11 * dying.fallDir;
      x = p.x + fall * 11 * dying.fallDir; y = p.y - 8 + kneel * 6 + fall * 10;
      walk = 0; attack = motion ? kneel : 0; impulse = motion ? kneel * .58 : 0;
      impact.pool(p.x, p.y + 18, 44 * dSmooth((t - .8) / 2.1), .84);
    } else {
      if (motion) for (const a of trails) {
        const v = 1 - a.t / .23;
        drawSpr(IMG.hero, a.x, a.y - 5, size,
          { sx: facing, rot: facing * .36, alpha: v * .19, center, flash: .39 });
      }
      // A slim rim and the split arrow keep the dark helmet visible
      // when the circle fills up. The rim also counts down the dodge.
      glow(p.x, p.y - 5, 52, cActive ? "#da862f82" : "#ffcb8136");
      circle(p.x, p.y, 26, "#100b08ec", 4, "#1409076e");
      circle(p.x, p.y, 26, dash ? "#fffbe6" : cActive ? "#ffc568" : "#edd6a9", 2.1,
        null, 1 - p.dashCd / p.dashDelay);
      if (p.shieldMax && p.shieldCd <= 0) circle(p.x, p.y, 31, "#acf0ffce", 1.75, "#4cbaff1e");
      if (s.knell.charge === G.KNELL.cost) {
        const beat = motion ? Math.exp(-(s.tick % G.BEAT) * .18) : 0;
        for (let i = -1; i <= 1; i++) {
          const px = p.x + 6 * i, py = p.y + 34;
          ctx.fillStyle = "#230f06"; ctx.fillRect(px - 2, py - 1, 5, 8);
          ctx.fillStyle = "#ffdc90"; ctx.fillRect(px - 1, py, 2.65, 5 + (1 - Math.abs(i)) * 1.5 + beat);
        }
      }
    }
    shadow(p.x, p.y + 21, 25);
    drawSpr(IMG.hero, x, y, size, { sx: facing, rot: lean, center, walk, attack, impulse,
      lift: motion && moving && !dash && !dying ? Math.cos(p.walkPh) : 0,
      alpha: (p.invuln > 0 && !dying ? .9 : 1) * (inFog ? .72 : 1),
      flash: dash ? .29 * (finishing ? impulse : 1) : pain * (motion ? .57 : .2) });
    if (!dying) {
      // A fixed chevron always points to the center of the collision disk.
      const yy = Math.max(3, p.y - (compact ? 59 : 55)) + (motion ? 2 * Math.sin(clock * 3) : 0);
      ctx.fillStyle = "#fff2ba"; ctx.strokeStyle = "#1c1005"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x-10, yy); ctx.lineTo(p.x, yy+10); ctx.lineTo(p.x+10, yy);
      ctx.lineTo(p.x, yy+3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#060508e3"; ctx.fillRect(p.x - 21, p.y + 26, 42, 6);
      ctx.fillStyle = p.hp / p.maxHp < .3 ? "#ff513e" : "#bcd9a0";
      ctx.fillRect(p.x - 20, p.y + 27, 40 * Math.max(0, p.hp / p.maxHp), 4);
    }
    return { _px: x, _py: y };
  }

  function floor(map, decals) {
    if (groundMap !== map) {
      lastMark = null;
      const g = ground.getContext("2d", { alpha: false });
      g.setTransform(cv.width/W,0,0,cv.height/H,0,0);
      g.fillStyle = "#141619"; g.fillRect(0, 0, W, H);
      if (!scenery?.plate(g,map) && IMG.arena.naturalWidth) {
        g.drawImage(IMG.arena, 0, 0, W, H);
        g.fillStyle = "#08050523"; g.fillRect(0, 0, W, H);
      }
      const walls = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        if (map.tile(c, r) !== "#") continue;
        const x = c * TILE, y = r * TILE;
        const xOff = x > W / 2 ? -4 : 4, yOff = y > H / 2 ? -3 : 5;
        const shade = g.createRadialGradient(x + 20 + xOff, y + 20 + yOff, 16, x + 20, y + 18, 47);
        shade.addColorStop(0, "#000000e5"); shade.addColorStop(1, "#0000");
        g.fillStyle = shade; g.fillRect(x - 28, y - 30, 96, 96);
        walls.push([x, y]);
      }
      const covered = scenery?.frieze(g, map);
      for (const [x, y] of walls) {
        if (covered?.has(x / TILE + COLS * y / TILE)) continue;
        masonry(g, x, y);
        if (!scenery?.crown(g, map, x, y)) crossing.stone(g, map, x, y);
      }
      crossing.architecture(g, map);
      for (const b of map.fires) {
        const light = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, 139);
        light.addColorStop(0, "#ff9b242e"); light.addColorStop(.37, "#fe721615"); light.addColorStop(1, "#c63d0000");
        g.fillStyle = light; g.fillRect(b.x - 139, b.y - 139, 278, 278);
      }
      groundMap = map;
    }
    // The floor changes only on a fall. Keep up to 110 stains on one
    // opaque layer. A new final entry also detects the rolling array at cap.
    if (!decals.length || settings.subdued) { ctx.drawImage(ground, 0, 0, W, H); return; }
    if (lastMark !== decals[decals.length - 1]) {
      const g = marked.getContext("2d", { alpha: false });
      g.setTransform(cv.width/W,0,0,cv.height/H,0,0);
      g.drawImage(ground, 0, 0, W, H);
      impact.floor(decals, g);
      lastMark = decals[decals.length - 1];
    }
    ctx.drawImage(marked, 0, 0, W, H);
  }
  function fire(b, hot, time) {
    const t = settings.reduced ? 1 : time, r = WORLD.brazierR;
    ctx.save(); ctx.translate(b.x, b.y);
    const beat = hot ? .95 : .67, wind = Math.sin(t * 5.2 + b.x);
    glow(0, -7, r, hot ? "#ff8a216e" : "#ff662231");
    if (hot) circle(0, 0, r, "#f4904593", 1.5);
    if (IMG.brazier.width) drawSprite(IMG.brazier, 0, -4, 54, 1);
    glow(0, -4, beat * (35 + 6 * wind), hot ? "#ffbb52e8" : "#ff951e60");
    for (let i = 0; i < 9; i++) {
      const k = (t * .84 + i * .37) % 1;
      const x = 11 * Math.sin(i * 1.22 + t * 1.6) + 5 * k;
      ctx.fillStyle = i % 2 ? "#ffb353" : "#ffe9a0";
      ctx.globalAlpha = 1 - k; ctx.fillRect(x, -11 - k * (26 + i * 3), 1.42, 3 - k);
    }
    ctx.restore();
  }
  // Cut the missile silhouettes once. A bright quarrel is friendly. The
  // slit pupil of an incoming spell stays dead center on its hit circle.
  const missiles = new Map();
  const ink = { bolt: "#f7ac56", return: "#7eeee2", spike: "#eddbb3", frost: "#a9dbff",
    ember: "#ff6d1e", echo: "#ea4172", hex: "#cb7bfb", toll: "#a18afb" };
  function missile(kind) {
    if (missiles.has(kind)) return missiles.get(kind);
    const tile = surface(152, 100), g = tile.getContext("2d");
    const col = ink[kind], bad = ["echo","hex","toll"].includes(kind);
    g.scale(2, 2); g.translate(50, 25);
    function shape(fill, outline, path, width = 1.5) {
      const p = new Path2D(path);
      if (outline) { g.lineWidth = width; g.strokeStyle = outline; g.stroke(p); }
      g.fillStyle = fill; g.fill(p);
    }
    const hot = g.createRadialGradient(0, 0, 1, 0, 0, 22);
    hot.addColorStop(0, col + (bad ? "e5" : "ac")); hot.addColorStop(1, col + "00");
    g.fillStyle = hot; g.fillRect(-22, -22, 44, 44);
    const tail = g.createLinearGradient(-44, 0, 1, 0);
    tail.addColorStop(0, col + "00"); tail.addColorStop(1, col + "ce");
    if (bad) {
      // A moving, bloodshot eye. The white and slit surround the exact
      // collision point. Even a muted display distinguishes it from ash.
      shape(tail, null, "M3 -7Q-11 -8 -26 -4L-18 -3L-49 3L-20 2L-29 8L-7 4L0 8Z");
      shape("#180812", "#0a0409", "M-20 -5L-10 -4Q-2 -14 6 -6L11 1L6 1Q4 9 -7 6L-22 8L-12 3Z");
      shape(col, null, "M-16 -1Q-3 -13 6 -5L8 2Q2 9 -7 5L-14 6L-8 3Z");
      shape("#fff0d5", null, "M-8 0Q-1 -9 6 -2L7 1Q2 7 -4 4Z");
      shape("#1c0316", null, "M0 -5Q5 -1 0 5Q-4 1 0 -5");
      g.fillStyle = "#fff"; g.fillRect(-1.5, -2.5, 1.3, 1.3);
      g.strokeStyle = col; g.lineWidth = .83; g.beginPath();
      g.moveTo(5, -6); g.quadraticCurveTo(0, -11, -17, -8);
      g.moveTo(6, 3); g.lineTo(-7, 8); g.stroke();
    } else if (kind === "ember") {
      shape(tail, null, "M5 0L-2 -6L-26 -8L-19 -3L-47 2L-16 4L-28 11L-4 6Z");
      shape("#ac2610", "#ff822a", "M6 0L3 -5L-7 -7L-5 -4L-16 1L-7 2L-10 7L1 5Z");
      shape("#ffda75", null, "M4 0L0 -4L-2 -1L-11 1L-1 3Z");
    } else {
      const heavy = kind === "return" || kind === "spike";
      shape(tail, null, "M1 -3L-45 -.5L-34 2L2 3Z");
      shape("#392219", "#130c08", "M5 0L-15 -1.1L-22 -3L-19 0L-23 3L-16 1Z", 1.1);
      shape(col, null, "M6 -.5L-18 -.8L-22 -2.5L-19 .5L-13 1Z");
      shape(col, "#37150b", heavy ? "M8 0L-4 -5.7L-3 -2L-8 0L-4 4.6Z" : "M8 0L-3 -3.6L-2 -1L-7 0L-3 3Z", 1);
      shape("#fff8da", null, "M8 0L-2 -2L-1 -.8L-18 0L-1 .7Z");
      if (kind === "return" || kind === "frost") shape(col, null, "M-5 0L-13 -5L-10 0L-13 4Z");
    }
    missiles.set(kind, tile);
    return tile;
  }
  // Small broken coals share one baked light. The fleck at their center
  // stays bright at phone scale, while the halo stays below enemy shots.
  const coal = surface(72);
  {
    const g = coal.getContext("2d");
    g.translate(36, 36);
    const hot = g.createRadialGradient(0, 0, 1, 0, 0, 36);
    hot.addColorStop(0, "#ff8c20dd"); hot.addColorStop(.41, "#df440555"); hot.addColorStop(1, "#8e110000");
    g.fillStyle = hot; g.fillRect(-36, -36, 72, 72);
    g.fillStyle = "#7d2909"; g.strokeStyle = "#ec5717"; g.lineWidth = 2.2;
    const chip = new Path2D("M-7 1L-5 -6L2 -9L7 -2L5 6L-2 9Z");
    g.fill(chip); g.stroke(chip);
    g.fillStyle = "#ffa33c"; g.fill(new Path2D("M-6 1L0 -7L6 -2L1 6L-5 3Z"));
    g.fillStyle = "#ffe8a0"; g.fill(new Path2D("M-5 -1L0 -6L3 -2L-3 2Z"));
    g.fillStyle = "#ff992e"; g.fillRect(-9, -14, 2, 4); g.fillRect(9, 4, 2.5, 2);
  }
  // Lift the last drops from their actual tiles. Sample the same short
  // arc for the coal and its tail, independent of the display frame rate.
  function gather(player, { time, coals }) {
    ctx.save();
    let light = 0;
    for (const a of coals) {
      const step = (time - a.start) / (a.end - a.start);
      if (step <= 0) continue; // Still on the floor, underneath the cast.
      if (step >= 1) {
        light += dClamp01(1 - (time - a.end) / .26);
        continue;
      }
      const u = dSmooth(step), tail = dSmooth(step - .09);
      const dx = player.x - a.x, dy = player.y - a.y;
      const bend = Math.min(56, Math.hypot(dx, dy) * .18, (a.y + player.y) * .18);
      const x = a.x + dx * u, y = a.y + dy * u - 4 * bend * u * (1 - u);
      ctx.globalAlpha = dClamp01(1 - (u - .87) / .13);
      if (u > 0) {
        ctx.beginPath();
        ctx.moveTo(a.x + dx * tail, a.y + dy * tail - 4 * bend * tail * (1 - tail));
        ctx.lineTo(x, y);
        ctx.lineWidth = 4; ctx.strokeStyle = "#ff8a325c"; ctx.stroke();
        ctx.lineWidth = 1.6; ctx.strokeStyle = "#ffdb86da"; ctx.stroke();
      }
      const r = (a.value > 1 ? 18 : 12.6) + 1.4 * Math.sin(a.t) + 6 * Math.sin(Math.PI * u);
      ctx.drawImage(coal, x - r, y - r, r * 2, r * 2);
    }
    if (light) {
      ctx.globalAlpha = Math.min(1, light);
      glow(player.x, player.y, 68, "#ffb13091");
      circle(player.x, player.y, 29, "#ffe19cd1", 2);
    }
    ctx.restore();
  }
  function projectile(b, hostile) {
    const arc = b.kind === "ember" ? 40 * Math.sin(Math.PI * b.age / b.flight) : 0;
    ctx.save();
    ctx.translate(b.x, b.y - arc); ctx.rotate(Math.atan2(b.vy, b.vx));
    const scale = compact ? (hostile ? 1.2 : 1.1) : 1;
    ctx.scale(scale, scale);
    if (hostile && !settings.reduced) {
      const curve = Math.sin(b.wob) * 5;
      ctx.beginPath(); ctx.moveTo(-4,-2);
      ctx.bezierCurveTo(-17, -4 + curve, -21, -curve, -37, curve * .64);
      ctx.bezierCurveTo(-24, 4 - curve, -19, curve, -4, 3);
      ctx.fillStyle = ink[b.kind] + "71"; ctx.fill();
    }
    ctx.drawImage(missile(b.kind), -50, -25, 76, 50);
    ctx.restore();
  }
  function render(s, ui, coda) {
    if (coda) s = { ...s, ...coda.scene, shards: coda.coals };
    const fading = coda ? 1 - dSmooth(coda.time / .52) : 1;
    const { player, enemies, towers, bolts, ebolts, phase: state, shards, zones, wrecks, decals,
      corpses, dyingFx, dying, zaps, radius: circleRNow, rimPulse, wave, kills } = s;
    const { grid, barriers, fog: inFogAt } = s.map;
    const inCircle = (x, y) => GrimCards.inside(s, { x, y });
    const now = clock * 1000;
    const width = ui.nativeSize && (state !== "build" || coda) ? W : pixels;
    if (cv.width !== width) {
      for (const layer of [cv,ground,marked]) {
        layer.width = width; layer.height = width * H / W;
      }
      groundMap = null;
    }
    ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0);
    ctx.save();
    ctx.fillStyle = "#08080a"; ctx.fillRect(0, 0, W, H);
    if (shake > 0 && !settings.reduced) ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
    impact.camera(s, delta);
    floor(s.map, decals);
    if (s.road) scenery?.animation(ctx, s, clock);
    impact.apparition(s);
    for (const block of s.map.blocks.values()) {
      if (block.kind !== "rubble") continue;
      const x = block.c * TILE, y = block.r * TILE;
      shadow(x + 20, y + 34, 19);
      drawSpr(IMG.rubble, x + 20, y + 20, TILE * 1.26,
        { sx: block.c % 2 ? 1 : -1, rot: .23 * Math.sin(x+y), alpha: .55 + .45 * block.hp / G.TERRAIN.rubbleHp });
    }
    if (!settings.reduced && !s.road) for (const em of embers) {
      ctx.globalAlpha = .36 + Math.sin(clock * 2.3 + em.ph) * .21;
      ctx.fillStyle = "#ec8f45"; ctx.fillRect(em.x, em.y, 1.32, 2.66);
      ctx.fillStyle = "#b33611"; ctx.fillRect(em.x - .58, em.y + 2.1, 1, 1.7);
    }
    ctx.globalAlpha = 1;
    // Twelve notches mark the exact buff radius. Three stones answer on
    // each beat of the bar. Keep their glow below the red warning layer.
    const cActive = inCircle(player.x, player.y), placing = state === "build" && ui.selected;
    const radius = circleRNow, cw = s.map.circle.x, ch = s.map.circle.y;
    const combat = state === "wave", lit = placing || !combat || cActive;
    const beat = Math.floor(s.tick / G.BEAT) % 4;
    const accent = combat && !settings.reduced ? Math.exp(-(s.tick % G.BEAT) * .15) : 0;
    circle(cw, ch, radius, "#090605c1", 4, placing ? "#ffd27616" : lit ? "#ffc04b09" : "#cd973705");
    circle(cw, ch, radius, placing ? "#ffda88e9" : lit ? "#dcad69ae" : "#ddad746e", placing ? 2.5 : 1.6);
    circle(cw, ch, radius - 5, lit ? "#d2964954" : "#d2964938", .9);
    ctx.save(); ctx.translate(cw, ch);
    for (let i = 0; i < 12; i++) {
      const hit = i % 4 === beat ? accent : 0;
      ctx.globalAlpha = (lit ? .53 : .32) + hit * .42;
      ctx.strokeStyle = "#ffcb77"; ctx.lineWidth = 1.6 + hit * 1.24;
      ctx.beginPath(); ctx.arc(0, 0, radius, -Math.PI/2 - .13, -Math.PI/2 + .13); ctx.stroke();
      ctx.lineWidth = 1.35 + hit; ctx.beginPath();
      ctx.moveTo(0, -radius - (i % 3 ? 3 : 6));
      ctx.lineTo(0, -radius + (i % 3 ? 5 : 9) + hit * 5); ctx.stroke();
      if (hit > .15) glow(0, -radius, 7 + hit * 4, "#ffc47896");
      ctx.rotate(tau / 12);
    }
    ctx.restore();
    if (rimPulse > 0) {
      ctx.globalAlpha = rimPulse * .66;
      circle(cw, ch, radius + 3, "#ff7151", 3);
      ctx.globalAlpha = 1;
    }
    for (const [index,bz] of s.map.fires.entries()) {
      if (!s.lights[index]) {
        glow(bz.x,bz.y,89,"#00010aff");
        glow(bz.x,bz.y,54,"#000007ff");
        if (IMG.skull.width) drawSprite(IMG.skull,bz.x,bz.y,44,.87);
        ctx.globalAlpha=.32; ctx.drawImage(mist,bz.x-36,bz.y-51,72,63); ctx.globalAlpha=1;
        continue;
      }
      const hot = state === "wave" && enemies.some(e => Math.hypot(e.x - bz.x, e.y - bz.y) < WORLD.brazierR + 6);
      fire(bz, hot, clock);
    }
    // burn zones
    for (const z of zones) {
      const fl = fading * (0.8 + Math.sin(now / 70 + z.x) * 0.2);
      ctx.fillStyle = `rgba(255,110,30,${0.22 * fl})`; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(255,190,60,${0.16 * fl})`; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * 0.55, 0, 6.283); ctx.fill();
    }
    // Ground fog pools around chunks of stone. The brightest core marks
    // the hidden tile, with a softer veil over the surrounding floor.
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (grid[r][c] !== "f") continue;
      const x = c * TILE + 20, y = r * TILE + 20;
      if (s.road && scenery) {
        const inside = Math.abs(player.x-x)<20 && Math.abs(player.y-y)<20 && inFogAt(player.x,player.y);
        scenery.mist(ctx,x,y,clock,inside);
        continue;
      }
      const t = settings.reduced ? 0 : clock * .54;
      ctx.globalAlpha = .58;
      ctx.drawImage(mist, x - 51, y - 40, 102, 80);
      ctx.globalAlpha = .32;
      ctx.drawImage(mist, x - 59 + 15 * Math.sin(c + t), y - 39 + 11 * Math.cos(r + t), 118, 78);
      ctx.globalAlpha = 1;
    }
    const plan = crossing.layer(s, ui, clock, compact);
    if (combat && s.road) scenery?.binding(ctx,s,clock,false,compact);
    if (combat) crossing.funeral(s, compact);
    for (const a of shards) {
      if (coda && (coda.reduced ? coda.announced : coda.time > a.start)) continue;
      ctx.globalAlpha = Math.min(1, 24 - a.age) * (coda?.reduced ? fading : 1);
      const r = (a.value > 1 ? 18 : 12.6) + (settings.reduced ? 0 : 1.4 * Math.sin(a.t));
      ctx.drawImage(coal, a.x - r, a.y - r, r * 2, r * 2);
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
    for (const d of lastFalls.length ? lastFalls : dyingFx) {
      const dur = d.dur, t = coda?.reduced ? dur : d.t;
      const jerkK = !settings.reduced && t < 0.1 ? 1 - t / 0.1 : 0;
      const jx = d.x + d.kbx * 5 * jerkK, jy = d.y + d.kby * 5 * jerkK;
      const spasm = !settings.reduced && !settings.subdued && t > 0.08 && t < 0.45 ? 1 - t / 0.45 : 0;
      const rotJ = Math.sin(t * 55) * 0.16 * spasm, xJ = Math.sin(t * 61) * 1.8 * spasm;
      const k = dSmooth((t - 0.35) / Math.max(0.05, dur - 0.35));
      const sy = 1 - 0.42 * k, rot = d.fallSide * 1.35 * Math.pow(k, 1.3) + rotJ, sinkY = 7 * k, sc = scaleOf(d);
      const poolK = 0.3 + 0.7 * Math.min(1, t / (dur * 0.8));
      impact.pool(jx, jy + sc * .28, sc * .53 * poolK, .8, d);
      shadow(jx, jy + sc * 0.42, sc * 0.5);
      let al = 0.98; if (d.type === "wraith") al *= 1 - 0.45 * k;
      al *= 1 - (lastFalls.length ? 0.9 : 0.42) * k;
      drawSpr(IMG[d.type], jx + xJ, jy + sinkY, sc, { rot, alpha: al, sy, sx: 1 + (1 - sy) * 0.35 });
      if (k < .57) {
        ctx.save(); ctx.translate(jx + xJ, jy + sinkY); ctx.rotate(rot); ctx.scale(1, sy);
        ctx.globalAlpha = 1 - k / .57; eyes(d.type, sc, false, false); ctx.restore();
      }
    }
    for (const c of corpses) {
      const jerk = settings.reduced || settings.subdued ? 0 : c.jerk || 0;
      const rot = (c.rotZ ?? c.dir * 1.45) + (settings.reduced ? 0 : c.spin || 0) + jerk * .1 * c.dir;
      const sink = c.t > 3.6 ? (c.t - 3.6) * 6 : 0;
      const al = 0.58 * dClamp01(4 - c.t);
      const csy = c.sy || 1;
      impact.pool(c.x, c.y + c.s * .25, c.s * .56, .61, c);
      shadow(c.x, c.y + c.s * 0.42, c.s * 0.5);
      const sc = c.s / 3.4 * stature[c.type] * (compact && c.s < 100 ? 1.07 : 1);
      drawSpr(IMG[c.type], c.x, c.y + sink - jerk * 2, sc * 0.97, { rot, alpha: al, sy: csy, sx: 1 + (1 - csy) * 0.35 });
    }
    for (const t of towers) {
      const gold = inCircle(t.x, t.y);
      if (t.type === "font") circle(t.x, t.y, GrimCards.reach(s,t), "#f6585f50", 1, "#ee30320e");
      if (gold) circle(t.x, t.y, 26, "#ffc46b93", 1.5, "#b9661721");
      if (ui.selected === t) circle(t.x, t.y, 32, "#ffdb93", 2);
      const rec = settings.reduced ? 0 : t.recoil * 4, x = t.x - Math.cos(t.faceA) * rec, y = t.y - Math.sin(t.faceA) * rec;
      const swing = !settings.reduced && t.type === "bell" ? Math.sin(clock * 3) * 0.04 + Math.sin(t.tollAnim * 9) * 0.13 * t.tollAnim : 0;
      const fl = !settings.reduced && t.type === "pyre" ? 1 + Math.sin(clock * 11 + t.x) * 0.04 : 1;
      shadow(t.x, t.y + 19, 24);
      const perched=GrimCards.high(s,t);
      if (perched) glow(x,y-18,43,"#85cdff66");
      drawSpr(IMG[t.type], x, y - (perched ? 11 : 4), 74, { rot: swing, sx: fl, sy: 1 / fl });
      diamond(t.x, t.y + 29, 8, "#0e0d0a", G.RARITIES[t.rarityIdx].color);
      label(t.level, t.x, t.y + 33, gold ? "#ffe2a1" : "#ddd5c6", 13);
    }
    grasp.draw(s);
    if (combat) warnings(s);
    else if (coda && fading > 0) {
      ctx.save(); ctx.globalAlpha = fading; warnings(s); ctx.restore();
    }
    if (combat && s.beacon) {
      const b = s.beacon;
      sparkPath(b);
      const pulse = settings.reduced ? 0 : Math.sin(clock * 6);
      glow(b.x, b.y, 74 + pulse * 6, "#ffb2219f");
      circle(b.x, b.y, 52, "#e28f46", 1.4);
      circle(b.x, b.y, 52, "#fff1b3", 4, null, b.t / WORLD.beaconSeconds);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + (settings.reduced ? 0 : clock);
        diamond(b.x + Math.cos(a) * 52, b.y + Math.sin(a) * 52, 3, "#fff1ac");
      }
      const y = b.y - 13 + pulse * 3;
      glow(b.x, y, 42, "#ffc330bf");
      if (IMG.flame.width) drawSprite(IMG.flame, b.x, b.y - 5, 71, 1);
      else diamond(b.x, y, 14, "#ef9f2a", "#ffce50");
      label("+" + WORLD.beaconAsh + "  ·  " + Math.ceil(b.t) + "s", b.x, b.y + 34, "#fff5aa", 19);
    }
    for (const r of rings) {
      const k = r.t / r.duration;
      ctx.globalAlpha = (1 - k) * .81;
      const distance = settings.reduced ? r.r : r.r * (1 - (1 - k) ** 2);
      circle(r.x, r.y, distance, r.color, 1 + 1.45 * (1 - k));
    }
    ctx.globalAlpha = 1;
    for (const e of enemies) if (e !== s.thief) monster(s, e);
    if (s.thief) monster(s,s.thief);
    if (ui.orders) for (const e of ui.orders) orderArrow(e);
    if (ui.casting) {
      // The paused spectator can pick out a cultist's two fixed rays
      // among other warnings. Never draw the mark for a hidden caster.
      const e = ui.casting;
      ctx.save();ctx.translate(e.x,e.y);ctx.beginPath();
      for (let i=0;i<4;i++) {
        const a=i*Math.PI/2;
        ctx.moveTo(30*Math.cos(a-.51),30*Math.sin(a-.51));
        ctx.arc(0,0,30,a-.51,a+.51);
        ctx.moveTo(30*Math.cos(a),30*Math.sin(a));ctx.lineTo(37*Math.cos(a),37*Math.sin(a));
      }
      ctx.lineWidth=7;ctx.strokeStyle="#120804db";ctx.stroke();
      ctx.lineWidth=3.5;ctx.strokeStyle="#ffcf7f";ctx.stroke();
      ctx.restore();
    }
    if (ui.pin) trail(ui.pin);
    else if (ui.scout && s.phase==="wave" && s.hunt?.forecast) prediction(player,s.hunt.forecast);
    impact.trails(s, trails);
    const D = knight(s, inFogAt(player.x, player.y), cActive, !!coda);
    if (state === "wave" && ui.step) RoadSteps.draw(ctx, player, ui.step, compact);
    if (fading > 0) {
      ctx.globalAlpha = fading;
      for (const b of bolts) projectile(b, false);
      for (const b of ebolts) projectile(b, true);
      ctx.globalAlpha = 1;
    }
    // lightning
    for (const z of zaps) {
      if (z.t >= z.ttl) continue;
      ctx.strokeStyle = `rgba(255,233,168,${fading * (1 - z.t / z.ttl)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
      const mx = (z.x1 + z.x2) / 2 + (settings.reduced ? 0 : Math.random() * 18 - 9);
      const my = (z.y1 + z.y2) / 2 + (settings.reduced ? 0 : Math.random() * 18 - 9);
      ctx.lineTo(mx, my); ctx.lineTo(z.x2, z.y2); ctx.stroke();
    }
    // particles & texts
    for (const p of parts) {
      const life = 1 - p.t / p.life;
      ctx.globalAlpha = life;
      ctx.fillStyle = settings.subdued && p.color === "#c93b2e" ? "#ce9753" : p.color;
      // Fragments follow their impulse and taper off in flight.
      const dx = p.vx * .04, dy = p.vy * .04;
      ctx.beginPath();
      ctx.moveTo(p.x + dx, p.y + dy);
      ctx.lineTo(p.x - p.size * .47, p.y + p.size * .35);
      ctx.lineTo(p.x - dx * .49, p.y - dy * .36);
      ctx.lineTo(p.x + p.size * .48, p.y - p.size * .28); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    impact.strikes(s); impact.letter();
    if (coda && !coda.reduced) gather(player, coda);
    if (combat && s.road) scenery?.binding(ctx,s,clock,true,compact);
    if (combat) crossing.drain(s,compact);
    preview(s, ui, plan);
    if (ui.pin) prediction(player,ui.pin.point);
    ctx.restore();
    impact.veil(s, coda ? fading : 0);
    if (state === "dying" && dying) {
      const t = dying.t, cx = D._px, cy = D._py;
      // Let the last movement of the enemies recede behind the wisp.
      ctx.fillStyle = "rgba(4,0,8," + .42 * dSmooth(t / 2.1) + ")";
      ctx.fillRect(0, 0, W, H);
      const inner = 720 - 590 * dSmooth(t / 3.6);
      const vg2 = ctx.createRadialGradient(cx, cy, Math.max(60, inner), cx, cy, Math.max(60, inner) + 400);
      vg2.addColorStop(0, "rgba(2,0,2,0)"); vg2.addColorStop(1, `rgba(2,0,2,${0.97 * Math.min(1, 0.2 + t / 3.4)})`);
      ctx.fillStyle = vg2; ctx.fillRect(0, 0, W, H);
      const bh = Math.max(0, Math.min(48, cy - 38, H - cy - 38)) * dSmooth(t / 1.4);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
      grasp.snatch(cx, cy, dying);
      if (!settings.subdued) for (const de of deathEyes) {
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
  return { reset, settle, event, afterHit, prepare, tick, render, scenery };
};
