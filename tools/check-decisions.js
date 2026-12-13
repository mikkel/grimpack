/* Real page, real Workers, shared URLs. Compare the spectator with the
   same seeded decisions recorded independently by paired-moves.js. */
"use strict";
const assert = require("node:assert/strict");
const pw = require("playwright");
const path = require("node:path");
const fs = require("node:fs/promises");
const browser = process.env.BROWSER || "chromium",
  shots = process.env.SHOTS;
const root = new URL("road/", process.env.GAME_URL || "http://localhost:8080/");
const examples = [
  // key, seed, night, action tick, changed, eligible, evaluations this night, damage, labels
  ["opportunity", 7385029, 1, 310, 1, 9, 28, 0, "Husk", "Cultist"],
  ["pursuit", 7385030, 1, 310, 19, 84, 84, 0, "forecast", "30 px apart"],
  ["stride", 7385005, 1, 103, 20, 42, 142, 0, "lead", "speed alone"],
  ["cord", 7385176, 2, 494, 1, 2, 4, 0, "Grave Bell", "Soul Pyre"],
  ["calls", 7385011, 2, 660, 1, 3, 3, 11, "Feint", "Flank"],
  ["footwork", 7385001, 1, 193, 1, 48, 223, 0, "southwest", "southeast"],
];
const errors = [];
const assertURL = (p, k, v) => assert.equal(new URL(p.url()).searchParams.get(k), v === null ? v : String(v));
async function screenshot(p, name) {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, browser + "-" + name + ".jpg"), quality: 91 });
}
async function check(p, choice = 1) {
  await p.waitForFunction((i) => {
    const d = document.querySelector("#decision");
    return (
      (!d.hidden &&
        document.querySelector("#decision-at").textContent.includes("· " + i + "/") &&
        document.querySelector("#bank").textContent === "Pinned weights" &&
        document.querySelector("#status").textContent === "Paused") ||
      !document.querySelector("#fatal").hidden ||
      /could not|No eligible/.test(document.querySelector("#decision-count").textContent)
    );
  }, choice);
  assert.ok(await p.isVisible("#decision"), await p.locator("#decision-count").textContent());
  assertURL(p, "decision", choice);
  assert.ok(await p.isVisible("#decision-map"));
  const state = await p.evaluate(() => {
    const c = document.querySelector("#decision-map");
    const bounds = (e) => JSON.stringify(e.getBoundingClientRect());
    const g = c.getContext("2d");
    const pixels = g.getImageData(0, 0, c.width, c.height).data;
    return {
      n: pixels.filter((v, i) => i % 4 === 3 && v > 15).length,
      saved: Object.keys(localStorage).filter((k) => k !== "grimpack-settings"),
      marker: bounds(c),
      arena: bounds(document.querySelector("#battle")),
    };
  });
  assert.deepEqual(state.saved, []);
  assert.equal(state.marker, state.arena);
  assert.ok(state.n > 100);
}
async function layout(p, width, height, key) {
  await p.setViewportSize({ width, height });
  await p.evaluate(async () => {
    await document.fonts.ready;
    document.getElementById("theatre").scrollIntoView({ block: "start" });
  });
  const visible = await p.evaluate(() => {
    const ids = [
      "theatre",
      "decision",
      "decision-live",
      "decision-other",
      "decision-find",
      "decision-at",
      "changes",
      "step-in",
      "signals",
      "policy",
      "decision-next",
    ];
    const issues = ids.flatMap((id) => {
      const e = document.getElementById(id),
        r = e.getBoundingClientRect();
      if (!r.width) return [];
      if (r.x < -0.6 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)
        return [[id, r.x, r.width, e.scrollWidth, e.clientWidth]];
      return [];
    });
    return { issues, w: document.documentElement.scrollWidth };
  });
  assert.ok(visible.w <= width + 1, JSON.stringify({ width, height, visible }));
  assert.deepEqual(visible.issues, []);
  await screenshot(p, key + "-" + width);
}
async function run(b) {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } });
  p.setDefaultTimeout(+process.env.PW_TIMEOUT || 90000);
  p.on("pageerror", (e) => errors.push(e.stack));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  // Observe the worker's result without replacing the game, decoder,
  // replay or any message. No diagnostic state is in a public build.
  await p.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", ({ data }) => {
          if (data.key && data.outcome && data.results) window.chosen = data;
        });
      }
    };
  });
  for (const [key, seed, night, tick, n, k, reads, hurt, a, b] of examples) {
    const address = new URL(root);
    address.search = new URLSearchParams({ mode: "torment", seed, night, net: key, decision: 1 });
    await p.goto(address.href, { waitUntil: "domcontentloaded" });
    await check(p);
    assertURL(p, "tick", tick);
    assertURL(p, "net", key);
    const r = await p.evaluate(() => {
      const { results, decisions, evaluations, outcome } = window.chosen;
      return [results.length, decisions, evaluations, outcome.hurt, outcome.cleared, outcome.loss];
    });
    assert.deepEqual(r, [n, k, reads, hurt, true, 0]);
    assert.ok((await p.locator("#decision-live").innerText()).includes(a), a);
    assert.ok((await p.locator("#decision-other").innerText()).includes(b), b);
    console.log(key, seed, night, tick, n, k, reads);
    await screenshot(p, key);
    if (key === "opportunity" || key === "pursuit") {
      for (const size of [
        [320, 568],
        [390, 844],
        [568, 320],
        [667, 375],
        [844, 390],
        [768, 1024],
        [1024, 768],
        [1280, 720],
      ])
        await layout(p, ...size, key);
      await p.setViewportSize({ width: 1360, height: 820 });
    }
    if (n > 1) {
      await p.click("#decision-next");
      await check(p, 2);
      const tick2 = new URL(p.url()).searchParams.get("tick");
      assert.ok(+tick2 >= tick);
      await p.reload({ waitUntil: "domcontentloaded" });
      await check(p, 2);
      assertURL(p, "tick", tick2);
      await p.click("#decision-prev");
      await check(p);
      assertURL(p, "tick", tick);
    }
    if (key === "calls") {
      assert.equal(await p.locator("#actual").innerText(), a);
      assert.equal(await p.locator("#flat").innerText(), b);
    }
    await p.click("#step");
    await p.waitForFunction(() => document.getElementById("decision").hidden);
    assertURL(p, "decision", null);
    assertURL(p, "tick", tick + 1);
    assert.ok(await p.isHidden("#decision-map"));
    assert.equal(await p.locator("#bank").innerText(), "Particle weights");
  }
  await p.selectOption("#policy", "calls");
  await p.click("#decision-find");
  await p.waitForSelector("#decision-example", { state: "visible" });
  assert.ok((await p.locator("#decision-count").innerText()).includes("No eligible"));
  await p.click("#decision-example");
  await check(p);
  assertURL(p, "net", "calls");
  await p.click("#decision-hide");
  assertURL(p, "decision", null);
  await p.click("#decision-find");
  await p.selectOption("#policy", "opportunity");
  assert.ok(await p.isHidden("#decision-map"));
  await p.click("#play-plan");
  assertURL(p, "net", null);
  await p.goto(new URL("?seed=7385029&mode=torment&net=opportunity&tick=100", root).href, {
    waitUntil: "domcontentloaded",
  });
  await p.click("#decision-find");
  await check(p);
  await p.click("#step-in");
  await p.waitForURL((u) => u.searchParams.get("take") === "1");
  assertURL(p, "tick", 310);
  assertURL(p, "decision", null);
  await p.goBack({ waitUntil: "domcontentloaded" });
  await check(p);
  assertURL(p, "tick", 310);
  assert.deepEqual(errors, []);
  console.log("All six combat comparisons, playback controls, sharing, practice and return agree.");
}
(async () => {
  const b = await pw[browser].launch();
  try {
    await run(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
