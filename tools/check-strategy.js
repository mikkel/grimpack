/* Browser integration for the public campaign comparison, including plans
   that ended before the selected night. See docs/BALANCE.md. */
"use strict";
const assert = require("node:assert/strict");
const root = new URL("strategy/", process.env.GAME_URL || "http://127.0.0.1:8000/");
const browser = process.env.BROWSER || "chromium";

async function check(b) {
  const page = await b.newPage({ viewport: { width: 1280, height: 880 } });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto(root.href);
  await page.waitForSelector("#trials");
  // Validate the real reconstruction path, including the original omen,
  // surviving cover, complete tower roster, chains and target selection.
  const counts = await page.evaluate(async () => {
    const [plans, report] = await Promise.all([read("plans"), read("balance")]);
    let boards = 0,
      towers = 0,
      chains = 0,
      campaigns = 0;
    for (const sample of plans.samples) {
      for (const mode of ["vigil", "torment"]) {
        for (const [policy, records] of Object.entries(sample[mode])) {
          campaigns++;
          const end = report.results[mode][policy].record[sample.seed - report.seed];
          if (!end || records.length !== (isNaN(+end) ? 10 : +end + 1)) throw Error("Missing night for " + policy);
          for (const [i, plan] of records.entries()) {
            const s = restore(sample.seed, mode, i + 1, plan);
            if (!s.omen || s.map.name !== sample.name || s.map.barriers.length !== plan.walls.length)
              throw Error("Wrong board");
            if (s.towers.length !== plan.damage.length || !s.towers.length) throw Error("Missing tower");
            for (const t of s.towers) {
              const stats = GrimCards.towerLive(s, t);
              Procession.survey(s, t, stats);
              towers++;
            }
            boards++;
            chains += s.wires.length;
          }
        }
      }
    }
    return { campaigns, boards, towers, chains };
  });
  assert.equal(counts.campaigns, 4 * 2 * 21);
  console.log(browser, counts);
  assert.equal(await page.locator("#opponent option").count(), 20);
  assert.equal(await page.locator("#seeds a").count(), 64);
  assert.equal(await page.locator("#survival button").count(), 10);
  await page.selectOption("#opponent", "stack");
  await page.locator("#vigil").click();
  await page.locator("#torment").click();
  await page.selectOption("#floor", "69644");
  await page.locator("#survival button").nth(9).click();
  assert.equal(await page.locator("#next").isDisabled(), true);
  for (const measure of ["pressure", "towerPct", "hits", "trips", "cleared"]) {
    await page.selectOption("#measure", measure);
    assert.match(await page.innerText("#values"), /^Night 10/);
    assert.equal(new URL(page.url()).searchParams.get("stat"), measure);
  }
  assert.equal(
    await page.locator("#try").evaluate((link) => link.href),
    new URL("./?seed=69644&mode=torment&horde=classic", new URL("../", root)).href,
  );
  const reload = page.url();
  await page.reload();
  await page.waitForSelector("#trials");
  assert.equal(page.url(), reload);
  assert.equal(await page.inputValue("#floor"), "69644");
  assert.equal(await page.inputValue("#opponent"), "stack");
  assert.equal(await page.locator("#torment").getAttribute("aria-pressed"), "true");
  await page.selectOption("#opponent", "pilgrim");
  await page.selectOption("#floor", "69641");
  assert.equal(await page.locator("#right strong").isVisible(), true);
  assert.equal(await page.locator("#right canvas").isVisible(), false);
  assert.match(await page.innerText("#right .outcome"), /never reached/);
  await page.selectOption("#opponent", "core");
  await page.locator("#survival button").nth(2).click();
  for (const side of ["left", "right"]) {
    const items = page.locator("#" + side + " .towers button");
    assert.equal(await items.count(), 3);
    for (const item of await items.all()) {
      await item.click();
      assert.equal(await item.getAttribute("aria-pressed"), "true");
      assert.ok((await page.innerText("#" + side + " .site")).includes(await item.getAttribute("aria-label")));
    }
  }
  assert.match(await page.innerText("#left .outcome"), /SW fire saved/);
  assert.match(await page.innerText("#right .outcome"), /SW fire lost/);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const excess = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth - innerWidth;
    });
    assert.ok(excess <= 1, width + "px layout overflows by " + excess);
  }
  await page.locator("#example a").click();
  await page.waitForSelector("#trials");
  assert.equal(await page.inputValue("#floor"), "69647");
  assert.match(await page.innerText("#left .outcome"), /NE fire lost.*12 snared/);
  assert.match(await page.innerText("#right .outcome"), /NE fire saved.*2 snared/);
  await page.locator("#try").click();
  await page.waitForSelector("#title-screen:not([inert]) #btn-start:enabled");
  assert.equal(await page.locator("#diff-torment").getAttribute("aria-pressed"), "true");
  assert.match(await page.innerText("#diff-detail"), /seed 69647$/);
  assert.equal(await page.textContent("#pack-name"),"Classic monsters");
  await page.click("#btn-start");
  assert.equal(await page.getAttribute("#app","data-horde"),"classic");
  assert.deepEqual(errors, []);
  console.log("Controls, examples, seed links, reload, five viewports and game menu OK");
}
(async () => {
  const b = await require("playwright")[browser].launch();
  try {
    await check(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
