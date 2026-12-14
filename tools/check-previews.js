/* Start a run before any of the full-size paintings arrive. The first
   cover and valley requests fail too. Observe the real canvas draw calls,
   then let everything through and verify the originals take over. */
"use strict";
const pw = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const browser = process.env.BROWSER || "chromium";
const shots = process.env.SHOTS;
// WebKit can queue fonts behind requests that we deliberately hold
// here. Capture what the player can see at that point.
if (shots && browser === "webkit") process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = "1";

async function trial(page) {
  const errors = [],
    failed = new Set();
  page.setDefaultTimeout(+process.env.PW_TIMEOUT || 40000);
  page.on("pageerror", (e) => errors.push(e.message));
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  // Intercept requests locally so that a previous run or a fast cache
  // cannot make the test pass by mistake.
  await page.route("https://grimpack.test/**", async (route) => {
    const url = new URL(route.request().url()),
      file = path.resolve(root, "." + url.pathname);
    if (!file.startsWith(root + path.sep)) return route.abort();
    if (/\/(cover|valley)\.webp$/.test(file) && !url.searchParams.has("retry")) {
      failed.add(path.basename(file));
      return route.fulfill({ status: 503, body: "" });
    }
    if (/\.(webp|jpg|png)$/.test(file)) await gate;
    return route.fulfill({ path: file });
  });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.paintLog = new Map();
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      const result = draw.call(this, image, ...args);
      if (image instanceof HTMLImageElement && window.RoadSketches) {
        const path = image.src.startsWith("data:")
          ? Object.keys(RoadSketches).find((k) => RoadSketches[k].url === image.src)
          : new URL(image.src).pathname.slice(1);
        if (path) paintLog.set(path, image.naturalWidth);
      }
      return result;
    };
  });
  async function shot(place) {
    if (!shots) return;
    await fs.mkdir(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, browser + "-" + place + ".jpg"), quality: 92 });
  }
  try {
    await page.goto("https://grimpack.test/index.html?mode=vigil&seed=100", { waitUntil: "domcontentloaded" });
    const covered = (name) =>
      page.waitForFunction((selector) => {
        const img = document.querySelector(selector);
        const style = getComputedStyle(img);
        return (
          img.classList.contains("unpainted") &&
          style.visibility === "visible" &&
          !img.naturalWidth &&
          style.backgroundImage.includes("data:image/webp")
        );
      }, name);
    await covered(".title-art");
    await page.evaluate(() => {
      const create = GrimEngine.create;
      GrimEngine.create = (options) => (window.run = create(options));
    });
    await shot("cover");
    await page.tap("#btn-start");
    await page.waitForSelector("#pilgrimage[open]");
    await covered("#valley");
    await shot("valley");
    await page.tap("#road-travel");
    await page.waitForSelector("#pack-svg");
    assert.ok(
      await page
        .locator("#pack-svg image:not(#foil-strip)")
        .evaluateAll(
          (images) =>
            images.length === 2 &&
            images.every((image) => image.getAttribute("href").startsWith("data:image/webp")),
        ),
    );
    await shot("seal");
    await page.tap("#pack-closed");
    await page.waitForSelector('#pack-modal[data-state="dealing"] .gcard:disabled');
    const cards = page.locator(".gcard:enabled");
    await cards.first().waitFor();
    assert.equal(
      await cards.evaluateAll(
        (els) =>
          els.filter((el) =>
            getComputedStyle(el.querySelector(".art")).backgroundImage.includes("data:image/webp"),
          ).length,
      ),
      3,
    );
    await shot("draft");
    await cards.first().tap();
    await page.waitForFunction(
      () => run.phase === "build" && run.hand.length && !document.getElementById("pack-modal").open,
    );
    const { x, y } = await page.evaluate(() =>
      run.map.seats.find((o) => !run.towerError(run.hand[0], o.x, o.y)),
    );
    const box = await page.locator("#game").boundingBox();
    await page.touchscreen.tap(box.x + (box.width * x) / 960, box.y + (box.height * y) / 640);
    await page.waitForFunction(() => run.towers.length === 1);
    const id = await page.evaluate(() => {
      const card = GRIM.CARD[run.towers[0].type];
      return card.fieldArt || card.art;
    });
    const paths = [
      "assets/road/gate.webp",
      "assets/choir/crossing.webp",
      "assets/choir/crypt.webp",
      "assets/spr/spr-hero.webp",
      "assets/husk.jpg",
      "assets/cultist.jpg",
      id,
    ];
    await page.waitForFunction((list) => list.every((k) => paintLog.has(k)), paths);
    const start = await page.evaluate((list) => list.map((k) => paintLog.get(k)), paths);
    assert.ok(start.every((w) => w > 0 && w < 400));
    await shot("small");
    await page.tap("#btn-begin");
    await page.waitForFunction(() => run.phase === "wave" && run.tick >= 40);
    release();
    await page.waitForFunction(
      ({ paths, start }) =>
        paths.every((k, i) => paintLog.get(k) > start[i]) &&
        [".title-art", "#valley"].every((selector) => {
          const img = document.querySelector(selector);
          return img.naturalWidth >= 1024 && !img.classList.contains("unpainted");
        }),
      { paths, start },
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll("#pack-svg image:not(#foil-strip)")].every((image) =>
        image.getAttribute("href").includes("assets/spr/spr-pack.webp"),
      ),
    );
    await shot("full");
    const finish = await page.evaluate((list) => list.map((k) => paintLog.get(k)), paths);
    assert.deepEqual([...failed].sort(), ["cover.webp", "valley.webp"]);
    assert.deepEqual(errors, []);
    console.log(browser, "opening paintings", start.join(","), "→", finish.join(","), "errors", errors.length);
  } finally {
    release();
  }
}
(async () => {
  const b = await pw[browser].launch();
  try {
    await trial(await b.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } }));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
