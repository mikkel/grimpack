/* Optional Playwright smoke test. Run with node tools/play-browser.js.
   Uses a local file by default. Set GAME_URL to test a served build. */
"use strict";
const browsers = require("playwright");
const browserName = process.env.BROWSER || "chromium";
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const url = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
const out = process.env.SHOTS;
const errors = [];

async function screen(p, name) {
  if (!out) return;
  await mkdir(out, { recursive: true });
  await p.screenshot({ path: path.join(out, name + ".png"), animations:"disabled" });
}
async function page(browser, width, height, hasTouch = false, query = "seed=100", reducedMotion = "no-preference") {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch, reducedMotion });
  p.setDefaultTimeout(12000);
  // A fresh remote context also fetches fonts, music and artwork.
  p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => { errors.push(e.stack); console.error(e); });
  p.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  p.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  await p.goto(url + (url.includes("?") ? "&" : "?") + query + "&journey=0");
  await p.evaluate(() => document.fonts.ready);
  // Attach only to the public factory in this isolated page. No test API,
  // alternate balance constants or cheats are shipped to players.
  await p.evaluate(() => {
    const create = GrimEngine.create;
    GrimEngine.create = opts => (window.runForTest = create(opts));
  });
  return p;
}
async function point(p, x, y) {
  const r = await p.locator("#game").boundingBox();
  return [r.x + x / 960 * r.width, r.y + y / 640 * r.height];
}
async function fits(p, selectors) {
  const outside = await p.evaluate(selectors => {
    const bad = [];
    for (const selector of selectors) {
      const el = document.querySelector(selector), r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.left < -1 || r.right > innerWidth+1 || r.top < -1 || r.bottom > innerHeight+1) {
        bad.push([selector, r.x, r.y, r.width, r.height]);
      }
    }
    return bad;
  }, selectors);
  assert.deepEqual(outside, [], "offscreen on " + JSON.stringify(p.viewportSize()) + " " + JSON.stringify(outside));
}

async function handsOn(browser, width, height, touch, tear) {
  const p = await page(browser, width, height, touch, "seed=0&mode=torment");
  const press = async selector => touch ? p.tap(selector) : p.click(selector);
  const name = width + "x" + height;
  await fits(p, ["#btn-start","#diff-vigil","#btn-guide","#title-settings","#btn-hunt","#btn-trailer"]);
  await screen(p,"intro-" + name);
  await press("#btn-records");
  assert.equal(await p.inputValue("#seed"),"0");
  await p.fill("#seed","4294967296");
  await press("#seed-form button");
  assert.ok(await p.locator("#menu").isVisible());
  await p.fill("#seed","100"); await press("#seed-form button");
  await press("#btn-start");
  assert.deepEqual(await p.evaluate(() => [runForTest.seed,runForTest.difficulty]),[100,"torment"]);
  await fits(p, ["#game","#btn-pack","#btn-begin","#btn-pause"]);
  await screen(p,"build-" + name);
  if (tear === "svg") await p.evaluate(() => Object.defineProperty(document.getElementById("pack-vid"), "error", { value: {code:4} }));
  await press("#btn-pack");
  const cover = p.locator("#pack-svg:visible,#pack-vid-wrap:visible").first();
  const id = await cover.getAttribute("id");
  if (tear === "svg") assert.equal(id, "pack-svg");
  assert.ok(await p.isHidden("#pack-cards"));
  assert.equal(await p.locator(".gcard:disabled img[src]").count(), 3);
  await p.keyboard.press("2");
  assert.equal(await p.evaluate(() => runForTest.collection.length), 0, "the sealed draft accepted a choice");
  await screen(p,"wrapper-" + name);
  if (tear === "drag" || tear === "svg") {
    const r = await cover.boundingBox();
    await p.mouse.move(r.x+r.width*0.73, r.y+r.height*0.18);
    await p.mouse.down();
    await p.mouse.move(r.x+r.width*0.15,r.y+r.height*0.58,{steps:10});
    await p.mouse.up();
  } else if (tear === "tap") {
    // The animated SVG continually breathes. Tap the seal at its current
    // coordinates rather than waiting for the outline to stop moving.
    const r = await cover.boundingBox();
    await p.touchscreen.tap(r.x + r.width/2, r.y + r.height/2);
  } else await p.keyboard.press("Space");
  await p.waitForSelector(".gcard:enabled");
  await p.waitForFunction(() => [...document.querySelectorAll(".gcard img")].every(i =>
    i.naturalWidth > 0 && i.classList.contains("painted")));
  await p.waitForTimeout(230);
  await fits(p,[".gcard:first-child",".gcard:last-child"]);
  await screen(p,"cards-" + name);
  if (touch) await press(".gcard:nth-child(2)");
  else await p.keyboard.press("2");
  await p.waitForSelector("#pack-modal",{state:"hidden"});
  assert.equal(await p.evaluate(()=>runForTest.collection.length),1);
  assert.ok(await p.isDisabled("#btn-begin"));
  const floor = async (x,y) => {
    const at = await point(p,x,y);
    if (touch) await p.touchscreen.tap(...at);
    else await p.mouse.click(...at);
  };
  // A slide previews both lanes and the thief before committing. Move
  // the tower back to the floor, divert the east gate and undo the wall.
  if(touch && browserName==="chromium"){
    const input = await p.context().newCDPSession(p);
    const drag = async (type,x,y)=>{
      const [u,v]=await point(p,x,y);
      await input.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:u,y:v,id:8}]});
    };
    await drag("touchStart",300,420);
    await drag("touchMove",654,216);
    await p.waitForFunction(()=>document.querySelector("#context").textContent.includes("E + S + thief"));
    assert.equal(await p.evaluate(()=>runForTest.towers.length),0);
    await screen(p,"perch-"+name);
    await drag("touchEnd",654,216);
    await input.detach();
  } else {
    if (!touch) {
      await p.mouse.move(...await point(p,654,216));
      await p.waitForFunction(()=>document.querySelector("#context").textContent.includes("E + S + thief"));
      await screen(p,"perch-"+name);
    }
    await floor(654,216);
  }
  assert.deepEqual(await p.evaluate(()=>runForTest.towers.map(t=>[t.x,t.y])),[[660,220]]);
  await press("#hand .slot:first-child");
  if (touch) await p.touchscreen.tap(...await point(p,480,260));
  else {
    for(let i=0;i<9;i++)await p.keyboard.press("ArrowLeft");
    for(let i=0;i<2;i++)await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
  }
  const position = await p.evaluate(()=>runForTest.towers.map(t=>[t.x,t.y]));
  assert.equal(position.length,1);
  assert.ok(Math.hypot(position[0][0]-480,position[0][1]-260)<5);
  const lane = () => p.evaluate(()=>runForTest.map.approaches()[1].map(o=>[o.x,o.y]));
  const direct = await lane();
  await press("#btn-barrier");
  const stud = await p.evaluate(()=>GrimCrossing.stakes(runForTest)[0]);
  assert.ok(stud);
  assert.match(await p.innerText("#context"),/Gold studs/);
  await screen(p,"studs-"+name);
  await floor(stud.x,stud.y);
  assert.equal(await p.evaluate(()=>Procession.intercept(runForTest.wires[0],runForTest.forecast.watch)),true);
  await press("#btn-barrier");
  await floor(stud.x,stud.y);
  assert.equal(await p.evaluate(()=>runForTest.freeBarriers),1);
  await press("#btn-barrier");
  await floor(740,340);
  assert.notDeepEqual(await lane(),direct);
  assert.deepEqual(await p.evaluate(()=>[runForTest.wires.length,runForTest.freeBarriers]),[1,0]);
  await screen(p,"chain-"+name);
  await press("#btn-barrier");
  await floor(740,340);
  assert.deepEqual(await lane(),direct);
  assert.deepEqual(await p.evaluate(()=>[runForTest.wires.length,runForTest.freeBarriers]),[0,1]);
  assert.ok(await p.isEnabled("#btn-begin"));
  await press("#btn-begin");
  await p.waitForFunction(()=>runForTest.tick>2);
  await fits(p,["#game","#btn-pause","#btn-barrier",...(touch ?
    ["#stick","#touch-dash","#touch-knell"] : ["#btn-dash","#btn-knell"])]);
  if (touch && browserName === "chromium") {
    // One thumb steers while the other dashes.
    const cdp = await p.context().newCDPSession(p);
    const stick = await p.locator("#stick").boundingBox(), dash = await p.locator("#touch-dash").boundingBox();
    const a = {x:stick.x+stick.width*0.8, y:stick.y+stick.height/2,id:1};
    const b = {x:dash.x+dash.width/2, y:dash.y+dash.height/2,id:2};
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a]});
    await p.waitForFunction(()=>runForTest.player.x>488);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a,b]});
    await p.waitForFunction(()=>runForTest.stats.dashes===1);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    const [x,y] = await point(p,320,220);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a,{x,y,id:3}]});
    await p.waitForFunction(()=>Math.abs(runForTest.aim?.x-320)<5 && Math.abs(runForTest.aim?.y-220)<5);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await p.waitForFunction(()=>runForTest.aim===null);
    // The second finger can also ring the bell without stealing steering.
    await p.waitForSelector("#touch-knell:enabled");
    const bell = await p.locator("#touch-knell").boundingBox();
    const left = {...a,x:stick.x + stick.width * .2};
    const ring = {x:bell.x + bell.width/2, y:bell.y + bell.height/2,id:4};
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[left]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[left,ring]});
    await p.waitForFunction(()=>runForTest.stats.knells===1);
    const from = await p.evaluate(()=>runForTest.player.x);
    await p.waitForFunction(x=>runForTest.player.x < x-5,from);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cdp.detach();
  } else if (touch) {
    await press("#touch-dash");
    await press("#touch-knell:enabled");
  }
  else {
    await p.keyboard.down("d"); await p.keyboard.press("Space"); await p.keyboard.up("d");
    await p.waitForSelector("#btn-knell:enabled");
    await p.keyboard.press("e");
  }
  await p.waitForFunction(()=>runForTest.stats.dashes===1 && runForTest.stats.knells===1);
  await p.waitForFunction(()=>runForTest.tick>60);
  await screen(p,"battle-" + name);
  if (touch && width === 390) {
    // The action row and both thumbs must also fit at intermediate widths.
    for (const [w,h] of [[375,812],[600,800],[768,1024],[932,430],[1024,768]]) {
      await p.setViewportSize({width:w,height:h});
      await fits(p,["#game","#btn-pause","#btn-barrier","#stick","#touch-dash","#touch-knell"]);
    }
    await p.setViewportSize({width,height});
  }
  await press("#btn-pause");
  await p.waitForSelector("#menu[open]");
  const tick = await p.evaluate(()=>runForTest.tick);
  await p.waitForTimeout(110);
  assert.equal(await p.evaluate(()=>runForTest.tick),tick);
  await press("#resume");
  await p.waitForFunction(before=>runForTest.tick>before,tick);
  await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
  await p.waitForSelector("#menu[open]");
  await press("[data-page=leave]");
  await press("#abandon");
  assert.ok(await p.isVisible("#title-screen"));
  console.log(name, id, tear, "draft, placement, dash, Knell, pause and leave OK");
  await p.close();
}

async function motion(browser) {
  const p = await page(browser, 1280, 720, false, "seed=100", "reduce");
  // The same painting supplies both the resting pose and the articulated
  // gait. Watch actual draws so a settings toggle cannot strand a player
  // with a frozen knight or fetch a second cast over the network.
  await p.evaluate(() => {
    const g = document.getElementById("game").getContext("2d");
    const draw = g.drawImage;
    const parts = new WeakSet();
    window.posesForTest = { still: 0, moving: 0 };
    g.drawImage = function (tile, ...rest) {
      if (tile.rig) {
        posesForTest.still++;
        parts.add(tile.rig.fixed);
      }
      if (parts.has(tile)) posesForTest.moving++;
      return draw.call(this, tile, ...rest);
    };
  });
  await p.click("#btn-start");
  assert.ok(await p.locator("body.reduced").count());
  await p.keyboard.press("f");
  await p.waitForSelector(".gcard:enabled");
  await p.keyboard.press("2");
  await p.waitForSelector("#pack-modal", {state:"hidden"});
  await p.mouse.click(...await point(p,480,260));
  await p.click("#btn-begin");
  await p.waitForFunction(()=>runForTest.tick > 5 && posesForTest.still > 0);
  await p.keyboard.press("p");
  assert.ok(await p.isChecked("#setting-subdued"));
  assert.ok(await p.isChecked("#setting-reduced"));
  const first = await p.evaluate(() => posesForTest);
  assert.ok(first.still > 0);
  assert.equal(first.moving, 0);
  const paused = await p.evaluate(()=>runForTest.tick);
  let artLoads = 0;
  p.on("request", req => { if (/\.(webp|jpg)(\?|$)/.test(req.url())) artLoads++; });
  await p.uncheck("#setting-reduced");
  assert.ok(await p.isChecked("#setting-subdued"));
  assert.equal(await p.locator("body.reduced").count(),0);
  await p.check("#setting-reduced");
  await p.uncheck("#setting-reduced");
  assert.equal(artLoads, 0);
  assert.equal(await p.evaluate(()=>runForTest.tick),paused);
  await p.click("#resume");
  await p.keyboard.press("Space");
  await p.waitForFunction(()=>runForTest.stats.dashes===1);
  await p.waitForFunction(()=>posesForTest.moving > 0);
  await p.waitForSelector("#btn-knell:enabled");
  await p.mouse.move(...await point(p,300,380));
  await p.mouse.down({button:"left"});
  await p.waitForFunction(()=>Math.abs(runForTest.aim?.x-300)<3);
  await p.mouse.down({button:"right"});
  await p.mouse.up({button:"right"});
  await p.waitForFunction(()=>runForTest.stats.knells===1);
  assert.ok(await p.evaluate(()=>Math.abs(runForTest.aim?.x-300)<3));
  await p.mouse.up({button:"left"});
  await p.waitForFunction(()=>runForTest.aim===null);
  console.log("Motion, horror settings, immediate dodge on resume and right-click while aiming OK");
  await p.close();
}

async function fullRun(browser, style, outcome, seed=100) {
  // Some engines deliver only integral CSS pixels for mouse events.
  // With a board wider than 960 every world pixel can be clicked.
  const p = await page(browser, 1600, 960, false, "seed="+seed);
  await p.addScriptTag({ path: path.join(__dirname, "bot.js") });
  await p.click("#title-settings");
  await p.check("#setting-fast");
  await p.check("#setting-mute");
  await p.click("#resume");
  await p.click("#btn-start");
  await p.evaluate(({ style, shots }) => {
    const s = runForTest, step = s.step;
    // Accelerate by performing multiple real physics ticks per rendered
    // frame. Stop exactly at transitions so the game opens its own dialogs.
    let input = {};
    window.advance = true;
    s.step = () => {
      if (!window.advance) return;
      const phase = s.phase;
      for (let i = 0; i < 90 && phase === s.phase; i++) {
        if (s.tick % TestPlayer.interval(style) === 0) input = TestPlayer.steer(s, style);
        step(input);
        input.dash = input.knell = false;
        if (s.waveTime > 160) throw Error("stalled on Night " + s.wave);
        if (shots && phase === "wave" && s.boss && s.boss.volley && window.captured !== s.wave) {
          window.captured = s.wave; window.advance = false; break;
        }
        if (shots && phase === "dying" && s.dying?.t >= 2.5 && !window.fallen) {
          window.fallen = true; window.advance = false; break;
        }
      }
    };
  }, { style, shots: !!out });
  let checkedBook = false, checkedDawn = false, firstReport;
  for (let i = 0; i < 180; i++) {
    const [action, arg, x, y] = await p.evaluate(style => {
      const s = runForTest;
      if (s.phase === "win" || s.phase === "over") return ["end", s.phase];
      if (!window.advance) return ["capture", s.phase === "dying" ? "fall" : "boss-" + s.wave];
      if (s.phase === "wave" || s.phase === "dying") return ["wait"];
      const [cmd, arg, x, y] = TestPlayer.decide(s, style);
      if (cmd === "takeReward") return [cmd, s.choices.indexOf(arg)];
      if (cmd === "upgrade") return [cmd, s.towers.indexOf(arg)];
      if (cmd === "place") return [cmd, null, x, y];
      return [cmd, arg, x, y];
    }, style);
    switch (action) {
      case "openPack":
        await p.keyboard.press("f");
        await p.waitForSelector(".gcard:enabled");
        break;
      case "takeReward":
        if (!checkedDawn && style === "counter") {
          const tick = await p.evaluate(()=>runForTest.tick);
          if (out) await screen(p,style + "-last-blow");
          // Skip only the coda. Nothing has advanced, and pressing Space
          // must not also claim the first reward.
          if (!await p.isVisible("#dawn")) await p.keyboard.press("Space");
          assert.equal(await p.evaluate(()=>runForTest.tick), tick);
        }
        await p.waitForSelector("#dawn[open]");
        if (!checkedDawn) {
          await screen(p, style + "-dawn");
          const choices = await p.evaluate(() => runForTest.choices);
          await p.click("#dawn-book");
          await p.waitForSelector("#menu[data-page=book][open]");
          firstReport = await p.textContent("#report-detail");
          assert.match(firstReport, /The Wake/);
          assert.match(firstReport, /Hunting pack.*flanking run/);
          const dealt = await p.evaluate(() => {
            const name=GRIM.CARD[runForTest.towers[0].type].name;
            return Math.round(runForTest.stats.damage[name] || 0);
          });
          assert.ok((await p.locator(".defense-row").nth(1).locator(".dealt").innerText()).startsWith(dealt+" · "));
          await p.keyboard.press("Escape");
          await p.waitForSelector("#menu", { state: "hidden" });
          assert.deepEqual(await p.evaluate(() => runForTest.choices), choices);
          assert.ok(await p.isVisible("#dawn"));
          checkedDawn = true;
        }
        await p.keyboard.press(String(arg + 1));
        await p.waitForSelector("#dawn", { state: "hidden" });
        break;
      case "takeCard":
        if (!checkedBook && await p.isVisible("#pack-book")) {
          await p.keyboard.press("g");
          await p.waitForSelector("#menu[data-page=book][open]");
          await p.keyboard.press("g");
          await p.waitForSelector("#menu",{state:"hidden"});
          assert.ok(await p.isVisible("#pack-modal"));
          checkedBook = true;
        }
        await p.keyboard.press(String(arg + 1));
        await p.waitForSelector("#pack-modal", { state: "hidden" });
        break;
      case "place": {
        const at = await point(p, x, y);
        await p.mouse.click(...at.map(Math.round));
        assert.deepEqual(await p.evaluate(()=>{
          const t=runForTest.towers.at(-1);
          return [t.x,t.y];
        }),[x,y],"Mouse missed the planned location");
        break;
      }
      case "upgrade":
        if (!await p.locator("#hand .slot").nth(arg).evaluate(e => e.classList.contains("selected"))) {
          await p.keyboard.press(String(arg + 1));
        }
        await fits(p, ["#game", "#btn-begin", ".upgrade"]);
        await p.keyboard.press("u");
        break;
      case "begin":
        await fits(p, ["#game", "#btn-begin", "#btn-pack"]);
        if (await p.evaluate(() => runForTest.wave === 9)) await screen(p, style + "-late");
        await p.click("#btn-begin");
        break;
      case "capture":
        await screen(p, style + "-" + arg);
        await p.evaluate(() => { window.advance = true; });
        break;
      case "wait":
        await p.waitForFunction(() => !window.advance || !["wave", "dying"].includes(runForTest.phase));
        break;
      case "end": {
        assert.equal(arg, outcome);
        // A motionless knight can die in the opening wave. The book
        // only appears when the player already owns a card.
        assert.equal(checkedBook, await p.evaluate(() => runForTest.collection.length > 1));
        await p.waitForSelector("#end-screen[open]");
        const duelLink = new URL(await p.getAttribute("#end-watch", "href"));
        const played = await p.evaluate(() => [runForTest.seed, runForTest.difficulty, runForTest.horde, runForTest.wave]);
        assert.match(duelLink.pathname, /\/hunt\/index\.html$/);
        assert.deepEqual([+duelLink.searchParams.get("seed"),duelLink.searchParams.get("mode"),
          duelLink.searchParams.get("horde") || "hunt",+(duelLink.searchParams.get("night") || 1)],played);
        await p.waitForFunction(() => document.querySelector("#end-art").naturalWidth > 0);
        await screen(p, style + "-end");
        if(style==="stand" || style==="counter"){
          const prev = p.viewportSize();
          for(const [width,height] of [[320,568],[390,844],[844,390]]){
            await p.setViewportSize({width,height});
            await p.locator("#end-watch").scrollIntoViewIfNeeded();
            await fits(p,["#end-watch"]);
            assert.equal(await p.evaluate(()=>{
              const box=document.getElementById("end-screen");
              return box.scrollWidth>box.clientWidth+1;
            }),false);
          }
          await p.setViewportSize(prev);
        }
        await p.click("#end-book");
        await p.waitForSelector("#menu[data-page=book][open]");
        if (style === "counter") assert.match(await p.innerText("#menu .ledger"),/[1-9]\d* counters/);
        assert.ok(await p.locator("#menu .inventory img").count());
        assert.doesNotMatch(await p.innerText("#menu"), /NaN|undefined/);
        if (outcome === "over") assert.ok(await p.isVisible(".threats"));
        const count = await p.evaluate(() => runForTest.wave);
        assert.equal(await p.locator("#report-night option").count(), count);
        assert.equal(await p.inputValue("#report-night"), String(count-1));
        const summary = await p.innerText("#report-detail .pack-report");
        assert.ok(summary.includes((await p.evaluate(() => runForTest.hunt.counts.pincer)) + " flanking run"));
        const reads = await p.evaluate(() => runForTest.hunt.counts.reads);
        assert.equal(summary.includes("recent sidesteps"),reads > 0);
        if (reads) assert.ok(summary.includes("adjusted " + reads + " attack"));
        await screen(p, style + "-book");
        if (firstReport) {
          await p.selectOption("#report-night","0");
          assert.equal(await p.textContent("#report-detail"), firstReport, "Earlier placements must survive later upgrades");
        }
        await p.click("#resume");
        await p.waitForSelector("#menu", {state:"hidden"});
        assert.ok(await p.isVisible("#end-screen"));
        const record = await p.evaluate(() => JSON.parse(localStorage.getItem("grimpack-records")).vigil);
        assert.equal(record.attempts, 1);
        assert.equal(record.wins, Number(outcome === "win"));
        assert.equal(record.lastSeed, seed);
        assert.equal(record.lastHorde, "hunt");
        assert.equal(record.lastNight, await p.evaluate(() => runForTest.wave));
        assert.deepEqual(record.hunt, { runs: 1, wins: Number(outcome === "win") });
        if(outcome==="win")assert.equal(record.unbroken||0,+(await p.evaluate(()=>!runForTest.stats.stolen)));
        const kills = await p.evaluate(() => runForTest.kills);
        if (!url.startsWith("file:")) {
          await p.evaluate(() => Object.defineProperty(navigator,"clipboard",{value:{writeText:async link=>{ window.linkForTest = link; }}}));
          await p.click("#btn-share");
          const link = new URL(await p.evaluate(()=>window.linkForTest));
          assert.equal(link.searchParams.get("seed"), String(seed));
          assert.equal(link.searchParams.get("mode"), "vigil");
        }
        await p.click("#btn-same");
        assert.deepEqual(await p.evaluate(() => [runForTest.seed, runForTest.phase, runForTest.kills, runForTest.wave]), [seed, "build", 0, 0]);
        await p.keyboard.press("g");
        await p.waitForSelector("#menu[data-page=book][open]");
        assert.equal(await p.locator("#report-night").count(),0);
        console.log(style, arg, kills, "kills,", record.nights, "completed nights, retry OK");
        await p.close();
        return;
      }
      default: throw Error(action);
    }
  }
  throw Error("Too many build actions");
}
async function main() {
  const b = await browsers[browserName].launch({ executablePath: browserName === "chromium" ? process.env.CHROMIUM_PATH : undefined });
  try {
    await handsOn(b,1366,768,false,"drag");
    await handsOn(b,390,844,true,"tap");
    await handsOn(b,844,390,true,"svg");
    await handsOn(b,320,568,true,"skip");
    await motion(b);
    if (process.env.CONTROLS_ONLY) {
      assert.deepEqual(errors, []);
      return;
    }
    await fullRun(b, "kite", "over");
    await fullRun(b, "kite", "win",101);
    await fullRun(b, "counter", "win");
    await fullRun(b, "stand", "over");
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
