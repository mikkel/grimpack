/* Canvas, lighting and effects. The renderer never consumes game randomness. */
window.GrimArena = function (cv, settings, retryArt, onCastReady) {
  "use strict";
  const G = window.GRIM, { WORLD, TILE, COLS, ROWS } = G, { w: W, h: H } = WORLD;
  const ctx = cv.getContext("2d", { alpha: false });
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const IMG = {}, tau = Math.PI * 2;
  let groundMap = null, compact = false;
  if (window.ResizeObserver) new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    compact = width > 0 && width < 570;
  }).observe(cv);
  const dClamp01 = v => Math.max(0, Math.min(1, v));
  const dSmooth = v => { v = dClamp01(v); return v * v * (3 - 2 * v); };
  // Atlas cells are normalized to a square. Decode and light them once,
  // including an ivory hit silhouette. No pixel readback (also works off disk).
  function surface(w, h = w) {
    const tile = document.createElement("canvas");
    tile.width = w; tile.height = h;
    return tile;
  }
  // The base cast, walls and towers must be recognizable before the
  // extra poses and portraits start taking up download slots.
  let deferredArt = [];
  function image(file, onload, high = false) {
    const i = new Image();
    if (high) i.fetchPriority = "high";
    i.onerror = retryArt;
    i.onload = () => onload(i);
    if (high || !deferredArt) i.src = file;
    else deferredArt.push(() => { i.src = file; });
    return i;
  }
  const cast = ["hero", "husk", "cultist", "wraith", "brute", "plague", "abbot", "vesper"];
  const poses = ["stride1", "stride2", "stride3", "stride4", "fire", "lunge", "invoke", "kneel"];
  function atlas(file, names, high = false) {
    for (const name of names) if (!IMG[name]) IMG[name] = { alt: name, width: 0 };
    return image("assets/choir/" + file + ".webp", i => {
      const w = i.naturalWidth / 4, h = i.naturalHeight / 2;
      for (const [n, id] of names.entries()) {
        const hero = id === "hero" || poses.includes(id);
        const boss = id.includes("abbot") || id.includes("vesper");
        const size = boss ? 260 : hero ? 160 : 132;
        const sprite = surface(size), g = sprite.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.filter = "brightness(" + (hero ? 1.28 : G.TOWERS[id] ? 1.06 : 1.13) + ")";
        if (hero) { g.shadowColor = "#ffdda6cc"; g.shadowBlur = 4; }
        g.drawImage(i, n % 4 * w + 1, Math.floor(n / 4) * h + 1, w - 2, h - 2, 0, 0, size, size);
        const flash = sprite.flash = surface(size), f = flash.getContext("2d");
        f.drawImage(sprite, 0, 0); f.globalCompositeOperation = "source-in";
        f.fillStyle = hero ? "#ffdf9f" : "#fff4e8"; f.fillRect(0, 0, size, size);
        IMG[id] = sprite;
      }
      if (file === "crypt") groundMap = null;
    }, high);
  }
  IMG.arena = image("assets/choir/nave.webp", () => { groundMap = null; }, true);
  atlas("crypt", ["slate", "tomb", "votive", "brazier", "flame", "gate", "maw", "sunBell"], true);
  const actors = atlas("congregation", cast, true);
  atlas("reliquary", ["spire", "bell", "pyre", "frost", "gallows", "font", "barricade", "rubble"], true);
  // Even a hung request must let the rest of the game load. The
  // renderer uses the same fallback markers while a retry is in flight.
  function loadExtras() {
    if (!deferredArt) return;
    clearTimeout(deadline);
    onCastReady?.();
    for (const start of deferredArt) start();
    deferredArt = null;
  }
  const deadline = setTimeout(loadExtras, 4000);
  actors.addEventListener("load", loadExtras, { once: true });
  actors.addEventListener("error", loadExtras, { once: true });
  let prepared = false;
  function prepare() {
    // Turning motion back on during a run may be the first time we need
    // the stride sheet. atlas() installs its placeholders synchronously.
    if (!settings.reduced && !IMG.stride1) atlas("knight", poses);
    if (prepared) return;
    prepared = true;
    atlas("assault", ["hitHero", ...cast.slice(1).map(id => "attack-" + id)]);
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
  function tick(dt) {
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
  // Eye coordinates measured in the two painted sets (fraction of cell).
  // The pivot moves with the action cel. Flipping the body flips its gaze.
  const faces = {
    husk:    ["#ff5538", [.606, .247, .046], [.467, .314, .048]],
    cultist: ["#ff6dff", [.511, .168, 0], [.537, .227, 0]],
    wraith:  ["#c1f5ff", [.529, .061, .033], [.586, .255, .060]],
    brute:   ["#ff682b", [.603, .391, .053], [.553, .621, .074]],
    plague:  ["#caff57", [.696, .267, .031], [.49, .181, .041]],
    abbot:   ["#ff482a", [.543, .196, .023], [.534, .329, .041]],
    vesper:  ["#fff0ba", [.511, .151, .023], [.51, .144, .017]],
  };
  function eyes(type, attack, size, bright, twitch) {
    const face = faces[type], [u,v,sep] = face[attack ? 2 : 1];
    const r = (sep ? 1.2 : 2.48) * (bright ? 1.28 : 1);
    const x = (u - .5) * size, y = (v - .5) * size;
    if (bright || twitch) glow(x, y, bright ? 16 : 8, face[0] + "a0");
    for (const side of sep ? [-1, 1] : [0]) {
      const px = x + side * sep * size;
      circle(px, y, r, null, 0, face[0]);
      if (bright) {
        ctx.fillStyle = "#fff5c4"; ctx.fillRect(px - .8, y - .8, 1.6, 1.6);
        ctx.fillStyle = face[0] + "b4"; ctx.fillRect(px - 6, y, 12, .69);
      }
    }
  }
  function monster(s, e) {
    if (e.dead) return;
    if (e.hiddenNow) {
      glow(e.x, e.y - 2, 18, "#210525bc");
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#ff361b"; ctx.fillRect(e.x + side * 4 - 1.5, e.y - 3, 3, 2);
      }
      return;
    }
    const hero = s.player, ghost = e.type === "wraith", moving = !settings.reduced;
    const wind = e.windT > 0 ? 1 - e.windT / e.windMax : e.volley ? 1 - e.tollCd / e.tollWind :
      e.aimAngle != null ? 1 - e.fireT / .71 : 0;
    const striking = wind > .35 || e.chargeT > 0 || e.atkPop > 0 || e.slamT > .15;
    const action = striking || (moving && !settings.subdued && ((e.type === "husk" && e.gaitPulse > .7) ||
      (e.type === "plague" && e.hp < e.maxHp * .4) || (ghost && e.ambushT > .15)));
    const id = "attack-" + e.type, attack = action && IMG[id]?.width > 0;
    const sprite = IMG[attack ? id : e.type];
    const twitch = moving && !settings.subdued && e.twitchFx > 0;
    const ph = e.animT * 1.94, spawn = dSmooth((s.tick - e.born) / 13);
    const bob = ghost || e.type === "vesper" ? Math.sin(ph * .78) * 4.4 : Math.abs(Math.sin(ph)) * -2.6;
    const stride = (e.gaitPulse || 0) - .45;
    const recoil = dClamp01(e.flash / .085) ** 1.5;
    const side = e.boss || e.type === "cultist" ? 1 : (e.chargeT > 0 ? Math.cos(e.lane) : hero.x - e.x) < 0 ? -1 : 1;
    const size = e.r * (compact && !e.boss ? 1.1 : 1) * (e.boss ? 3.64 : ghost ? 3.97 : e.type === "brute" ? 3.16 : 3.42);
    const phase = e.phaseT > 0;
    const impact = moving ? recoil * (e.boss ? 2 : 4) : 0;
    const punch = e.atkPop > 0 ? Math.sin(e.atkPop / .22 * Math.PI) * 5 : 0;
    const tilt = moving ? Math.sin(ph * .5) * .046 + side * (.026 * stride + (e.chargeT > 0 ? .16 : 0)) : 0;
    let x = e.x, y = e.y - e.r * (e.boss ? .31 : .23);
    if (moving) {
      x += Math.cos(e.impactA || 0) * impact + side * punch + (twitch ? Math.sin(e.twitchFx * 84) * 2 : 0);
      y += bob + 9 * (1 - spawn) - stride * 3 + Math.sin(e.impactA || 0) * impact;
    }
    shadow(e.x, e.y + e.r * 1.08, e.r * 1.24);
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
    drawSpr(sprite, 0, 0, size, { flash: recoil * (moving ? .84 : .27) });
    if (!phase && sprite.width) eyes(e.type, attack, size, striking || e.enraged, twitch);
    ctx.restore();
    if (e.staggerT > .14) {
      diamond(x - 7, y - size * .42, 2.4, "#b0f5ff"); diamond(x, y - size * .45, 3.4, "#fff8c7");
    }
    if (e.aimAngle != null || e.windT > 0) {
      const tint = e.type === "brute" ? "#ff8446" : ghost ? "#c8eaff" : "#e279ff";
      circle(e.x, e.y, e.r + 8, tint, 2.45, null, dClamp01(wind));
    }
    if (e.burnT > 0) glow(e.x, e.y + e.r, e.r * 1.3, "#ff6102c0");
    if (e.chillT > 0) {
      for (let i = -1; i <= 1; i++) diamond(e.x + e.r * .62 * i, e.y + e.r, 2.5, "#b8eeff", "#478ec9");
    }
    const h = Math.max(5, y - size * .54);
    if (e.elite || e.markT > 0) {
      const color = e.markT > 0 ? "#ff783d" : s.diff.vengeance ? "#fd88da" : "#ffd673";
      diamond(e.x, h - 6, 4.3, color, "#21111e");
      for (const sign of [-1, 1]) diamond(e.x + sign * 7, h - 7, 2.2, color);
    }
    if (e.hp < e.maxHp && !e.boss) {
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
    ctx.drawImage(img, left, -s / 2, s, s);
    if (o.flash > 0 && img.flash) {
      ctx.globalAlpha *= dClamp01(o.flash);
      ctx.drawImage(img.flash, left, -s / 2, s, s);
    }
    ctx.restore();
  }
  function shadow(x, y, r) { ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.36, 0, 0, 6.283); ctx.fill(); }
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
  function warnings(s) {
    for (const g of s.pending) {
      const k = 1 - g.t / g.delay, r = g.boss ? 35 : 17;
      const color = g.boss ? "#ff8065" : g.type === "wraith" ? "#a0def5" : "#d26753";
      ctx.save();
      ctx.globalAlpha = 0.52 + k * 0.48;
      const pit = (g.ring || g.elite || g.boss) && !settings.subdued ? IMG.maw : IMG.gate;
      if (pit.width) drawSpr(pit, g.x, g.y, r * (settings.reduced ? 2.38 : 1.41 + 1.43 * k), { rot: .4 * Math.sin(g.x) });
      circle(g.x, g.y, r, color, 1, "#1e090d47");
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
        if (!echo) drawSpr(IMG.sunBell.width ? IMG.sunBell : IMG.bell, b.x, b.y, 49, { rot: settings.reduced ? 0 : Math.sin(k * 13) * .34 });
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
  // A raised stone block has the same footprint as its collision tile.
  // Bake masonry, grout and cast shadows. Firelight remains live.
  function masonry(g, x, y) {
    const n = ((x * 13 + y * 5) / TILE) % 8;
    const img = IMG[n === 1 ? "votive" : n === 6 || n === 3 ? "tomb" : "slate"];
    if (!img.width) {
      g.fillStyle = "#48454b"; g.fillRect(x + 1, y, 38, 40);
      g.strokeStyle = "#978778"; g.strokeRect(x + 4, y + 2, 32, 32); return;
    }
    g.globalAlpha = .87; g.drawImage(img, x - 6, y - 7, 52, 49); g.globalAlpha = 1;
  }
  const ground = surface(W, H), marked = surface(W, H);
  let lastMark;
  function knight(s, inFog, cActive) {
    const p = s.player, dying = s.dying, motion = !settings.reduced;
    const dash = p.dashT > 0, moving = Math.hypot(p.vx, p.vy) > 25;
    const since = s.tick - (p.firedAt ?? -100), shooting = s.phase === "wave" && since >= 0 && since < 6;
    const angle = p.fireAngle || 0, dx = Math.cos(angle), dy = Math.sin(angle);
    if (moving && Math.abs(p.vx) > 30 && (!shooting || since > 4)) facing = Math.sign(p.vx);
    if (shooting && Math.abs(dx) > .19) facing = Math.sign(dx);
    if (dash && Math.abs(p.dashDx) > .1) facing = Math.sign(p.dashDx);
    let sprite = "hero", size = 66, center = .634, lean = 0;
    let x = p.x, y = p.y - 6;
    if (motion) {
      if (dash) {
        sprite = "lunge"; size = 87; center = .659;
        lean = facing * p.dashDy * .36; y += 2;
      } else if (kneltAt + .33 > clock) {
        sprite = "invoke"; size = 76; center = .584;
      } else if (hurtAt + .145 > clock) {
        sprite = "hitHero"; size = 72; center = .56;
      } else if (shooting && Math.abs(dx) > .36) {
        sprite = "fire"; size = 73; center = .504; lean = dy * facing * .29;
      } else if (moving) {
        const step = Math.floor(p.walkPh * .93) % 4;
        sprite = poses[step]; size = 77; center = [.613, .628, .608, .611][step];
        y -= Math.abs(Math.sin(p.walkPh * 1.45)) * 2.4;
        lean = Math.max(-.075, Math.min(.075, p.vx / 2610));
      } else y += Math.sin(clock * 3) * .86;
      if (shooting) {
        const back = (1 - since / 6) ** 2 * 5;
        x -= dx * back; y -= dy * back;
      }
    }
    if (dying) {
      sprite = "hero"; size = 66; center = .634;
      const t = dying.t, kneel = dSmooth((t - .28) / .46), fall = dSmooth((t - 1.13) / .68);
      if (motion && kneel > .3) { sprite = "kneel"; size = 78; center = .577; }
      lean = (motion ? Math.sin(t * 35) * .08 * (1 - kneel) : 0) + fall * .87 * dying.fallDir;
      x = p.x + fall * 11 * dying.fallDir; y = p.y - 4 + fall * 12;
      if (!settings.subdued) {
        const r = 44 * dSmooth((t - .8) / 2.1);
        ctx.fillStyle = "#44000bbc"; ctx.beginPath();
        ctx.ellipse(p.x, p.y + 18, r, r * .45, 0, 0, tau); ctx.fill();
      }
    } else {
      if (motion) for (const a of trails) {
        const v = 1 - a.t / .23;
        drawSpr(IMG.lunge?.width ? IMG.lunge : IMG.hero, a.x, a.y - 5, 79,
          { sx: facing, alpha: v * .22, center: .65, flash: .56 });
      }
      glow(p.x, p.y - 6, 57, cActive ? "#ffba3599" : "#fff3a159");
      circle(p.x, p.y, 26, "#100b08df", 4);
      circle(p.x, p.y, 26, dash ? "#fffbe6" : cActive ? "#ffce6b" : "#fff1cc", 2.4,
        null, 1 - p.dashCd / p.dashDelay);
      if (p.shieldMax && p.shieldCd <= 0) circle(p.x, p.y, 31, "#acf0ffce", 1.75, "#4cbaff1e");
      if (s.knell.charge === G.KNELL.cost) {
        const beat = motion ? Math.exp(-(s.tick % G.BEAT) * .18) : 0;
        for (let i = -1; i <= 1; i++) {
          diamond(p.x + 10 * i, p.y + 37, 3.2 + beat * 1.6, "#ffe495", "#6c360a");
        }
      }
    }
    if (!IMG[sprite]?.width) { sprite = "hero"; center = .634; size = 66; }
    if (compact) size *= 1.11;
    shadow(p.x, p.y + 19, 23);
    drawSpr(IMG[sprite], x, y, size, { sx: facing, rot: lean, center,
      alpha: (p.invuln > 0 && !dying ? .86 : 1) * (inFog ? .69 : 1),
      flash: dash ? .38 : Math.max(0, 1 - (clock - hurtAt) * 9) * (motion ? .73 : .22) });
    if (!dying) {
      // A fixed chevron always points to the center of the collision disk.
      const yy = p.y - 51 + (motion ? 2 * Math.sin(clock * 3) : 0);
      ctx.fillStyle = "#fff2ba"; ctx.strokeStyle = "#1c1005"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x-10, yy); ctx.lineTo(p.x, yy+10); ctx.lineTo(p.x+10, yy);
      ctx.lineTo(p.x, yy+3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#060508e3"; ctx.fillRect(p.x - 21, p.y + 26, 42, 6);
      ctx.fillStyle = p.hp / p.maxHp < .3 ? "#ff6d5b" : "#9bf1b2";
      ctx.fillRect(p.x - 20, p.y + 27, 40 * Math.max(0, p.hp / p.maxHp), 4);
    }
    return { _px: x, _py: y };
  }

  function floor(map, decals) {
    if (groundMap !== map) {
      lastMark = null;
      const g = ground.getContext("2d", { alpha: false });
      g.fillStyle = "#141619"; g.fillRect(0, 0, W, H);
      if (IMG.arena.naturalWidth) g.drawImage(IMG.arena, 0, 0, W, H);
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
      for (const [x, y] of walls) masonry(g, x, y);
      for (const b of WORLD.braziers) {
        const light = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, 139);
        light.addColorStop(0, "#ff9b24a6"); light.addColorStop(.37, "#fe72162c"); light.addColorStop(1, "#c63d0000");
        g.fillStyle = light; g.fillRect(b.x - 139, b.y - 139, 278, 278);
      }
      groundMap = map;
    }
    // The floor changes only on a fall. Keep up to 110 stains on one
    // opaque layer. A new final entry also detects the rolling array at cap.
    if (!decals.length || settings.subdued) { ctx.drawImage(ground, 0, 0); return; }
    if (lastMark !== decals[decals.length - 1]) {
      const g = marked.getContext("2d", { alpha: false });
      g.drawImage(ground, 0, 0);
      impact.floor(decals, g);
      lastMark = decals[decals.length - 1];
    }
    ctx.drawImage(marked, 0, 0);
  }
  function fire(b, hot, time) {
    const t = settings.reduced ? 1 : time, r = WORLD.brazierR;
    ctx.save(); ctx.translate(b.x, b.y);
    const beat = hot ? .95 : .67, wind = Math.sin(t * 5.2 + b.x);
    glow(0, -7, r, hot ? "#ff8a216e" : "#ff662231");
    if (hot) circle(0, 0, r, "#f4904593", 1.5);
    shadow(0, 11, 24);
    if (IMG.brazier.width) drawSprite(IMG.brazier, 0, -4, 53, 1);
    else circle(0, 0, 14, "#ffce6e", 1.5, "#d45313");
    glow(0, -12, beat * (38 + 4 * wind), "#ff9714e8");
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
  const ink = { bolt: "#ffbd57", return: "#62fff0", spike: "#eddbb3", frost: "#a7e7ff",
    ember: "#ff782b", echo: "#ff419c", hex: "#cb55ff", toll: "#9471ff" };
  function missile(kind) {
    if (missiles.has(kind)) return missiles.get(kind);
    const tile = surface(152, 100), g = tile.getContext("2d");
    const col = ink[kind], bad = ["echo","hex","toll"].includes(kind);
    g.scale(2, 2); g.translate(50, 25);
    function shape(fill, outline, path) {
      g.beginPath(); g.moveTo(path[0],path[1]);
      for (let i = 2; i < path.length; i += 2) g.lineTo(path[i],path[i+1]);
      g.closePath();
      if (outline) { g.lineWidth = 2; g.strokeStyle = outline; g.stroke(); }
      g.fillStyle = fill; g.fill();
    }
    const hot = g.createRadialGradient(0, 0, 2, 0, 0, 24);
    hot.addColorStop(0, col + "dc"); hot.addColorStop(1, col + "00");
    g.fillStyle = hot; g.fillRect(-24, -24, 48, 48);
    if (bad) {
      shape(col + "b0", null, [-3,-7,-22,-5,-16,-3,-38,0,-15,3,-25,6,-3,7]);
      shape("#240925", "#100618", [-21,-4,-8,-3,-2,-9,4,-7,9,0,4,7,-2,9,-8,3,-21,4,-11,0]);
      shape(col, null, [-15,-1,-7,-4,-1,-8,4,-6,8,0,4,6,-1,8,-7,4,-15,1,-9,0]);
      shape("#fff9e7", null, [-7,0,-1,-5,3,-5,7,0,3,5,-1,5]);
      shape("#1c032d", null, [0,-4.6,2.8,0,0,4.6,-2.8,0]);
    } else if (kind === "ember") {
      shape(col, "#8c2011", [7,0,3,-6,-15,-6,-11,-3,-27,1,-10,2,-18,8,2,6]);
      shape("#ffed88", null, [5,0,0,-4,-15,1,-1,4]);
    } else {
      const heavy = kind === "return" || kind === "spike", r = heavy ? 6.1 : 4.7;
      shape(col, "#21130a", [8,0,-4,-r,-2,-1.6,-16,-1.6,-22,-4,-20,0,-22,4,-16,1.6,-2,1.6,-4,r]);
      shape("#ffffe9", null, [7,0,-1,-2,-18,0,-1,2]);
      if (kind === "return" || kind === "frost") shape(col, null, [-5,0,-12,-6,-9,0,-12,6]);
    }
    missiles.set(kind, tile);
    return tile;
  }
  function projectile(b, hostile) {
    const arc = b.kind === "ember" ? 40 * Math.sin(Math.PI * b.age / b.flight) : 0;
    ctx.save();
    ctx.translate(b.x, b.y - arc); ctx.rotate(Math.atan2(b.vy, b.vx));
    const scale = compact ? (hostile ? 1.2 : 1.1) : 1;
    ctx.scale(scale, scale);
    if (hostile && !settings.reduced) {
      const curve = Math.sin(b.wob) * 5;
      ctx.beginPath(); ctx.moveTo(-5,-2);
      ctx.quadraticCurveTo(-21, curve, -39, -curve);
      ctx.quadraticCurveTo(-19, curve*1.5, -5, 4);
      ctx.fillStyle = ink[b.kind] + "91"; ctx.fill();
    }
    ctx.drawImage(missile(b.kind), -50, -25, 76, 50);
    ctx.restore();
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
    impact.camera(s, delta);
    floor(s.map, decals);
    impact.apparition(s);
    for (const block of s.map.blocks.values()) {
      if (block.kind !== "rubble") continue;
      const x = block.c * TILE, y = block.r * TILE;
      shadow(x + 20, y + 34, 19);
      drawSpr(IMG.rubble, x + 20, y + 20, TILE * 1.3, { alpha: 0.55 + 0.45 * block.hp / G.TERRAIN.rubbleHp });
    }
    if (!settings.reduced) for (const em of embers) { const tw2 = 0.35 + Math.sin(now / 300 + em.ph) * 0.2; ctx.fillStyle = `rgba(255,150,60,${tw2})`; ctx.fillRect(em.x - 1.2, em.y - 1.2, 2.4, 2.4); }
    // Twelve notches mark the exact buff radius. Three stones answer on
    // each beat of the bar. Keep their glow below the red warning layer.
    const cActive = inCircle(player.x, player.y), placing = state === "build" && ui.selected;
    const radius = circleRNow, cw = WORLD.circle.x, ch = WORLD.circle.y;
    const combat = state === "wave", lit = placing || !combat || cActive;
    const beat = Math.floor(s.tick / G.BEAT) % 4;
    const accent = combat && !settings.reduced ? Math.exp(-(s.tick % G.BEAT) * .15) : 0;
    circle(cw, ch, radius, "#090605b0", 5, placing ? "#ffd27616" : lit ? "#ffc04b0e" : "#cd973707");
    circle(cw, ch, radius, placing ? "#ffda88d6" : lit ? "#edb85d9f" : "#ddad746e", placing ? 2.5 : 1.8);
    circle(cw, ch, radius - 6, lit ? "#d2964954" : "#d2964938", 1);
    ctx.save(); ctx.translate(cw, ch);
    for (let i = 0; i < 12; i++) {
      const hit = i % 4 === beat ? accent : 0;
      ctx.globalAlpha = (lit ? .53 : .32) + hit * .42;
      ctx.strokeStyle = "#ffcb77"; ctx.lineWidth = 1.6 + hit * 1.24;
      ctx.beginPath(); ctx.arc(0, 0, radius, -Math.PI/2 - .13, -Math.PI/2 + .13); ctx.stroke();
      diamond(0, -radius, (i % 3 === 0 ? 3 : 1.95) + hit, "#ffe098", "#703918");
      ctx.rotate(tau / 12);
    }
    ctx.restore();
    if (rimPulse > 0) {
      ctx.globalAlpha = rimPulse * .66;
      circle(cw, ch, radius + 3, "#ff7151", 3);
      ctx.globalAlpha = 1;
    }
    for (const bz of WORLD.braziers) {
      const hot = state === "wave" && enemies.some(e => Math.hypot(e.x - bz.x, e.y - bz.y) < WORLD.brazierR + 6);
      fire(bz, hot, clock);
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
        const a = c + i * 2.73 + (settings.reduced ? 0 : clock * 0.53);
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
    for (const d of lastFalls.length ? lastFalls : dyingFx) {
      const t = d.t, dur = d.dur;
      const jerkK = !settings.reduced && t < 0.1 ? 1 - t / 0.1 : 0;
      const jx = d.x + d.kbx * 5 * jerkK, jy = d.y + d.kby * 5 * jerkK;
      const spasm = !settings.reduced && !settings.subdued && t > 0.08 && t < 0.45 ? 1 - t / 0.45 : 0;
      const rotJ = Math.sin(t * 55) * 0.16 * spasm, xJ = Math.sin(t * 61) * 1.8 * spasm;
      const k = dSmooth((t - 0.35) / Math.max(0.05, dur - 0.35));
      const sy = 1 - 0.42 * k, rot = d.fallSide * 1.35 * Math.pow(k, 1.3) + rotJ, sinkY = 7 * k, sc = d.r * 3.4;
      const poolK = 0.3 + 0.7 * Math.min(1, t / (dur * 0.8));
      impact.pool(jx, jy + sc * .28, sc * .53 * poolK, .74);
      shadow(jx, jy + sc * 0.42, sc * 0.5);
      let al = 0.98; if (d.type === "wraith") al *= 1 - 0.45 * k;
      al *= 1 - (lastFalls.length ? 0.9 : 0.42) * k;
      drawSpr(IMG[d.type], jx + xJ, jy + sinkY, sc, { rot, alpha: al, sy, sx: 1 + (1 - sy) * 0.35 });
      if (k < .57) {
        ctx.save(); ctx.translate(jx + xJ, jy + sinkY); ctx.rotate(rot); ctx.scale(1, sy);
        ctx.globalAlpha = 1 - k / .57; eyes(d.type, false, sc, false, false); ctx.restore();
      }
    }
    for (const c of corpses) {
      const jerk = settings.reduced || settings.subdued ? 0 : c.jerk || 0;
      const rot = (c.rotZ ?? c.dir * 1.45) + (settings.reduced ? 0 : c.spin || 0) + jerk * .1 * c.dir;
      const sink = c.t > 3.6 ? (c.t - 3.6) * 6 : 0;
      const al = 0.58 * dClamp01(4 - c.t);
      const csy = c.sy || 1;
      impact.pool(c.x, c.y + c.s * .25, c.s * .56, .62);
      shadow(c.x, c.y + c.s * 0.42, c.s * 0.5);
      drawSpr(IMG[c.type], c.x, c.y + sink - jerk * 2, c.s * 0.94, { rot, alpha: al, sy: csy, sx: 1 + (1 - csy) * 0.35 });
    }
    for (const t of towers) {
      const gold = inCircle(t.x, t.y);
      if (t.type === "font") circle(t.x, t.y, G.TOWERS.font.range, "#f6585f50", 1, "#ee30320e");
      if (gold) circle(t.x, t.y, 26, "#ffc46b93", 1.5, "#b9661721");
      if (ui.selected === t) circle(t.x, t.y, 32, "#ffdb93", 2);
      const rec = settings.reduced ? 0 : t.recoil * 4, x = t.x - Math.cos(t.faceA) * rec, y = t.y - Math.sin(t.faceA) * rec;
      const swing = !settings.reduced && t.type === "bell" ? Math.sin(clock * 3) * 0.04 + Math.sin(t.tollAnim * 9) * 0.13 * t.tollAnim : 0;
      const fl = !settings.reduced && t.type === "pyre" ? 1 + Math.sin(clock * 11 + t.x) * 0.04 : 1;
      shadow(t.x, t.y + 19, 24);
      drawSpr(IMG[t.type], x, y - 4, 70, { rot: swing, sx: fl, sy: 1 / fl });
      diamond(t.x, t.y + 29, 8, "#0e0d0a", G.RARITIES[t.rarityIdx].color);
      label(t.level, t.x, t.y + 33, gold ? "#ffe2a1" : "#ddd5c6", 13);
    }
    grasp.draw(s);
    if (combat) warnings(s);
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
      ctx.globalAlpha = 1 - k;
      circle(r.x, r.y, settings.reduced ? r.r : r.r * (1 - (1 - k) ** 2), r.color, 3);
    }
    ctx.globalAlpha = 1;
    for (const e of enemies) monster(s, e);
    impact.trails(s, trails);
    const D = knight(s, inFogAt(player.x, player.y), cActive);
    for (const b of bolts) projectile(b, false);
    for (const b of ebolts) projectile(b, true);
    // lightning
    for (const z of zaps) {
      ctx.strokeStyle = `rgba(255,233,168,${1 - z.t / z.ttl})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
      const mx = (z.x1 + z.x2) / 2 + (settings.reduced ? 0 : Math.random() * 18 - 9);
      const my = (z.y1 + z.y2) / 2 + (settings.reduced ? 0 : Math.random() * 18 - 9);
      ctx.lineTo(mx, my); ctx.lineTo(z.x2, z.y2); ctx.stroke();
    }
    // particles & texts
    for (const p of parts) { const la = 1 - p.t / p.life; if (p.wisp) { ctx.globalAlpha = la * 0.15; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 3.4, 0, 6.283); ctx.fill(); } ctx.globalAlpha = la; ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
    ctx.globalAlpha = 1;
    impact.strikes(s); impact.letter();
    preview(s, ui);
    ctx.restore();
    impact.veil(s);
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
  return { reset, settle, event, prepare, tick, render };
};
