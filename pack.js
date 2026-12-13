/* A single transaction per pack. Tearing the wrapper is optional. The
   cards are already committed by the game before any animations start. */
window.GrimPack = function (settings, sound, onTake) {
  "use strict";
  const G = window.GRIM, Cards = window.GrimCards;
  const $ = id => document.getElementById(id);
  const modal = $("pack-modal"), wrapper = $("pack-closed"), tray = $("pack-cards");
  const playSnd = key => sound(key);
  const SFX = { crinkle: () => sound("crinkle"), tear: () => sound("tear"), boom: () => sound("boom") };
  let run, revealed = false, chosen = false, ready = false;
  let timers = [];
  function later(fn, time) { timers.push(setTimeout(fn, time)); }
  function clear() {
    for (const timer of timers) clearTimeout(timer);
    timers = []; ripLive = ripVidLive = false; rip = null;
    packVid.pause();
  }
  // ---- THE RIP v2: a tear that travels, strains, and gives ----
  // The seam is 8 segments torn from the grabbed corner (B) to the hinge
  // (A). Each segment stalls (the foil stretches and whitens), then pops.
  // Geometry is rebuilt every frame: the flap peels and crumples along a
  // traveling front instead of swinging like a lid.
  const SEAM = [[78,150],[120,138],[163,147],[205,128],[248,133],[290,112],[333,116],[372,95],[398,82]];
  const SEG_W = [1.25, 1.0, 0.9, 1.2, 1.35, 1.1, 0.8, 0.62];
  const W_SUM = SEG_W.reduce((a, b) => a + b, 0);
  let rip = null, ripLive = false;
  function stallMap(u) { return u < 0.45 ? 0 : (u - 0.45) / 0.55; }
  function rawToF(raw) {
    let budget = raw * W_SUM, F = 0, strain = 0;
    for (let k = 0; k < 8; k++) {
      const i = 7 - k, w = SEG_W[i];
      if (budget >= w) { F += 1; budget -= w; }
      else { const u = budget / w; strain = u < 0.45 ? u / 0.45 : 0; F += stallMap(u); break; }
    }
    return { F, strain };
  }
  function foilFlecksAt(sx, sy, n) {
    const el = $("pack-svg"); if (!el) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = document.createElement("span"); s.className = "foil-fleck";
      s.style.left = (r.left + sx / 443 * r.width + (Math.random() * 16 - 8)) + "px";
      s.style.top = (r.top + sy / 598 * r.height + (Math.random() * 10 - 5)) + "px";
      modal.appendChild(s);
      s.animate([
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${Math.random() * 90 - 45}px, ${50 + Math.random() * 80}px) rotate(${Math.random() * 320 - 160}deg)`, opacity: 0 }
      ], { duration: 700 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => s.remove();
    }
  }
  function ripPop(i) {
    SFX.crinkle(0.55); rip.flash = 1;
    rip.os[i] = 1; rip.impP[i] = Math.min(1, rip.impP[i] + 0.75); rip.impP[i + 1] = Math.min(1, rip.impP[i + 1] + 0.75);
    if (i === 3 || i === 4) playSnd("rip", 0.30, 0.1);
    const a = SEAM[i], b = SEAM[i + 1];
    foilFlecksAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 4);
    const now = performance.now();
    if (now - rip.lastShake > 140) { rip.lastShake = now; const pc = $("pack-closed"); pc.classList.remove("snapshake"); void pc.offsetWidth; pc.classList.add("snapshake"); }
  }
  function ripFrame(t) {
    if (!ripLive || !rip) return;
    const dt = Math.min(0.05, rip.lastT ? (t - rip.lastT) / 1000 : 0.016); rip.lastT = t;
    const { F, strain } = rawToF(rip.raw); rip.F = F; rip.strain = strain;
    for (let i = 0; i < 8; i++) {
      const base = Math.max(0, Math.min(1, F - (7 - i)));
      if (rip.prevP[i] === 0 && base > 0 && !rip.done) ripPop(i);
      rip.prevP[i] = base;
      rip.os[i] = Math.max(0, rip.os[i] - dt * 4.2);
      const target = base + 0.28 * rip.os[i] * (base > 0 ? 1 : 0);
      rip.segS[i] += (target - rip.segS[i]) * Math.min(1, dt * 19);
    }
    for (let j = 0; j < 9; j++) rip.impP[j] = Math.max(0, rip.impP[j] - dt * 6.5);
    rip.flash = Math.max(0, rip.flash - dt * 5);
    if (strain > 0.4 && t - rip.lastCreak > 150 && Math.random() < 0.5) { rip.lastCreak = t; SFX.crinkle(0.10); }
    const S = rip.segS, sep = [];
    for (let j = 0; j < 9; j++) sep[j] = j === 0 ? S[0] : j === 8 ? S[7] : (S[j - 1] + S[j]) / 2;
    const meanS = S.reduce((a, b) => a + b, 0) / 8;
    const fi2 = 8 - F;
    const fx = [], fy = [], bx = [], by = [];
    for (let j = 0; j < 9; j++) {
      const behind = j - fi2;
      let bend = 0;
      if (behind >= 0) bend = 32 * Math.exp(-behind / 1.8);
      else if (behind > -1) bend = 8 * (1 + behind);
      const lift = sep[j] * (18 + 46 * Math.pow(j / 8, 1.3)) + bend * Math.min(1, sep[j] + strain * 0.35) + rip.impP[j] * 8 + meanS * 4;
      fx.push(SEAM[j][0] - sep[j] * (j / 8) * 12); fy.push(SEAM[j][1] - lift);
      bx.push(SEAM[j][0]); by.push(SEAM[j][1] + sep[j] * 8);
    }
    const trx = 453 - sep[8] * 22, try_ = -12 + sep[8] * 24, tlx = -12 + sep[0] * 20, tly = -12 + sep[0] * 14;
    const tmx = 220, tmy = -12 + meanS * 10;
    const rmx = (fx[8] + trx) / 2 + meanS * 7, rmy = (fy[8] + try_) / 2;
    const flapD = `M${fx[0]},${fy[0]} ` + fx.slice(1).map((x, i) => `L${x},${fy[i + 1]}`).join(" ") + ` L${rmx},${rmy} L${trx},${try_} L${tmx},${tmy} L${tlx},${tly} Z`;
    const bodyD = `M${bx[0]},${by[0]} ` + bx.slice(1).map((x, i) => `L${x},${by[i + 1]}`).join(" ") + ` L453,610 L-12,610 Z`;
    const gapD = `M${fx[0]},${fy[0]} ` + fx.slice(1).map((x, i) => `L${x},${fy[i + 1]}`).join(" ") + ` ` + bx.slice().reverse().map((x, i) => `L${x},${by[8 - i]}`).join(" ") + ` Z`;
    $("clip-top-path").setAttribute("d", flapD);
    $("clip-body-path").setAttribute("d", bodyD);
    $("clip-gap-path").setAttribute("d", gapD);
    $("gap-fill").setAttribute("d", gapD);
    $("flap-edge").setAttribute("points", fx.map((x, i) => `${x},${fy[i]}`).join(" "));
    $("flap-edge").setAttribute("opacity", Math.min(1, meanS * 2.2).toFixed(2));
    $("gap-light").setAttribute("points", fx.map((x, i) => `${(x + bx[i]) / 2},${(fy[i] + by[i]) / 2}`).join(" "));
    $("gap-light").setAttribute("opacity", (meanS * 0.75).toFixed(2));
    const flick = 0.5 + 0.18 * Math.sin(t * 0.013) + 0.12 * Math.sin(t * 0.0047 + 1.7);
    $("rip-glow").setAttribute("opacity", Math.max(0, meanS * flick + rip.flash * 0.25).toFixed(2));
    const fi = 8 - F, i0 = Math.max(0, Math.floor(fi)), i1 = Math.min(8, i0 + 1), fr = fi - i0;
    const frontX = SEAM[i0][0] + (SEAM[i1][0] - SEAM[i0][0]) * fr, frontY = SEAM[i0][1] + (SEAM[i1][1] - SEAM[i0][1]) * fr;
    const fg = $("front-glow");
    fg.setAttribute("cx", frontX.toFixed(1)); fg.setAttribute("cy", frontY.toFixed(1));
    fg.setAttribute("opacity", F < 8 ? (0.45 + strain * 0.5 + rip.flash * 0.4).toFixed(2) : "0");
    const fc = $("front-core");
    fc.setAttribute("cx", frontX.toFixed(1)); fc.setAttribute("cy", frontY.toFixed(1));
    fc.setAttribute("opacity", F < 8 ? (0.30 + strain * 0.45 + rip.flash * 0.5).toFixed(2) : "0");
    const sl = $("stress-line");
    sl.setAttribute("points", SEAM.slice(0, Math.max(2, Math.ceil(fi) + 1)).map(p => `${p[0]},${p[1] + 1}`).join(" "));
    sl.setAttribute("opacity", F < 8 ? (0.07 + strain * 0.48).toFixed(2) : "0");
    const creases = [["crease-a", 3], ["crease-b", 5], ["crease-c", 7]];
    for (const [id, j] of creases) {
      const el = $(id), liftJ = fy[j] - SEAM[j][1];
      el.setAttribute("d", `M${fx[j]},${fy[j]} Q${fx[j] - 12 - j * 3},${fy[j] - 62 + liftJ * 0.3} ${fx[j] - 34 - j * 7},${fy[j] - 128 + liftJ * 0.45}`);
      el.setAttribute("opacity", Math.min(1, sep[j] * 1.15).toFixed(2));
    }
    const flapG = $("pack-flap");
    if (rip.flying) {
      rip.flyK = Math.min(1, rip.flyK + dt / 0.56);
      const k = rip.flyK, e = k * k, flut = Math.sin(k * 28) * 11 * (1 - k);
      flapG.setAttribute("transform", `translate(${(-180 * e).toFixed(1)} ${(-80 * e - 34 * k).toFixed(1)}) rotate(${(-14 - 108 * e + flut).toFixed(1)} 78 150)`);
      flapG.setAttribute("opacity", (1 - k * 0.92).toFixed(2));
    } else {
      flapG.setAttribute("transform", `translate(${(-meanS * 6).toFixed(1)} ${(-meanS * 9).toFixed(1)}) rotate(${(-meanS * 4).toFixed(1)} 240 300)`);
      flapG.style.filter = `brightness(${(1 - 0.22 * meanS).toFixed(2)})`;
    }
    if (F >= 7.9 && !rip.done) theGive();
    if (ripLive) requestAnimationFrame(ripFrame);
  }
  function theGive() {
    rip.done = true; rip.flying = true; rip.flyK = 0;
    SFX.tear(); playSnd("rip", 0.45, 0.1); later(() => SFX.boom(), 260);
    const pc = $("pack-closed"); pc.classList.remove("snapshake"); void pc.offsetWidth; pc.classList.add("snapshake");
    foilFlecksAt(300, 110, 16);
    later(showPackCards, 410);
  }
  function resetRip() {
    rip = { raw: 0, segS: [0, 0, 0, 0, 0, 0, 0, 0], prevP: [0, 0, 0, 0, 0, 0, 0, 0], os: [0, 0, 0, 0, 0, 0, 0, 0], impP: [0, 0, 0, 0, 0, 0, 0, 0, 0], F: 0, strain: 0, flash: 0, done: false, flying: false, flyK: 0, lastCreak: 0, lastShake: 0, lastT: 0, drag: null, dragAcc: 0 };
    const flap = $("pack-flap"); if (flap) { flap.setAttribute("transform", ""); flap.setAttribute("opacity", "1"); flap.style.filter = ""; }
    const gh = $("grab-hint"); if (gh) gh.style.display = "";
    ripLive = true; rip.lastT = 0;
    requestAnimationFrame(ripFrame);
  }
  function autoRip() {
    if (!rip || rip.auto) return;
    rip.auto = true;
    const t0 = performance.now(), from = rip.raw, active = rip;
    (function step(t) {
      if (rip !== active || rip.done) return;
      const k = Math.min(1, (t - t0) / 900);
      rip.raw = from + (1 - from) * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  const packSvg = $("pack-svg");
  // A fast tap can open the pack before either the movie or the big
  // wrapper has arrived. Both sides of the tear use the same fallback.
  const seal = $("btn-pack").querySelector("img");
  const wrapperArt = window.RoadSketches?.["assets/spr/spr-pack.webp"];
  if (wrapperArt && !(seal.complete && seal.naturalWidth)) {
    const wrap = src => packSvg.querySelectorAll("image:not(#foil-strip)").forEach(image => image.setAttribute("href", src));
    wrap(wrapperArt.url);
    seal.style.setProperty("--ink", 'url("' + wrapperArt.url + '")');
    seal.classList.add("unpainted");
    seal.addEventListener("load", () => {
      seal.classList.remove("unpainted");
      wrap(seal.src);
    }, { once:true });
  }
  // ---- v12: the tear, rendered — drag scrubs a Seedance clip ----
  // The SVG rig is the fallback; the film is the real material. Same
  // resistance model: stalls hold the frame while the wrapper strains,
  // pops lurch it forward.
  let ripMode = "svg", ripVidLive = false;
  const packVid = $("pack-vid"), vidWrap = $("pack-vid-wrap");
  // Reserve the cold load for the playable floor. The SVG tear can
  // open the first pack immediately even if the film is still arriving.
  window.addEventListener("load", () => {
    if (settings.fast || settings.reduced || navigator.connection?.saveData || !packVid.canPlayType("video/mp4")) return;
    packVid.preload = "auto";
  }, { once: true });
  function resetRipAny() {
    ripMode = (packVid.readyState >= 3 && !packVid.error) ? "vid" : "svg";
    if (ripMode === "vid") resetRipVid();
    else { vidWrap.classList.add("hidden"); $("pack-svg").style.display = ""; resetRip(); }
  }
  function resetRipVid() {
    ripLive = false;
    rip = { raw: 0, segS: [0, 0, 0, 0, 0, 0, 0, 0], prevP: [0, 0, 0, 0, 0, 0, 0, 0], os: [0, 0, 0, 0, 0, 0, 0, 0], impP: [0, 0, 0, 0, 0, 0, 0, 0, 0], F: 0, strain: 0, flash: 0, done: false, flying: false, flyK: 0, lastCreak: 0, lastShake: 0, lastT: 0, drag: null, dragAcc: 0, segIdx: 0, vt: 0 };
    $("pack-svg").style.display = "none";
    vidWrap.classList.remove("hidden");
    packVid.pause(); try { packVid.currentTime = 0; } catch (e) {}
    $("vid-hint").style.display = "";
    ripVidLive = true; rip.lastT = 0;
    requestAnimationFrame(ripVidFrame);
  }
  function vidPop() {
    SFX.crinkle(0.55);
    if (rip.segIdx === 4 || rip.segIdx === 5) playSnd("rip", 0.30, 0.1);
    const now = performance.now();
    if (now - rip.lastShake > 140) { rip.lastShake = now; const pc = $("pack-closed"); pc.classList.remove("snapshake"); void pc.offsetWidth; pc.classList.add("snapshake"); }
    const r = vidWrap.getBoundingClientRect();
    for (let i = 0; i < 5; i++) {
      const s = document.createElement("span"); s.className = "foil-fleck";
      s.style.left = (r.left + r.width * (0.45 + Math.random() * 0.4)) + "px";
      s.style.top = (r.top + r.height * (0.10 + Math.random() * 0.16)) + "px";
      modal.appendChild(s);
      s.animate([
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${Math.random() * 90 - 45}px, ${50 + Math.random() * 80}px) rotate(${Math.random() * 320 - 160}deg)`, opacity: 0 }
      ], { duration: 700 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => s.remove();
    }
  }
  function ripVidFrame(t) {
    if (!ripVidLive || !rip) return;
    const dt = Math.min(0.05, rip.lastT ? (t - rip.lastT) / 1000 : 0.016); rip.lastT = t;
    const { F, strain } = rawToF(rip.raw); rip.F = F; rip.strain = strain;
    const idx = Math.floor(F);
    if (idx > rip.segIdx && !rip.done) { rip.segIdx = idx; vidPop(); }
    if (strain > 0.4 && t - rip.lastCreak > 150 && Math.random() < 0.5) { rip.lastCreak = t; SFX.crinkle(0.10); }
    vidWrap.style.transform = rip.done ? "" : `scale(${(1 + strain * 0.010).toFixed(4)}) rotate(${(strain * 0.5).toFixed(2)}deg)`;
    if (!rip.done) {
      const dur = packVid.duration || 5.17;
      const target = (F / 8) * (dur - 0.45);
      rip.vt += (target - rip.vt) * Math.min(1, dt * 11);
      if (Math.abs(packVid.currentTime - rip.vt) > 0.02) { try { packVid.currentTime = rip.vt; } catch (e) {} }
      if (F >= 7.9) theGiveVid();
    }
    if (ripVidLive) requestAnimationFrame(ripVidFrame);
  }
  function theGiveVid() {
    rip.done = true;
    SFX.tear(); playSnd("rip", 0.45, 0.1); later(() => SFX.boom(), 260);
    vidWrap.style.transform = "";
    packVid.play().catch(() => {});
    later(showPackCards, 480);
  }
  // A pull can start anywhere on the wrapper. A tap still plays the
  // complete tear, and a cancelled pointer never leaves a stuck drag.
  for (const el of [packSvg, vidWrap]) {
    el.addEventListener("pointerdown", ev => {
      if (!rip || rip.auto || rip.done || revealed || rip.drag || ev.button !== 0) return;
      el.setPointerCapture(ev.pointerId);
      rip.drag = { x: ev.clientX, y: ev.clientY, raw0: rip.raw, id: ev.pointerId, moved: 0 };
      $(el === packSvg ? "grab-hint" : "vid-hint").style.display = "none";
      ev.preventDefault();
    });
    el.addEventListener("pointermove", ev => {
      if (!rip?.drag || rip.drag.id !== ev.pointerId || rip.done) return;
      const d = Math.hypot(ev.clientX - rip.drag.x, ev.clientY - rip.drag.y);
      rip.drag.moved = Math.max(rip.drag.moved, d);
      const progress = Math.min(1, rip.drag.raw0 + d / Math.min(215, el.clientWidth * 0.64));
      if (progress > rip.raw + 0.08) SFX.crinkle();
      rip.raw = Math.max(progress, rip.raw);
    });
    el.addEventListener("pointerup", ev => {
      if (!rip?.drag || rip.drag.id !== ev.pointerId) return;
      const complete = rip.drag.moved < 9 || rip.raw > 0.42;
      rip.drag = null;
      if (complete && !rip.done) autoRip();
    });
    el.addEventListener("lostpointercapture", ev => { if (rip?.drag?.id === ev.pointerId) rip.drag = null; });
  }

  // An engraved mark identifies a card while the painted face is loading
  // or if the connection fails. The full effect is always readable.
  const marks = {
    spire: "tower", bell: "bell", pyre: "flame", frost: "moon", gallows: "skull", font: "heart",
    hellfire: "flame", twin: "cards", cadence: "bell", pierce: "arrow", axe: "skull", chill: "moon",
    storm: "dash", boots: "dash", chalice: "heart", magnet: "flame", ward: "wall", thorns: "tower",
    brand: "skull", vial: "heart", draught: "dash", candle: "flame", seal: "cards",
  };
  function card(pull, index) {
    const def = G.CARD[pull.id], rarity = G.RARITIES[pull.rarityIdx], fx = Cards.effect(run, pull);
    const el = document.createElement("button");
    const combo = Cards.synergyHints(run, def.id);
    const match = combo.find(syn => syn.needs.every(id => id === def.id || run.owned[id]));
    const other = combo[0]?.needs.find(id => id !== def.id);
    const bonus = match ? "✦ " + match.name : fx.tower?.level === G.PACK.traitLevel ? "Lv 4 · " + G.TRAITS[pull.id] :
      other ? "Pairs with " + G.CARD[other].name : run.owned[pull.id] ? "Already taken ×" + run.owned[pull.id] : "";
    const type = fx.tower?.level > 1 ? "upgrade" : def.kind;
    el.className = "gcard" + (pull.foil ? " foil" : ""); el.disabled = true;
    el.style.setProperty("--rarity", rarity.color);
    el.style.setProperty("--tilt", (index - (run.pack.length - 1) / 2) * 3.4 + "deg");
    el.innerHTML = '<span class="inner"><span class="face back"></span><span class="face front">' +
      '<span class="art"><svg aria-hidden="true" viewBox="0 0 100 100">' +
      '<path stroke="#94724c" stroke-width=".58" d="M50 2 98 50 50 98 2 50Z M50 6 94 50 50 94 6 50Z"/>' +
      '<use x="27" y="27" width="46" height="46" href="#i-' + (marks[def.id] || "cards") + '"/></svg>' +
      '<img fetchpriority="high" alt=""><kbd>' + (index+1) + '</kbd></span>' +
      '<span class="cbody"><span class="crar">' + rarity.name + ' · ' + type + '</span>' +
      '<span class="cname">' + def.name + '</span><span class="cstat">' + fx.text + '</span>' +
      (fx.tower ? '<span class="creach">' + Cards.towerReach(Cards.towerStats(fx.tower)) + '</span>' : '') +
      '<span class="cblurb">' + (match ? match.desc : def.blurb) + '</span>' +
      '<span class="pair' + (match ? ' matched' : '') + '">' + bonus + '</span></span></span></span>';
    const painting = el.querySelector("img");
    const sketch = window.RoadSketches?.[def.art];
    if (sketch) {
      painting.parentElement.dataset.tower = pull.id;
      painting.parentElement.style.setProperty("--portrait", 'url("' + sketch.url + '")');
    }
    painting.onload = () => painting.classList.add("painted");
    painting.src = def.art;
    el.onclick = () => select(index);
    return el;
  }
  const ask = $("pack-ask");
  const goals = $("pack-goals");
  let help = null;
  function explain(long) {
    if (!ready || chosen || ask.hidden || !modal.open) return;
    const reading = long ? help?.late : help?.now;
    const prompt = $("pack-prompt");
    ask.setAttribute("aria-pressed", String(!!reading));
    goals.hidden = !help?.late;
    $("pack-now").setAttribute("aria-pressed", String(!long));
    $("pack-end").setAttribute("aria-pressed", String(long));
    $("pack-ask-label").textContent = reading ? "Hide advice" : "Ask the Double";
    tray.toggleAttribute("data-long", !!long);
    for (const [i, card] of Array.from(tray.children).entries()) {
      const marked = reading?.index === i;
      card.classList.toggle("favored", marked);
      if (marked) card.setAttribute("aria-describedby", "pack-prompt");
      else card.removeAttribute("aria-describedby");
    }
    if (reading) {
      const name = G.CARD[run.pack[reading.index].id].name;
      let message = reading.gap < .003 ? "A close call tonight." : "To " + reading.reason + " tonight.";
      if (long) message = reading.gap < .006 ? "A close call for the long road." : "To " + reading.reason + ".";
      prompt.textContent = name + " · " + message;
      sound("flip");
    } else prompt.textContent = "Take one. The rest burn.";
  }
  function consult() {
    if (!ready || chosen || ask.hidden || !modal.open) return;
    help = help ? null : RoadEmbers.advice(run);
    explain(false);
  }
  $("pack-now").onclick = () => explain(false);
  $("pack-end").onclick = () => explain(true);
  ask.onclick = consult;
  function enable() {
    if (ready) return;
    ready = true;
    for (const el of tray.children) { el.disabled = false; el.classList.add("flipped"); }
    // Move focus before hiding the reveal button, or key events can fall
    // through to the document and the numbered choices stop responding.
    tray.focus({ preventScroll: true });
    $("quick-reveal").hidden = true;
    $("pack-book").hidden = !run.collection.length;
    ask.hidden = !(run.road && settings.hints && RoadEmbers.ready);
    $("pack-prompt").textContent = "Take one. The rest burn.";
  }
  function showPackCards(quick = false) {
    if (revealed || !modal.open || chosen) return;
    clear(); revealed = true;
    wrapper.hidden = true; tray.hidden = false;
    $("pack-heading").textContent = run.packsOpened === 1 ? "Choose your first tower" : "Choose one card";
    $("pack-prompt").textContent = "";
    tray.classList.toggle("instant", quick);
    tray.style.setProperty("--count", run.pack.length);
    run.pack.forEach((pull, i) => {
      if (quick) return;
      const el = tray.children[i];
      el.style.setProperty("--delay", i * 100 + "ms");
      later(() => {
        el.classList.add("flipped");
        sound(pull.rarityIdx === 4 ? "toll" : "flip");
      }, 260 + i * 155);
    });
    if (quick) { sound("flip"); enable(); }
    else later(enable, 570 + (run.pack.length - 1) * 155);
  }
  function reveal() {
    if (chosen || !modal.open || ready) return;
    if (!revealed) showPackCards(true);
    else { clear(); tray.classList.add("instant"); enable(); }
  }
  function select(i) {
    if (!ready || chosen || !run.pack[i]) return;
    chosen = true;
    ask.hidden = goals.hidden = true; help = null;
    tray.removeAttribute("data-long");
    clear();
    $("pack-book").hidden = true;
    for (const [index, el] of [...tray.children].entries()) {
      el.disabled = true;
      el.classList.remove("favored");
      el.removeAttribute("aria-describedby");
      el.classList.add(i === index ? "chosen" : "burning");
    }
    sound("toll");
    $("pack-prompt").textContent = G.CARD[run.pack[i].id].name;
    later(() => {
      modal.close();
      const pull = run.takeCard(i);
      onTake(pull);
    }, settings.reduced || settings.fast ? 80 : 490);
  }
  function open(s) {
    if (!s.openPack()) return false;
    clear(); run = s; revealed = ready = chosen = false;
    ask.hidden = goals.hidden = true; help = null;
    tray.removeAttribute("data-long");
    ask.setAttribute("aria-pressed", "false");
    $("pack-ask-label").textContent = "Ask the Double";
    tray.hidden = true; wrapper.hidden = false;
    // The draft is fixed as soon as the pack opens. Fetch the
    // illustrations under the wrapper so the tear gives them a head start.
    tray.replaceChildren(...run.pack.map(card));
    wrapper.classList.remove("snapshake");
    $("quick-reveal").hidden = false;
    $("pack-book").hidden = true;
    $("pack-prompt").textContent = "";
    $("pack-heading").textContent = "Break the seal";
    $("foil-note").textContent = s.pack[0].foil ? "Foil pack  ·  +1 rarity" :
      s.packsOpened === 1 ? "The founding pack" : "Grimpack  ·  " + s.pack.length + " cards";
    modal.showModal(); modal.scrollTop = 0;
    if (settings.fast || settings.reduced) showPackCards(true);
    else resetRipAny();
    return true;
  }
  modal.addEventListener("cancel", e => { e.preventDefault(); reveal(); });
  $("quick-reveal").onclick = reveal;
  modal.addEventListener("keydown", e => {
    if ((e.code === "Space" || e.key === "Enter") && !ready) { e.preventDefault(); reveal(); }
    else if (e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey && !e.altKey && !ask.hidden && !e.repeat) {
      e.preventDefault(); consult();
    }
    else if (/^[1-5]$/.test(e.key) && !e.repeat) { e.preventDefault(); select(Number(e.key) - 1); }
  });
  return { open };
};
