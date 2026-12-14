/* Browser checks for the Bell Road. Use the normal UI for the draft,
   placement, map and save slot. Fast-forward only via ordinary knight
   inputs to the very same 60 Hz engine. No test hooks ship in the game. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const base = new URL(process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")));
const url = new URL("?mode=vigil&seed=100", base);
const browser = process.env.BROWSER || "chromium";
const errors = [];
const shots = process.env.SHOTS;
async function shot(p, id) {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, browser + "-" + id + ".jpg"), quality: 90 });
}
async function open(p) {
  await p.goto(url.href, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(
    () => window.GrimEngine && !document.getElementById("title-screen").hasAttribute("inert"),
  );
  await p.evaluate(() => document.fonts.ready);
  assert.ok(await p.evaluate(() => !!window.RoadPlayer));
  await p.evaluate(() => {
    const create = GrimEngine.create;
    GrimEngine.create = (opts) => {
      let steering = {};
      const s = (window.live = create(opts));
      const step = s.step;
      const pilot = (window.pilot = RoadPlayer.create("reader"));
      s.step = (input) => {
        if (!window.skipBattle || s.phase !== "wave") return step(input);
        for (let i = 0; i < 400 && s.phase === "wave"; i++) {
          if (s.tick % pilot.interval === 0) steering = pilot.steer(s);
          step(steering);
          steering.dash = steering.knell = false;
        }
      };
      return s;
    };
  });
}
async function page(b, touch) {
  const p = await b.newPage({
    hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1380, height: 900 },
  });
  const timeout = +process.env.PW_TIMEOUT || 30000;
  p.setDefaultTimeout(timeout);
  p.setDefaultNavigationTimeout(Math.max(timeout, 60000));
  p.on("pageerror", (e) => {
    errors.push(e.stack);
    console.error(e.message);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.addInitScript(() =>
    localStorage.setItem("grimpack-settings", JSON.stringify({ muted: true, mapAnimation: false, packAnimation: false, reduced: true })),
  );
  await open(p);
  return p;
}
async function windows(p, night) {
  const dimensions = process.env.SMOKE
    ? [
        [390, 844],
        [1280, 720],
      ]
    : [
        [320, 568],
        [360, 740],
        [390, 844],
        [430, 932],
        [568, 320],
        [667, 375],
        [844, 390],
        [768, 1024],
        [1024, 768],
        [1280, 720],
        [1380, 900],
        [1920, 1080],
      ];
  for (const [width, height] of dimensions) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const check = await p.evaluate(() => {
      const test = (id) => {
        const b = document.querySelector(id),
          r = b.getBoundingClientRect();
        return b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2));
      };
      const pins = [...document.querySelectorAll("#stones [aria-pressed]")];
      const all = pins.map((pin) => test('[data-point="' + pin.dataset.point + '"]'));
      return {
        go: test("#road-travel"),
        pins: all,
        steps: document.querySelectorAll(".milestone").length,
        wide: document.documentElement.scrollWidth > innerWidth + 1,
        ...(document.documentElement.scrollWidth > innerWidth + 1
          ? {
              overflow: [...document.querySelectorAll("body>*:not(dialog),#app *")]
                .map((e) => [e.id || e.className + "", Math.round(e.getBoundingClientRect().right)])
                .filter((r) => r[1] > innerWidth + 1)
                .slice(0, 14),
            }
          : {}),
        texts:
          document.getElementById("road-side").scrollWidth - document.getElementById("road-side").clientWidth,
      };
    });
    const label = [browser, night, width, height, JSON.stringify(check)].join(" ");
    await shot(p, night + "-" + width);
    assert.ok(
      !check.wide &&
        check.texts <= 2 &&
        check.go &&
        check.steps === 21 &&
        check.pins.length &&
        check.pins.every(Boolean),
      label,
    );
  }
  await p.setViewportSize({ width: 1380, height: 900 });
}
async function point(p, spot, touch = false) {
  const box = await p.locator("#game").boundingBox();
  const x = box.x + (box.width * spot.x) / 960,
    y = box.y + (box.height * spot.y) / 640;
  if (touch) await p.touchscreen.tap(x, y);
  else await p.mouse.click(x, y);
}
async function resume(p) {
  const old = await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil"));
  assert(old);
  await open(p);
  await p.waitForSelector("#resume-road");
  await p.click("#resume-road");
  await p.waitForFunction(() => !!window.live);
  const saved = await p.evaluate(() => live.checkpoint(live.history));
  assert.deepEqual(JSON.parse(saved), JSON.parse(old), "slot changed when restored");
}
async function consult(p, touch) {
  const expected = await p.evaluate(() => {
    const hand = live.pack.map(({ id, rarityIdx }) => [id, rarityIdx]);
    const prediction = RoadEmbers.compare(live);
    return { id: prediction.index, hand, ashes: live.ashes };
  });
  if (touch) await p.tap("#pack-ask");
  else await p.keyboard.press("h");
  await p.waitForSelector(".gcard.favored");
  const seen = await p.evaluate(() => ({
    id: [...document.querySelectorAll(".gcard")].findIndex((c) => c.classList.contains("favored")),
    hand: live.pack.map(({ id, rarityIdx }) => [id, rarityIdx]),
    ashes: live.ashes,
  }));
  assert.deepEqual(seen, expected);
  assert.match(await p.textContent("#pack-prompt"), /tonight/);
  assert.equal(await p.locator(".gcard.favored:enabled").count(), 1);
  await shot(p, touch ? "touch-advice" : "pack-advice");
  const last = await p.evaluate(() => RoadEmbers.advice(live).late?.index ?? null);
  if (last != null) {
    await p.click("#pack-end");
    assert.equal(await p.getAttribute("#pack-end", "aria-pressed"), "true");
    assert.equal(await p.locator("#pack-cards[data-long] .gcard.favored:enabled").count(), 1);
    assert.equal(
      await p.evaluate(() =>
        Array.from(document.querySelectorAll(".gcard")).findIndex((c) => c.classList.contains("favored")),
      ),
      last,
    );
    assert.deepEqual(
      await p.evaluate(() => live.pack.map(({ id, rarityIdx }) => [id, rarityIdx])),
      expected.hand,
    );
    assert.equal(await p.evaluate(() => live.ashes), expected.ashes);
    await shot(p, touch ? "touch-long" : "pack-long");
    if (touch) {
      const viewport = p.viewportSize();
      for (const [width, height] of [
        [320, 568],
        [568, 320],
        [844, 390],
      ]) {
        await p.setViewportSize({ width, height });
        const outside = await p.evaluate(async () => {
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return Array.from(document.querySelectorAll("#pack-modal button"))
            .filter((button) => {
              const r = button.getBoundingClientRect();
              return r.width && (r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight);
            })
            .map((button) => button.id || "card");
        });
        assert.deepEqual(outside, [], "Draft controls at " + width + " × " + height);
      }
      await p.setViewportSize(viewport);
    }
    await p.click("#pack-now");
    assert.equal(await p.getAttribute("#pack-now", "aria-pressed"), "true");
    assert.equal(
      await p.evaluate(() =>
        Array.from(document.querySelectorAll(".gcard")).findIndex((c) => c.classList.contains("favored")),
      ),
      expected.id,
    );
  } else assert.ok(await p.isHidden("#pack-goals"));
  await p.click("#pack-ask");
  assert.ok(await p.isHidden("#pack-goals"));
  assert.equal(await p.locator(".gcard.favored").count(), 0);
  assert.equal(await p.getAttribute("#pack-ask", "aria-pressed"), "false");
}
async function card(p) {
  await p.waitForSelector(".gcard:enabled");
  const at = await p.evaluate(() => {
    let index;
    try {
      pilot.build(live, (action, i) => {
        if (action !== "takeCard") throw Error("Expected draft");
        index = i;
        throw 1;
      });
    } catch (e) {
      if (e !== 1) throw e;
    }
    return index;
  });
  await p.locator(".gcard").nth(at).click();
  await p.waitForFunction(() => live.phase === "build");
}
async function upgrades(p) {
  // Early ringing on the second night gives a single draft. Place a new
  // tower first if the pilot chose one, just as a human must before moving.
  while (await p.evaluate(() => live.hand.length)) {
    const tip = await p.evaluate(() => RoadCouncil.advise(live, live.hand[0])[0]);
    assert(tip);
    await point(p, tip);
    await p.waitForFunction(() => !live.hand.length);
  }
  const before = await p.evaluate(() => live.checkpoint(live.history));
  await p.waitForSelector("#forge-open");
  await p.keyboard.press("u");
  await p.waitForSelector("#menu[open] .forge-list");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [1380, 900],
  ]) {
    await p.setViewportSize({ width, height });
    const overflow = await p.evaluate(() => {
      const box = document.getElementById("menu");
      return Math.max(box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth);
    });
    assert.ok(overflow <= 1, "Tower upgrades exceed the screen at " + width);
    await shot(p, "upgrades-" + width);
  }
  await p.click("[data-move='0']");
  await p.waitForSelector(".slot.selected");
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => live.checkpoint(live.history)), before);
  await p.click("#forge-open");
  const buy = p.locator("#menu[open] [data-improve]:enabled").first();
  const i = Number(await buy.getAttribute("data-improve"));
  const [ash, level, cost] = await p.evaluate(
    (i) => [live.ashes, live.towers[i].level, GRIM.PACK.upgradeCosts[live.towers[i].level - 1]],
    i,
  );
  await buy.click();
  await p.waitForSelector("#menu[open]", { state: "detached" });
  await resume(p);
  assert.deepEqual(await p.evaluate((i) => [live.ashes, live.towers[i].level], i), [ash - cost, level + 1]);
}
async function drive(p, n) {
  await p.evaluate(() => {
    // Stop before begin so that the UI captures and saves the actual build.
    pilot.build(live, (cmd, ...args) => {
      if (cmd !== "begin" && !live[cmd](...args)) throw Error("Unplayable build " + cmd);
    });
    window.skipBattle = true;
    const b = document.getElementById("btn-barrier");
    b.click();
    b.click();
  });
  await p.click("#btn-begin");
  await p.waitForSelector("#pilgrimage[open],#end-screen[open]");
  const out = await p.evaluate(() => [
    live.phase,
    live.wave,
    live.tick,
    live.map.name,
    live.lights.filter(Boolean).length,
    live.volley?.launches,
    live.volley?.cords,
  ]);
  console.log(browser, ...out);
  assert.equal(out[1], n);
  assert.equal(out[0], n === 10 ? "win" : "road");
}
async function inspectChain(p) {
  const saved = await p.evaluate(() => live.checkpoint());
  const wallState = () => p.evaluate(() => [live.map.barriers.length, live.freeBarriers, live.ashes]);
  const stats = await wallState();
  const start = Date.now();
  await p.tap("#find-post");
  await p.waitForSelector("#road-inspect.choosing[open]");
  assert.match(await p.innerText("#inspection"), /Set a chain/);
  assert.match(await p.innerText("#first-number"), /^\d+\.\d$/);
  assert.match(await p.innerText("#second-number"), /^\d+%$/);
  console.log(browser, "Chain table", Date.now() - start, "ms", await p.innerText("#field-name"));
  const screen = p.locator("#road-inspect canvas");
  const box = await screen.boundingBox();
  await p.touchscreen.tap(box.x + 2, box.y + 2);
  assert.ok(await p.isDisabled("#post-use"));
  await p.tap("#post-clear");
  await p.keyboard.press("1");
  assert.ok(await p.isEnabled("#post-use"));
  if (await p.isVisible("#field-choices button:nth-child(2)")) {
    await p.keyboard.press("2");
    assert.match(await p.innerText("#post-site"), /Crosses/);
  }
  await shot(p, "chain-scout");
  if (await p.isVisible("#field-choices button:nth-child(3)")) {
    await p.tap("#field-choices button:nth-child(3)");
    assert.match(await p.innerText("#post-sight"), /Turns/);
    await shot(p, "chain-detour");
  }
  assert.equal(await p.evaluate(() => live.checkpoint()), saved);
  await p.keyboard.press("h");
  await p.waitForSelector("#road-inspect[open]", { state: "detached" });
  assert.equal(await p.evaluate(() => live.checkpoint()), saved);
  await p.keyboard.press("h");
  await p.waitForSelector("#road-inspect.choosing[open]");
  await screen.focus();
  await p.keyboard.press("ArrowRight");
  assert.ok(await p.isDisabled("#post-use"));
  await p.keyboard.press("Enter");
  await p.tap("#post-clear");
  await p.tap("#post-use");
  await p.waitForFunction(() => live.map.barriers.length === 1);
  assert.deepEqual(await wallState(), [1, stats[1] - 1, stats[2]]);
  const stake = await p.evaluate(() => {
    const [b] = live.map.barriers;
    return Procession.foot(b.c, b.r);
  });
  await p.tap("#btn-barrier");
  await point(p, stake, true);
  await p.waitForFunction(() => live.map.barriers.length === 0);
  assert.deepEqual(await wallState(), stats);
  await p.tap("#btn-barrier");
}
// The same fork offers a heal and ash. Keep the real first night and
// vary the wound to check rounding and both prices on a restored save.
async function prices(b) {
  const p = await page(b, true);
  const { dawn } = require("./road/reel.js").retrieve(1, 2, "vigil")[1];
  const s = require("../engine.js").create({ checkpoint: dawn });
  s.player.hp = 41.2;
  await p.evaluate((data) => localStorage.setItem("grimpack-road-v1-vigil", data), s.checkpoint(s.history));
  await resume(p);
  await p.waitForSelector("#pilgrimage[open]");
  const before = await p.evaluate(() => live.checkpoint());
  assert.match(await p.innerText("#road-price"), /Mend from 42 to 74 health/);
  await p.tap("#fork button:nth-child(2)");
  assert.ok(
    (await p.innerText("#road-price")).includes(
      "Take 28 ash for a total of " + (s.ashes + 28) + ". A pack costs " + s.packCost + ".",
    ),
  );
  await p.tap("#summon");
  const noCoin = "Enter with " + s.ashes + " ash instead of " + (s.ashes + 28) + ".";
  const noHeal = "Enter with 42 health instead of 74.";
  assert.ok((await p.innerText("#road-price")).includes(noCoin));
  assert.match(await p.getAttribute("#fork button:first-child", "aria-label"), /Ring early instead of Pilgrim/);
  await p.tap("#fork button:first-child");
  assert.ok((await p.innerText("#road-price")).includes(noHeal));
  await shot(p, "sacrifice");
  await p.tap("#weigh");
  await p.waitForSelector("#crossroads");
  const cost = await p.locator("#compare-floors .future").allTextContents();
  assert.ok(cost[0].includes(noHeal) && cost[1].includes(noCoin));
  assert.equal(await p.evaluate(() => live.checkpoint()), before);
  await p.keyboard.press("Escape");
  await p.tap("#summon");
  await p.tap("#road-travel");
  await p.waitForSelector(".gcard:enabled");
  const hp = await p.evaluate(() => live.player.hp);
  assert.equal(Math.ceil(hp), 74);
  await p.close();
}
async function mobile(b) {
  const p = await page(b, true);
  await p.tap("#btn-start");
  await p.tap('#stones [data-point="3.0"]');
  await p.tap("#pin-road");
  assert.equal(await p.evaluate(() => live.road.mark), "3.0");
  await p.tap("#road-travel");
  await p.waitForSelector(".gcard:enabled");
  if (await p.evaluate(() => RoadEmbers.ready)) await consult(p, true);
  const before = await p.evaluate(() => live.pack.map(({ id, rarityIdx }) => [id, rarityIdx]));
  await resume(p);
  await p.waitForSelector("#stones .goal");
  assert.equal(await p.evaluate(() => live.road.mark), "3.0");
  await p.tap("#show-mark");
  await p.tap("#pin-road");
  assert.equal(await p.evaluate(() => live.road.mark), undefined);
  await p.tap("#road-travel");
  await p.waitForSelector(".gcard:enabled");
  assert.deepEqual(await p.evaluate(() => live.pack.map(({ id, rarityIdx }) => [id, rarityIdx])), before);
  await p.locator(".gcard").first().tap();
  await p.waitForFunction(() => live.hand.length === 1);
  const candidate = await p.evaluate(() => RoadCouncil.advise(live, live.hand[0])[0]);
  assert(candidate);
  await shot(p, "touch-omen");
  const packState = await p.evaluate(() => live.checkpoint());
  await p.tap("#find-post");
  await p.waitForSelector("#road-inspect.choosing[open]");
  await p.tap("#field-choices button:nth-child(2)");
  assert.match(await p.innerText("#second-number"), /%$/);
  await shot(p, "touch-positions");
  await p.keyboard.press("h");
  await p.waitForSelector("#road-inspect[open]", { state: "detached" });
  assert.equal(await p.evaluate(() => live.checkpoint()), packState);
  await point(p, candidate, true);
  await p.waitForFunction(() => live.towers.length === 1);
  assert.deepEqual(await p.evaluate(() => [live.towers[0].x, live.towers[0].y]), [candidate.x, candidate.y]);
  await p.tap("#hand button:first-child");
  await p.tap("#find-post");
  await p.waitForSelector("#road-inspect.choosing[open]");
  const map = await p.locator("#road-inspect canvas").boundingBox();
  await p.touchscreen.tap(map.x + 2, map.y + 2);
  assert.ok(await p.isDisabled("#post-use"));
  await p.tap("#post-clear");
  assert.match(await p.innerText("#post-use"), /keep here/i);
  const oldPost = await p.evaluate(() => live.checkpoint());
  await p.tap("#post-use");
  assert.equal(await p.evaluate(() => live.checkpoint()), oldPost);
  await p.tap("#btn-barrier");
  if (await p.evaluate(() => RoadChains.ready)) await inspectChain(p);
  const stake = await p.evaluate(
    () =>
      GrimCrossing.stakes(live)[0] ||
      Array.from({ length: 384 }, (_, k) => ({ c: k % 24, r: Math.floor(k / 24) }))
        .filter((p) => !live.barrierError(p.c, p.r))
        .map((p) => Procession.foot(p.c, p.r))[0],
  );
  await point(p, stake, true);
  await p.waitForFunction(() => live.map.barriers.length === 1);
  await resume(p);
  assert.equal(await p.evaluate(() => live.map.barriers.length), 1);
  if (await p.evaluate(() => RoadGarrison.ready)) {
    // A single tower can already play as a team with a stake.
    const before = await p.evaluate(() => live.checkpoint());
    await p.tap("#hand button:first-child");
    await p.tap("#find-post");
    const team = p.locator("#field-choices button:nth-child(4)");
    await team.tap();
    assert.equal(await team.getAttribute("aria-pressed"), "true");
    assert.match(await p.innerText("#first-goal"), /team/i);
    assert.match(await p.innerText("#post-sight"), /lane coverage/);
    assert.match(await p.innerText("#field-name"), /^Team · (?:[2-9]|1[0-8]) posts$/);
    assert.equal(await p.isDisabled("#post-use"), false);
    const left = await p.innerText("#first-number");
    const right = await p.innerText("#second-number");
    await shot(p, "touch-team");
    await p.keyboard.press("1");
    await p.keyboard.press("4");
    assert.equal(await p.innerText("#first-number"), left);
    assert.equal(await p.innerText("#second-number"), right);
    await p.keyboard.press("h");
    await p.waitForSelector("#road-inspect[open]", { state: "detached" });
    assert.equal(await p.evaluate(() => live.checkpoint()), before);
    await p.keyboard.press("Escape");
  }
  await p.tap("#btn-barrier");
  await point(p, stake, true);
  await p.waitForFunction(() => !live.map.barriers.length);
  await p.tap("#btn-pause");
  await p.tap("#see-atlas");
  await p.waitForSelector("#pilgrimage[open]");
  await p.tap("#road-travel");
  await p.waitForFunction(() => live.phase === "build");
  await p.tap("#btn-begin");
  await p.waitForFunction(() => live.tick > 8);
  await resume(p);
  assert.equal(await p.evaluate(() => live.phase), "build");
  await p.tap("#btn-pause");
  await p.tap("#rest-here");
  await shot(p, "saved");
  await p.tap("#btn-start");
  await p.waitForSelector("#start-over");
  await p.tap("#resume");
  await p.tap("#resume-road");
  await p.tap("#btn-pause");
  await p.tap('#menu [data-page="leave"]');
  await p.tap("#abandon");
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil")), null);
  await p.close();
}
async function departures(p) {
  const before = await p.evaluate(() => {
    window.skipBattle = false;
    window.lastKnight = window.live;
    return JSON.stringify([
      live.stats,
      live.phase,
      live.road.track,
      localStorage.getItem("grimpack-road-v1-vigil"),
      localStorage.getItem("grimpack-records"),
    ]);
  });
  assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil-forks")), null);
  await p.click("#end-roads");
  await p.waitForSelector("#other-roads[open] .other-option");
  assert.equal(await p.inputValue("#other-night"), "9");
  assert.equal(await p.locator("#other-cards article").count(), 2);
  assert.equal(await p.locator("#other-cards .other-option").count(), 4);
  const active = await p.evaluate(() => +BellRoad.trace(lastKnight.road).slice(-1));
  assert.equal(await p.getAttribute("#other-cards .yours", "data-index"), String(active));
  const branches = await p.locator("#other-night option").count();
  assert.equal(branches, 7);
  await p.selectOption("#other-night", "8");
  await p.waitForSelector("#other-roads[open] .other-option");
  await p.selectOption("#other-night", "9");
  await p.waitForFunction(
    () => document.querySelectorAll("#other-roads .lives,#other-roads .lost").length === 4,
    null,
    { timeout: 180000 },
  );
  await shot(p, "untaken");
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [768, 1024],
    [1380, 900],
  ]) {
    await p.setViewportSize({ width, height });
    const out = await p.evaluate(() => {
      const b = document.querySelector("#other-roads");
      return [b.clientWidth, b.scrollWidth, b.clientHeight, b.scrollHeight];
    });
    assert.ok(out[0] >= out[1] - 1, out);
    await shot(p, "untaken-" + width);
  }
  await p.click('#other-cards .other-option[data-index="' + (active ^ 1) + '"]');
  await p.waitForSelector("#app[data-practice=watch]");
  await p.waitForFunction(() => live.tick > 2);
  await p.keyboard.press("ArrowDown");
  await p.waitForSelector("#app[data-practice=play]");
  await p.click("#btn-pause");
  await p.click("#end-practice");
  await p.waitForSelector("#other-roads[open]");
  assert.equal(await p.locator("#other-roads .lives,#other-roads .lost").count(), 4);
  // Branch from the player's own history. Return to the same decision
  // after visiting the old build, with every result still available.
  await p.click("#other-cross");
  await p.click("#trial-go");
  await p.waitForSelector("#pilgrimage[open]");
  assert.equal(await p.evaluate(() => live.wave),8);
  assert.match(await p.innerText("#road-label"),/9–10/);
  await p.click("#road-options");
  await p.click("#exit-fork");
  await p.waitForSelector("#other-roads[open]");
  assert.equal(await p.inputValue("#other-night"), "9");
  assert.equal(await p.locator("#other-night option").count(),7);
  assert.equal(await p.locator("#other-roads .lives,#other-roads .lost").count(),4);
  await p.click("#other-finish");
  await p.waitForSelector("#end-screen[open]");
  const after = await p.evaluate(() => {
    window.live = lastKnight;
    return JSON.stringify([
      live.stats,
      live.phase,
      live.road.track,
      localStorage.getItem("grimpack-road-v1-vigil"),
      localStorage.getItem("grimpack-records"),
    ]);
  });
  assert.equal(after, before);
}
// Switch between the elite reinforcements without committing a route
// or revealing the next card. The choice of boss stays pinned.
async function inspectGuard(p, n) {
  const before = await p.evaluate(() => live.checkpoint());
  const waiting = await p.evaluate(() => live.road.shadows.length);
  const pending = await p.evaluate(() => live.road.offers.map((p) => p.passed.home));
  await p.click("#inspect-guard");
  await p.waitForSelector("#scouting.guard");
  assert.equal(await p.locator(".roll-call .bound").count(), waiting);
  assert.equal(await p.locator("#stones .debt-count").count(), waiting);
  assert.equal(await p.textContent(".roll-call .possible small"), "Would join from " + pending[0]);
  await p.keyboard.press("2");
  assert.equal(await p.textContent(".roll-call .possible small"), "Would join from " + pending[1]);
  await p.click("#muster-bell");
  assert.equal(await p.getAttribute("#summon", "aria-pressed"), "true");
  assert.equal(await p.locator(".roll-call .possible").count(), 0);
  assert.equal(await p.textContent(".roll-call .spared small"), "Called now from " + pending[1]);
  assert.equal(await p.locator(".bloodline.proposed").count(), 0);
  await p.keyboard.press("b");
  await p.keyboard.press("1");
  await shot(p, "guard-" + n);
  assert.equal(await p.locator(".bloodline.proposed").count(), 1);
  assert.equal(await p.evaluate(() => live.checkpoint()), before);
  await p.click("#close-scout");
  await p.click("#find-me");
}
async function climb(b) {
  const p = await page(b, false);
  await p.click("#btn-start");
  for (let n = 1; n <= 10; n++) {
    let planned;
    await p.waitForSelector("#pilgrimage[open]");
    if (n === 1 || n === 8) await windows(p, n);
    if (n === 1 || n === 6) {
      await p.click("#province");
      await p.waitForFunction(
        (a) => document.querySelector("#pilgrimage").dataset.looking === a,
        n === 1 ? "2" : "1",
      );
      await p.click("#find-me");
    }
    if (n === 2 || n === 8) {
      if (n === 2) {
        await p.click("#read-stone");
        assert.match(await p.innerText("#folio-entry"), /handprints/);
        await p.click("#resume");
        await p.click('#stones [data-point="3.0"]');
        assert.match(await p.innerText("#landmark"), /Only via Drowned Parish/);
        await p.click("#pin-road");
        assert.equal(await p.locator(".road-path.tracked").count(), 2);
        assert.equal(await p.locator("#fork button.leads").count(), 1);
        await shot(p, "marked");
      }
      await resume(p);
      await p.waitForSelector("#pilgrimage[open]");
      await p.keyboard.press("g");
      await p.waitForSelector("#menu[open]");
      assert.match(await p.innerText("#menu-content"), /At the fork/);
      await p.click("#resume");
      await p.keyboard.press("2");
      await p.waitForSelector('#fork button:nth-child(2)[aria-pressed="true"]');
      if (n === 2) assert.match(await p.innerText("#show-mark"), /Leaves The Bone Quay behind/);
      await p.keyboard.press("1");
      await p.waitForSelector('#fork button:first-child[aria-pressed="true"]');
      const before = await p.evaluate(() => live.checkpoint());
      await inspectGuard(p, n);
      if (n === 2) await p.click("#weigh");
      else await p.keyboard.press("c");
      await p.waitForSelector("#crossroads");
      assert.equal(await p.locator("#compare-floors canvas").count(), 2);
      assert.deepEqual(
        await p.locator("#compare-floors strong").allTextContents(),
        await p.evaluate(() => live.road.offers.map((q, i) => i + 1 + q.site.name)),
      );
      await shot(p, "compare-" + n);
      await p.keyboard.press("b");
      await p.waitForSelector('#both-early[aria-pressed="true"]');
      assert.equal(
        await p
          .locator("#compare-floors .future")
          .first()
          .innerText()
          .then((x) => x.includes("No blessing")),
        true,
      );
      if (await p.evaluate(() => RoadFates.ready)) {
        await p.keyboard.press("h");
        await p.waitForSelector("#road-counsel button");
        const pick = await p.evaluate(() => {
          const { best } = RoadFates.compare(live);
          return [best.site.name, String(!!best.called)];
        });
        await shot(p, "counsel-" + n);
        await p.locator("#road-counsel button").last().click();
        await p.waitForSelector("#road-recon");
        assert.equal(await p.innerText("#inspection"), pick[0]);
        assert.equal(await p.getAttribute("#summon", "aria-pressed"), pick[1]);
        await p.click("#also-weigh");
      }
      if ((await p.getAttribute("#both-early", "aria-pressed")) === "true") await p.click("#both-early");
      await p.keyboard.press("2");
      await p.waitForSelector("#road-recon");
      assert.equal(await p.getAttribute("#fork button:nth-child(2)", "aria-pressed"), "true");
      await p.keyboard.press("c");
      await p.locator("#compare-floors button").first().click();
      await p.click("#finish-inspect");
      assert.equal(await p.evaluate(() => live.checkpoint()), before);
      await p.click("#floor-preview");
      await p.waitForSelector("#road-inspect[open]");
      assert.equal(await p.locator("#road-recon li").count(), 2);
      assert.match(await p.locator("#road-recon li.thief").innerText(), /thief.*fire/i);
      await shot(p, "inspect-" + n);
      await p.click("#try-posts");
      await p.waitForSelector("#road-inspect.laying");
      await p.click("#post-crowd");
      assert.match(await p.innerText("#post-sight"), /damage|heal|boosted/);
      await p.keyboard.press("1");
      await p.keyboard.press("ArrowLeft");
      assert.equal(await p.evaluate(() => document.activeElement.tagName), "CANVAS");
      await p.keyboard.press("Enter");
      await p.click("#post-clear");
      await shot(p, "table-" + n);
      if (n === 2) {
        // Click a different perch through the same preview the player sees.
        const spot = await p.evaluate(() => {
          const v = GrimEngine.planTowers(live, live.road.offers[0]).view;
          const t = v.towers[0];
          return v.map.seats.find((o) => Math.hypot(o.x - t.x, o.y - t.y) > 65 && !v.towerError(t, o.x, o.y));
        });
        const box = await p.locator("#road-inspect canvas").boundingBox();
        await p.mouse.click(box.x + (box.width * spot.x) / 960, box.y + (box.height * spot.y) / 640);
        await p.click("#post-use");
        await p.waitForSelector("#posts-set");
        planned = await p.evaluate(() => live.road.layouts["2.0"]);
        assert.deepEqual(planned[0], [spot.x, spot.y]);
        await resume(p);
        await p.waitForSelector("#posts-set");
        await p.click("#floor-preview");
        assert.match(await p.innerText("#try-posts"), /Edit plan/);
      }
      await p.keyboard.press("Escape");
      await p.waitForSelector("#road-inspect[open]", { state: "detached" });
      await p.keyboard.press("b");
      assert.equal(await p.getAttribute("#summon", "aria-pressed"), "true");
      await p.click("#floor-preview");
      await p.waitForSelector("#road-inspect[open]");
      assert.equal(await p.locator("#road-recon li").count(), 3);
      await p.click("#finish-inspect");
      if (n === 8) await p.click("#summon");
    } else if (n > 1) {
      if (n === 3) {
        assert.equal(await p.evaluate(() => live.road.mark), "3.0");
        await p.click("#show-mark");
        await p.click("#pin-road");
        assert.equal(await p.locator("#stones .goal").count(), 0);
      }
      await p.evaluate(() => {
        if (live.road.offers.length < 2) return;
        const order = pilot.choose(live);
        document.querySelectorAll("#fork button")[live.road.offers.indexOf(order)].click();
      });
    }
    const chosen = await p.evaluate(() => document.querySelector("#stones .chosen").dataset.point);
    await shot(p, "road-" + n);
    await p.click("#road-travel");
    if (planned) {
      await p.waitForSelector(".gcard:enabled");
      assert.deepEqual(await p.evaluate(() => live.towers.map((t) => [t.x, t.y])), planned);
    }
    if (n === 3 && (await p.evaluate(() => RoadEmbers.ready))) {
      await p.waitForSelector(".gcard:enabled");
      await consult(p, false);
    }
    await card(p);
    if (n === 1) {
      const before = await p.evaluate(() => live.checkpoint());
      await p.keyboard.press("h");
      await p.waitForSelector("#road-inspect.choosing[open]");
      await p.keyboard.press("ArrowRight");
      assert.ok(await p.isDisabled("#post-use"));
      await p.keyboard.press("1");
      await shot(p, "positions");
      await p.keyboard.press("Escape");
      await p.waitForSelector("#road-inspect[open]", { state: "detached" });
      assert.equal(await p.evaluate(() => live.checkpoint()), before);
    }
    assert.equal(await p.evaluate(() => live.map.site.id), chosen);
    if (n === 2) {
      assert.deepEqual(
        await p.evaluate(() => [
          live.road.current.gift,
          live.road.shadows.length,
          live.road.current.band.length,
        ]),
        [null, 0, 2],
      );
    }
    if (n === 2) await upgrades(p);
    if (n === 5 || n === 10) await resume(p);
    await shot(p, "build-" + n);
    await drive(p, n);
    if (process.env.SMOKE && n === 2) break;
  }
  if (!process.env.SMOKE) {
    assert.equal(await p.evaluate(() => localStorage.getItem("grimpack-road-v1-vigil")), null);
    const watch = new URL(await p.getAttribute("#end-watch", "href"));
    assert.ok(watch.pathname.endsWith("/road/index.html"));
    assert.equal(watch.searchParams.get("seed"), "100");
    assert.equal(watch.searchParams.get("night"), "10");
    const way = await p.evaluate(() => BellRoad.trace(live.road));
    assert.match(way, /^[0-3]{7}$/);
    assert.equal(watch.searchParams.get("way"), way);
    await departures(p);
    await p.click("#end-book");
    assert.equal(await p.locator(".leaf").count(), 10);
    await p.selectOption("#report-night", "0");
    assert.match(await p.innerText("#report-detail"), /Cinder Gate/);
    await p.click("#resume");
    await p.click("#btn-title");
    await p.click("#btn-records");
    assert.match(await p.innerText("#menu-content"), /10 of 21 places/);
    assert.equal(await p.getAttribute("#last-duel", "href"), watch.href);
  }
  await p.close();
}
module.exports = { page, card, drive, point, shot, errors };
if (require.main === module) (async () => {
  const b = await pw[browser].launch();
  try {
    if (!process.env.CLIMB) {
      await prices(b);
      await mobile(b);
    }
    await climb(b);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
