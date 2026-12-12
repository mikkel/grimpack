/* Detail of one cast from the top game of the duel. The audio comes from
   the very same recording. Run record-hunt.js first, then add --hex. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");

async function prepare({ start, change }) {
  const cv = (width = 960, height = 640) => Object.assign(document.createElement("canvas"), { width, height });
  const film = cv(1024, 1728),
    g = film.getContext("2d", { alpha: false });
  const title = new Image(),
    artErrors = [];
  title.src = "assets/title-art.jpg";
  const views = { hunt: cv(), base: cv() },
    arenas = {};
  for (const h in views) {
    const a = (arenas[h] = GrimArena(views[h], { reduced: false, subdued: false }, (e) =>
      artErrors.push(e.target.src),
    ));
    a.prepare();
  }
  let on = false;
  const both = OneHex((h, kind, data, s) => {
    if (on && !["sound", "banner", "log", "shake"].includes(kind)) arenas[h].event(kind, data, s);
  });
  await Promise.all([
    title.decode(),
    ...["Cinzel", "Decor", "Source"].map((f) => document.fonts.load("700 36px " + f)),
  ]);
  let i = 0;
  while (both.hunt.s.wave < both.night || both.hunt.s.tick < start - 90) {
    if (++i > 90000) throw Error("The cast is missing");
    both.step();
    if (i % 1200 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  if (both.hunt.s.wave !== both.night || both.base.s.tick !== start - 90) throw Error("Wrong encounter");
  on = true;
  let tick = start - 90;
  function next() {
    both.step();
    tick++;
    for (const h in arenas) {
      arenas[h].tick(1 / 60);
      if (both[h].s.wave !== both.night) throw Error("Recording crossed dawn");
    }
  }
  const gold = "#ffc67c",
    linen = "#ffe9c4",
    blue = "#9cdef2";
  function label(v, x, y, font, color = linen, align = "left", width = 960) {
    g.font = "700 " + font;
    g.fillStyle = color;
    g.textAlign = align;
    if (g.measureText(v).width > width) throw Error("Title overflows " + v);
    g.fillText(v, x, y);
  }
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  function panel(h, y, n) {
    const side = both[h],
      s = side.s,
      old = h === "base",
      ink = old ? blue : gold;
    const outcome = n >= 453;
    const state = outcome ? (old ? "Survived all 10 nights" : "Fell on Night 7") : Math.ceil(s.player.hp) + " HP";
    label(old ? "One cast changed" : "Hunting pack", 32, y + 39, "38px Cinzel", ink);
    label(state, 992, y + 38, "34px Source", linen, "right", 410);
    const top = y + 58;
    arenas[h].render(s, { fps: 30, mouse: { inside: false } });
    const view = views[h],
      w = 492 + (960 - 492) * smooth((n - 275) / 56),
      height = (w * 2) / 3;
    g.save();
    g.beginPath();
    g.rect(32, top, 960, 640);
    g.clip();
    g.translate(32, top);
    g.scale(960 / w, 960 / w);
    g.translate(0, height - 640);
    g.drawImage(view, 0, 0, 960, 640);
    // Identify the real caster until launch, then follow its actual
    // first bolt. The ring ends the instant that bolt is removed.
    const e = s.enemies.find((e) => e.id === both.caster);
    const b = side.bolt;
    const point = b ? (b.dead ? null : b) : e;
    if (point && !point.hiddenNow && n < 272) {
      g.save();
      g.translate(point.x, point.y);
      const r = b ? 14 : 28;
      // A dark edge keeps the brackets distinct against bright spells.
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        g.moveTo(Math.cos(a - 0.51) * r, Math.sin(a - 0.51) * r);
        g.arc(0, 0, r, a - 0.51, a + 0.51);
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      }
      g.lineWidth = 5;
      g.strokeStyle = "#120804d6";
      g.stroke();
      g.lineWidth = 2.4;
      g.strokeStyle = old ? "#a9eeff" : "#ffcf7f";
      g.stroke();
      g.restore();
    }
    if (!b && e && tick >= both.tick && e.aimAngle != null) {
      const d = 224,
        x = e.x + Math.cos(e.aimAngle) * d,
        y = e.y + Math.sin(e.aimAngle) * d;
      g.lineWidth = 1.45;
      g.strokeStyle = ink;
      g.setLineDash([4, 3]);
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(x, y);
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();
    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.strokeRect(31.5, top - 0.5, 961, 641);
    if (n >= 84 && n < 296) {
      const badge = n >= 226 ? (old ? "Miss" : "−14 HP") : side.log.aim.used + "°";
      g.fillStyle = "rgba(15,8,6,.91)";
      g.fillRect(793, top + 20, 178, 65);
      label(badge, 882, top + 67, "42px Source", ink, "center", 171);
    }
    if (outcome && !old) {
      g.fillStyle = "#0e0806e0";
      g.fillRect(32, top + 449, 960, 108);
      label("Defeated by a wraith", 512, top + 516, "36px Cinzel", gold, "center");
    }
  }
  const bg = cv(1024, 1728);
  g.fillStyle = "#0d0807";
  g.fillRect(0, 0, 1024, 1728);
  g.globalAlpha = 0.24;
  g.drawImage(title, 0, -172, 1024, (1024 * title.height) / title.width);
  g.globalAlpha = 1;
  const shade = g.createLinearGradient(0, 0, 0, 300);
  shade.addColorStop(0, "#09050533");
  shade.addColorStop(1, "#0d0807");
  g.fillStyle = shade;
  g.fillRect(0, 0, 1024, 1000);
  label("Grimpack", 32, 67, "50px Decor", gold);
  label("One hex", 32, 117, "40px Cinzel");
  label("The ParticleGAN knight", 992, 60, "34px Cinzel", linen, "right");
  g.fillStyle = "#80492e";
  g.fillRect(32, 138, 960, 1);
  bg.getContext("2d").drawImage(film, 0, 0);
  window.hexFrame = (n) => {
    const target = n < 300 ? start + Math.floor(n / 2) : change + 2 * (n - 300);
    while (tick < target) next();
    if (artErrors.length) throw Error(artErrors.join(","));
    g.drawImage(bg, 0, 0);
    label(
      "#" + both.seed + "   ·   Night 7   ·   " + (n < 300 ? "¼ speed" : "Full speed"),
      992,
      111,
      "31px Source",
      gold,
      "right",
    );
    panel("hunt", 151, n);
    panel("base", 872, n);
    const lines =
      n < 84
        ? ["Same pack. Same knight. Same seed.", "Watch for the ring on the left."]
        : n < 152
          ? ["The cultist shifts its aim by 8.4°.", "Below, only this cast keeps its original aim."]
          : n < 226
            ? ["The bolts are in flight.", "The knight tries to dodge in each fight."]
            : n < 308
              ? ["The upper hex hits for 14 damage.", "The same spell misses below."]
              : n < 433
                ? ["Both packs keep hunting.", "Each knight reacts to its own fight."]
                : ["A wraith finishes the knight above.", "With one cast changed, the knight wins below."];
    label(lines[0], 512, 1637, "40px Source", gold, "center");
    label(lines[1], 512, 1685, "34px Source", linen, "center");
    return film.toDataURL("image/jpeg", 0.969).split(",")[1];
  };
  window.hexFinish = () => {
    on = false;
    return both.finish();
  };
}

module.exports = async function render(p, dir, proof, encode) {
  const out = path.join(dir, "hex");
  fs.mkdirSync(out, { recursive: true });
  const take = JSON.parse(fs.readFileSync(path.join(dir, "take.json")));
  const { rate, start: origin } = take.clip;
  const start = 1100,
    change = 1250,
    end = 1730;
  const stats = require("./one-hex")().finish();
  assert.equal(stats.seed, take.seed);
  assert.equal(stats.night, take.fall.night);
  assert.equal(stats.hunt.at, take.fall.tick);
  assert.equal(stats.hunt.hurt[0].at, 1210);
  assert.ok(stats.hunt.hurt[0].primary && stats.hunt.hurt[0].damage === 14);
  assert.equal(stats.hunt.aim.change, -8.4);
  assert.equal(stats.hunt.cause, "Wraith");
  assert.equal(stats.base.hurt.length, 0);
  assert.equal(stats.base.phase, "win");
  assert.ok(origin <= start && take.clip.end >= end && rate === 48000);
  await p.addScriptTag({ path: path.join(__dirname, "one-hex.js") });
  await p.evaluate(prepare, { start, change });
  await p.waitForLoadState("networkidle");
  for (let n = 0; n < 540; n += proof ? 10 : 1) {
    const img = await p.evaluate((i) => hexFrame(i), n);
    fs.writeFileSync(path.join(out, String(n).padStart(4, "0") + ".jpg"), Buffer.from(img, "base64"));
  }
  const browser = await p.evaluate(() => hexFinish());
  assert.deepEqual(browser, stats);
  fs.writeFileSync(path.join(out, "decision.json"), JSON.stringify(stats, null, 2) + "\n");
  console.log("One hex reproduced on both clocks", stats.hunt.angles, stats.base.angles, stats.hunt.hurt);
  if (proof) return;
  // A half-speed resample and a half-tempo stretch follow the slow
  // motion. Cut back to the original soundtrack at frame 300.
  const sample = (t) => Math.round(((t - origin) * rate) / 60);
  const graph =
    "[0:a]asplit[a][b];" +
    "[a]atrim=start_sample=" +
    sample(start) +
    ":end_sample=" +
    sample(change) +
    ",asetpts=PTS-STARTPTS,asetrate=24000,aresample=48000,atempo=0.5,apad,atrim=end_sample=480000,afade=t=out:st=9.85:d=0.15[slow];" +
    "[b]atrim=start_sample=" +
    sample(change) +
    ":end_sample=" +
    sample(end) +
    ",asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.15[fast];[slow][fast]concat=n=2:v=0:a=1[out]";
  const job = spawnSync(
    "ffmpeg",
    [
      "-nostdin",
      "-y",
      "-v",
      "error",
      "-f",
      "f32le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-i",
      "../sound.f32",
      "-filter_complex",
      graph,
      "-map",
      "[out]",
      "-f",
      "f32le",
      "sound.f32",
    ],
    { cwd: out, stdio: "inherit" },
  );
  if (job.error) throw job.error;
  assert.equal(job.status, 0);
  assert.equal(fs.statSync(path.join(out, "sound.f32")).size, 48000 * 18 * 8);
  encode(out, 18, "hex", "hex");
};
