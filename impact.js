/* A single short-lived visual response to each cue. No simulation state
   is mutated here. The audio system hears the same cue at the same tick. */
window.GrimImpact = function (ctx, settings, tools) {
  "use strict";
  const { IMG, surface, circle, glow, label, drawSpr } = tools;
  const { w, h } = GRIM.WORLD, tau = 2 * Math.PI;
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const ease = x => 1 - (1 - clamp(x)) ** 3;
  const rand = (a, b) => a + (b - a) * Math.random();
  const cinders = ["#ffc063", "#fff5bc", "#fffbe5", "#fc6628"];
  const blood = ["#520011", "#bb0b21", "#780016", "#ea2637"];
  const ice = ["#9aceff", "#9efffb", "#a1f7ff", "#fafbff"];
  const TAG = /^([✦ ]*)([0-9]+)$/;
  const stains = [];
  const images = new Map();
  let marks, motes, texts, sx, sy, kick, flashT, danger, focus, flare, tint, pulse;
  function reset() {
    marks = []; motes = []; texts = [];
    sx = sy = kick = flashT = danger = flare = pulse = 0;
    focus = null; tint = "#ff6438";
  }
  function text(data) {
    const n = TAG.exec(data.txt), id = data.id;
    // A chain reaction can hit a whole rank. One callout is enough to
    // explain the colored hit flashes without obscuring the next attack.
    if (["SHOCK","ENRAGED","STUN"].includes(data.txt) && texts.some(t => t.txt === data.txt)) return;
    // Sum near-simultaneous hits on the same body. Stagger later totals so
    // the knight's bolts and a firing line never print on top of each other.
    const same = texts.findLast(t => id != null && t.id === id && (n ? t.hit : t.txt === data.txt));
    if (same && same.t < .22) {
      if (n) {
        same.sum += +n[2]; same.crit ||= !!n[1];
        same.txt = (same.crit ? "✦ " : "") + same.sum;
        if (same.crit) same.color = "#ffdc62";
      }
      return;
    }
    if (texts.length >= 17) {
      if (n) return;
      texts.shift();
    }
    const t = { ...data, t: 0, hit: !!n, sum: n ? +n[2] : 0, crit: !!n?.[1], max: n ? .54 : .79 };
    const half = Math.min(105, data.txt.length * 4.6 + 12);
    t.x = clamp(t.x, half, w - half);
    t.y = clamp(t.y, 24, h - 15);
    const step = (t.id || 0) % 2 ? -1 : 1;
    for (let i = 0; i < 5; i++) {
      const clash = texts.some(a => Math.abs(a.x - t.x) < half + 15 &&
        Math.abs(a.y - (settings.reduced ? 0 : a.t * 51) - t.y) < 18);
      if (!clash) break;
      if (t.y > 39) t.y -= 18;
      else t.x = clamp(t.x + step * (half + 21), half, w - half);
    }
    texts.push(t);
  }
  function letter() {
    for (const t of texts) {
      const u = t.t / t.max;
      const pop = settings.reduced ? 0 : Math.max(0, 1 - u * 4);
      ctx.globalAlpha = 1 - u ** 3;
      label(t.txt, t.x, Math.max(16, t.y - (settings.reduced ? 0 : t.t * 51)), t.color,
        Math.round((t.crit ? 17 : t.hit ? 14 : 16) + pop * 4));
    }
    ctx.globalAlpha = 1;
  }

  // Reuse a handful of rough-edged stains. They do not add scene nodes or
  // high-frequency noise over a moving enemy.
  function stain(i) {
    if (stains[i]) return stains[i];
    const tile = stains[i] = surface(120), g = tile.getContext("2d");
    const rng = GRIM.rng(5123 + i);
    g.translate(60, 60); g.rotate(rng() * tau); g.scale(1.18, .84);
    g.fillStyle = i === 0 ? "#660411" : "#630513";
    g.beginPath();
    for (let j = 0; j < 43; j++) {
      const a = j / 43 * tau, r = 17 + 14 * rng();
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    for (let j = 0; j < 31; j++) {
      const a = rng() * tau, r = 21 + rng() * 25, size = 1.3 + rng() * 3;
      g.fillStyle = j % 2 ? "#810816e3" : "#42000bf5";
      g.beginPath(); g.ellipse(Math.cos(a)*r, Math.sin(a)*r, size, size*.61, a, 0, tau); g.fill();
    }
    g.fillStyle = "#2c020ac9";
    g.beginPath(); g.ellipse(-2, 0, 18, 13, 0, 0, tau); g.fill();
    return tile;
  }
  function pool(x, y, r, alpha) {
    if (settings.subdued) return;
    const tile = stain(Math.abs(Math.floor(x * 11 + y * 7)) % 6);
    ctx.globalAlpha = clamp(alpha);
    ctx.drawImage(tile, x - r * 1.92, y - r * 1.31, r * 3.84, r * 2.62);
    ctx.globalAlpha = 1;
  }
  function floor(s) {
    if (settings.subdued) return;
    const stains = s.decals;
    for (let i = 0; i < stains.length; i++) {
      const d = stains[i];
      pool(d.x, d.y, d.r, d.a * (.5 + .96 * i / stains.length));
    }
  }

  function spray(d, count, angle, width, palette, speed, size = 1) {
    if (settings.reduced) return;
    for (let i = 0; i < count && motes.length < 195; i++) {
      const a = angle + rand(-width, width), v = rand(.17, 1) * speed;
      motes.push({ x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 1,
        vz: rand(15, 112), color: palette[i % palette.length], t: 0, max: rand(.15, .44),
        size: rand(.88, 2.14) * size });
    }
  }
  function push(angle, pixels, time = .09) {
    if (settings.reduced || kick > time) return;
    sx = Math.cos(angle) * pixels; sy = Math.sin(angle) * pixels; kick = time;
  }
  function cue(d) {
    const { name: n, angle, type } = d;
    function mark(ttl, kind = n) {
      if (marks.length > 44) marks.splice(0, 4);
      marks.push({ ...d, kind, t: 0, ttl });
    }
    function glimpse(which, duration) {
      if (!settings.reduced && !settings.subdued) focus = { which, duration, t: 0 };
    }
    switch (n) {
      case "shoot": mark(.103); break;
      case "impact": {
        const key = d.crit || type === "return";
        spray(d, key ? 12 : 5, angle, 1.07, type === "frost" || type === "return" ? ice : cinders,
          key ? 451 : 268);
        if (key) push(angle, 2.35, .071);
        mark(key ? .18 : .102);
        break;
      }
      case "kill": {
        const a = Math.atan2(d.dy, d.dx), hard = d.boss || d.elite || d.crit || d.source === "Dash";
        const palette = type === "wraith" ? ice : type === "plague" ? ["#e4ff6b", "#748b15"] :
          settings.subdued ? cinders : blood;
        spray(d, d.boss ? 57 : hard ? 21 : 12, a, 1.12, palette, hard ? 395 : 244, 1.28);
        if (d.boss) {
          mark(1.48, "collapse"); push(a, 6, .16); flare = .44; tint = "#ffb45f";
        }
        break;
      }
      case "rush": mark(.256); spray(d, 7, d.angle + Math.PI, .95, type === "brute" ? cinders : ice, 252); break;
      case "dash": mark(.21); push(Math.atan2(d.dy, d.dx) + Math.PI, 2.6); break;
      case "counter": case "cut":
        mark(n === "cut" ? .191 : .318);
        spray(d, n === "counter" ? 26 : 11, Math.atan2(d.dy, d.dx), 1.3, d.winter || n === "counter" ? ice : cinders, 390);
        break;
      case "ready": case "ward": mark(.48); break;
      case "knell": mark(.59); spray(d, 48, 0, Math.PI, cinders, 572);
        push(Math.PI / 2, 5, .13); flare = .31; tint = "#ffca7c"; break;
      case "answer": if (!d.empty) { mark(.412); spray(d, 22, -1.57, 1.6, cinders, 450); } break;
      case "hurt":
        mark(.391); push(angle + Math.PI, 7, .16); flashT = .46;
        if (d.life < .36) glimpse(0, .62);
        break;
      case "procession": glimpse(type === "abbot" ? 1 : 2, d.delay + .43); break;
      case "enrage": glimpse(type === "abbot" ? 1 : 2, .85); mark(.68); break;
      case "death": glimpse(0, 1.4); break;
      case "revive": mark(.79); flare = .39; tint = "#ffd969"; break;
      case "rise": if (d.boss) mark(.81, "enrage"); break;
      case "blast": case "pyre": case "slam": mark(.28); break;
      case "dawn": mark(.73); break;
    }
  }

  function tick(dt) {
    marks = marks.filter(m => (m.t += dt) < m.ttl);
    for (const a of motes) {
      a.t += dt; a.x += a.vx * dt; a.y += a.vy * dt;
      a.z += a.vz * dt; a.vz -= 550 * dt;
      if (a.z < 0) { a.z = 0; a.vz *= -.26; }
      const drag = Math.exp(-dt * 4.3);
      a.vx *= drag; a.vy *= drag;
    }
    motes = motes.filter(m => m.t < m.max);
    texts = texts.filter(t => (t.t += dt) < t.max);
    if (focus && (focus.t += dt) > focus.duration) focus = null;
    kick = Math.max(0, kick - dt); flashT = Math.max(0, flashT - dt);
    flare = Math.max(0, flare - dt * 1.82);
  }
  function camera(s, dt) {
    const motion = !settings.reduced;
    const live = s.phase === "wave", p = s.player;
    const stress = live ? GrimRitual.pressure(s) : 0;
    danger += (stress - danger) * (1 - Math.exp(-dt * 6));
    if (live) {
      const r = p.hp / p.maxHp;
      const offset = s.tick % (r < .21 ? GRIM.BEAT : GRIM.BEAT * 2);
      pulse = motion ? (Math.exp(-offset / 5) + .61 * Math.exp(-Math.abs(offset - 10) / 3)) : .5;
    } else pulse = 0;
    if (motion && kick > 0) {
      const k = Math.sin(kick * 42) * Math.min(1, kick * 10);
      ctx.translate(sx * k, sy * k);
    }
  }
  function lines(x, y, direction, len, width, color) {
    const a = Math.cos(direction), b = Math.sin(direction), thick = width * .5;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + len * .3 * a - thick * b, y + len * .3 * b + thick * a);
    ctx.lineTo(x + len * a, y + len * b);
    ctx.lineTo(x + len * .45 * a + thick * b, y + len * .45 * b - thick * a);
    ctx.fill();
  }
  function star(x, y, a, r, color) {
    for (let i = 0; i < 6; i++) {
      const angle = a + tau * i / 6;
      lines(x, y, angle, r * (i % 3 ? .46 : 1), i % 3 ? 4 : 7, color);
    }
    glow(x, y, r, color + "8b");
    circle(x, y, 2.1, null, 0, "#fff9e2");
  }

  function sigil(x, y, radius, color, age, spikes) {
    const reduced = settings.reduced, f = reduced ? 1 : ease(age * 1.73);
    const r = (.31 + .69 * f) * radius;
    ctx.save(); ctx.translate(x, y);
    circle(0, 0, r, color, 2 + (1 - f) * 5, color + "13");
    circle(0, 0, r * .935, color + "b0", 1);
    ctx.rotate(reduced ? 0 : age * .53);
    const l = (1 - age) * 14;
    for (let i = 0; i < spikes; i++) {
      ctx.rotate(tau / spikes);
      const big = !(i % 3);
      lines(r - l * (big ? 1.91 : .69), 0, 0, big ? l * 3.5 : l * 1.27, big ? 6 : 2.2, color);
      if (big) {
        ctx.strokeStyle = color + "cf"; ctx.lineWidth = 1.45; ctx.beginPath();
        ctx.moveTo(r + 2, -7); ctx.lineTo(r - 10, 0); ctx.lineTo(r + 2, 7); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function stroke(d, f, g, color) {
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(Math.atan2(d.dy, d.dx));
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const r = 40 + f * (d.kind === "counter" ? 47 : 21);
    ctx.beginPath(); ctx.moveTo(-r * .4, -r);
    ctx.quadraticCurveTo(r * (1 + f), -r * .12, -r, r);
    ctx.quadraticCurveTo(r * (1 + f) - 25 * g, 0, -r * .4, -r); ctx.closePath();
    ctx.fillStyle = color + "ad"; ctx.fill();
    ctx.lineWidth = 2.3; ctx.strokeStyle = "#fffade"; ctx.stroke();
    if (d.kind === "counter") {
      star(0, 0, -.4, r * .71 * g, "#8fffea");
      circle(0, 0, r * .84, color, 1.82, color + "24");
    }
    ctx.restore();
  }
  function strokeBell(d, f, g) {
    const { x, y, fromX, fromY } = d;
    ctx.save();
    ctx.strokeStyle = "#ffcf7597"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fromX, fromY);
    const mx = (x + fromX) * .5, my = Math.min(y, fromY) - 75;
    ctx.quadraticCurveTo(mx, my, x, y); ctx.stroke();
    const spread = settings.reduced ? 3 : 2 + 12 * g;
    ctx.fillStyle = "#ffe6a978";
    ctx.beginPath(); ctx.moveTo(x - spread * .5, y); ctx.lineTo(x - spread * 2, -7);
    ctx.lineTo(x + spread * 2, -7); ctx.lineTo(x + spread * .5, y); ctx.fill();
    ctx.fillStyle = "#fffdee"; ctx.fillRect(x - spread * .22, -1, spread * .44, y);
    star(x, y, -.29, (d.n === 3 ? 73 : 54) * g, "#ffe4a7");
    circle(x, y, GRIM.KNELL.echoRadius * f, "#fff3bc", 2.65, "#ffb53330");
    ctx.restore();
  }
  function trails(s, path) {
    if (settings.reduced || path.length < 2) return;
    ctx.save(); ctx.lineCap = "round";
    const a = path[0], b = path.at(-1);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (let i = -1; i <= 1; i++) {
      const l = Math.hypot(b.x - a.x, b.y - a.y) * (i === 0 ? 1.16 : 1.03);
      const x = a.x - Math.sin(angle) * i * 11, y = a.y + Math.cos(angle) * i * 11;
      ctx.globalAlpha = clamp(1 - b.t / .18) * (i === 0 ? .78 : .47);
      lines(x, y, angle, l, i ? 4 : 28, i ? "#ffdb92" : "#ed2839");
      lines(x, y, angle, l, i ? 1.7 : 6, "#fff2cd");
    }
    ctx.restore();
  }
  function strikes(s) {
    const reduced = settings.reduced;
    ctx.save();
    for (const d of marks) {
      const k = d.t / d.ttl, f = reduced ? 1 : ease(k), g = 1 - k;
      const { x, y, angle } = d;
      ctx.globalAlpha = g * (reduced ? .56 : 1);
      switch (d.kind) {
        case "shoot": {
          const x0 = x + 23 * Math.cos(angle), y0 = y + Math.sin(angle) * 23;
          glow(x0, y0, 25, "#ffbe5281");
          lines(x0, y0, angle, (d.count > 1 ? 28 : 22) * g, 8, "#fff0bd");
          break;
        }
        case "impact": {
          const color = d.crit ? "#ffd05e" : d.type === "frost" || d.type === "return" ? "#a1ffff" : "#ffe5c2";
          const r = d.crit ? 39 : 16;
          star(x, y, angle - .31, r * (.7 + f * .41), color);
          if (d.crit) circle(x, y, f * 27, "#ffd15f", 1.35);
          break;
        }
        case "counter": case "cut":
          stroke(d, f, g, d.kind === "counter" || d.winter ? "#5bfaff" : "#ffcb62");
          break;
        case "knell":
          sigil(x, y, d.radius, "#ffdf94", k, 36); glow(x, y, d.radius * f + 4, "#ffbe3c78");
          if (IMG.sunBell.width && !reduced) {
            drawSpr(IMG.sunBell, x, y - 57 - 29 * f, 49, { rot: Math.sin(k * 11) * .58 });
          }
          break;
        case "ready": case "ward": sigil(x, y, 63, d.kind === "ward" ? "#a5e7ff" : "#ffca57", k, 12); break;
        case "answer": strokeBell(d, f, g); break;
        case "hurt":
          if (!reduced) {
            for (let i = -1; i < 2; i++) {
              const a = angle + i * .115, tx = Math.cos(a), ty = Math.sin(a);
              const offset = 53 + 44 * g;
              const px = x + tx * offset - ty * i * 6, py = y + ty * offset + tx * i * 6;
              lines(px, py, a + Math.PI, offset + 20, 8 * g, "#e42237");
              lines(px, py, a + Math.PI, offset + 10, 3 * g, "#ffb38b");
            }
          }
          break;
        case "collapse": sigil(x, y, 210, "#ffae6c", k, 33); break;
        case "enrage": sigil(x, y, 134, "#ff5245", k, 24); break;
        case "dawn": case "revive": sigil(x, y, 168, "#ffe9b1", k, 24); break;
        case "pyre": case "blast": case "slam":
          glow(x, y, (d.r || 55) * (.75 + f * .55), d.kind === "pyre" ? "#ff8a29d6" : "#ffb475b0");
          break;
        case "dash": case "rush":
          if (!reduced) {
            const a = d.kind === "dash" ? Math.atan2(d.dy, d.dx) : angle;
            for (const side of [-1,1]) {
              const tx = x - Math.sin(a) * 18 * side, ty = y + Math.cos(a) * 18 * side;
              lines(tx, ty, a, 13 + f * 44, 3, d.type === "brute" ? "#ff572e" : "#d6f4ff");
            }
          }
          break;
      }
    }
    for (const m of motes) {
      ctx.globalAlpha = 1 - (m.t / m.max) ** 2;
      const len = Math.min(18, Math.hypot(m.vx, m.vy) * .046 + m.size);
      lines(m.x, m.y - m.z, Math.atan2(m.vy, m.vx), len, m.size * 1.54, m.color);
    }
    ctx.restore();
  }

  // A spectre appears in the paving behind the living. Cache a feathered
  // version of each portrait. A change of focus never masks a shot.
  function face(n) {
    if (!IMG.visions?.naturalWidth) return;
    if (images.has(n)) return images.get(n);
    const tile = surface(708, 472), g = tile.getContext("2d"), art = IMG.visions;
    const a = art.naturalWidth / 2, b = art.naturalHeight / 2;
    g.drawImage(art, (n % 2) * a + 1, Math.floor(n / 2) * b + 1, a - 2, b - 2, 0, 0, tile.width, tile.height);
    g.globalCompositeOperation = "destination-in";
    g.translate(354, 236); g.scale(1.5, 1);
    const edge = g.createRadialGradient(0, 0, 38, 0, 0, 236);
    edge.addColorStop(0, "#000"); edge.addColorStop(.55, "#000c"); edge.addColorStop(1, "#0000");
    g.fillStyle = edge; g.fillRect(-236, -236, 472, 472);
    images.set(n, tile);
    return tile;
  }
  function apparition(s) {
    if (settings.subdued || settings.reduced) return;
    const p = s.player;
    if (focus) {
      const q = focus.t / focus.duration, sprite = face(focus.which);
      if (sprite) {
        const size = focus.which ? 840 : 1110;
        ctx.globalAlpha = Math.min(1, q * 9, (1 - q) * 3.3) * (focus.which ? .46 : .52);
        ctx.drawImage(sprite, w * .5 - size / 2, h * .5 - size / 3, size, size * 2/3);
        ctx.globalAlpha = 1;
      }
    } else if (s.phase === "wave" && p.hp / p.maxHp < .29) {
      const sprite = face(0);
      if (sprite) {
        ctx.globalAlpha = .24 + pulse * .12;
        const side = p.x < w / 2 ? w - 28 : 28;
        ctx.drawImage(sprite, side - 323, 42 + Math.sin(s.waveTime * .82) * 70, 646, 431);
        ctx.globalAlpha = 1;
      }
    }
  }

  function vignette(name, color) {
    if (images.has(name)) return images.get(name);
    const tile = surface(w, h), g = tile.getContext("2d");
    g.translate(w/2, h/2); g.scale(w/h, 1);
    const v = g.createRadialGradient(0, 0, h * .18, 0, 0, h * .68);
    v.addColorStop(0, color + "00"); v.addColorStop(.33, color + "0b");
    v.addColorStop(.76, color + "99"); v.addColorStop(1, color);
    g.fillStyle = v; g.fillRect(-h/2, -h/2, h, h);
    images.set(name, tile);
    return tile;
  }
  function veil(s) {
    const life = s.player.hp / s.player.maxHp, playing = s.phase === "wave";
    const intensity = (settings.subdued || settings.reduced) ? .46 : 1;
    ctx.save();
    ctx.globalAlpha = .29 + danger * .25;
    ctx.drawImage(vignette("black", "#04020b"), 0, 0);
    if (playing) {
      const red = clamp((.52 - life) * (.77 + pulse * .45));
      ctx.globalAlpha = Math.min(.67, red + danger * .12 + flashT * 1.1) * intensity;
      if (ctx.globalAlpha > .025) ctx.drawImage(vignette("low", "#be1025"), 0, 0);
      if (flare > 0) {
        ctx.globalAlpha = flare * intensity;
        ctx.drawImage(vignette(tint, tint), 0, 0);
      }
      if (flashT > .15) {
        ctx.globalAlpha = (flashT - .15) * .29 * intensity;
        ctx.fillStyle = "#fb1832"; ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  }
  reset();
  return { reset, tick, text, letter, cue, camera, floor, pool, strikes, veil, apparition, trails };
};
