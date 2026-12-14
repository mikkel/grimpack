// Exercise the public site as a player. No model requests or real user profile.
// BROWSER=webkit npm run test:ashglass
// ART_URL=http://host:port/ npm run test:ashglass
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
import {decodeShareUrl} from '../../node_modules/nanoodle/src/share.mjs';
import {preview} from './serve.mjs';

const engine=process.env.BROWSER || 'chromium';
const browser=await ({chromium,firefox,webkit})[engine].launch();
const server=process.env.ART_URL ? null : preview().listen(0,'127.0.0.1');
if (server) await once(server,'listening');
const base=new URL(process.env.ART_URL || 'http://127.0.0.1:'+server.address().port+'/');
const failures=[];
function checkEvents(page) {
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>failures.push(e.message));
  page.on('response',r=>{if (r.status()>=400) failures.push(r.status()+' '+r.url())});
  page.on('request',r=>{
    if(/^https?:/.test(r.url()) && new URL(r.url()).origin !== base.origin) failures.push('External request '+r.url());
  });
}
const path=name=>new URL(name,base).href;
async function layout(page,width,height) {
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  const geometry=await page.evaluate(()=> {
    const boxes=[...document.querySelectorAll('header a,header button,.orbit>*,.scroll-link')].map(el=>el.getBoundingClientRect()).filter(r=>r.width);
    return {
      overflow:document.body.scrollWidth-innerWidth,
      clipped:boxes.some(r=>r.left<-.5||r.right>innerWidth+.5),
      overlap:boxes.some((r,i)=>boxes.some((s,j)=>i<j && r.left<s.right-.25 && s.left<r.right-.25 && r.top<s.bottom-.25 && s.top<r.bottom-.25))
    };
  });
  assert.ok(geometry.overflow<=1 && !geometry.clipped && !geometry.overlap, width+' navigation '+JSON.stringify(geometry));
}
async function study(){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  checkEvents(page);
  const at=s=>page.locator(s);
  const videos=[];
  page.on('request',r=>{if(/\.(mp4|webm)$/.test(r.url()))videos.push(r.url())});
  await page.goto(path('ashglass/'));
  await page.waitForSelector('#toll:enabled');
  await page.waitForSelector('#palette button:nth-child(36)');
  assert.equal(await at('#palette button').count(),36);
  const layouts=[[320,568],[375,667],[390,844],[600,320],[768,1024],[844,390],[1024,768],[1366,768],[1440,900]];
  for(const size of layouts) await layout(page,...size);
  await at('#sound').click();
  assert.equal(await at('#sound').getAttribute('aria-pressed'),'false');
  const box=await at('#figure').boundingBox();
  await page.mouse.move(box.x+box.width*.4,box.y+box.height*.5);
  await page.mouse.down();await page.mouse.move(box.x+box.width*.65,box.y+box.height*.5,{steps:5});await page.mouse.up();
  assert.notEqual(await at('#figure').getAttribute('aria-valuenow'),'54');
  await at('#reset').click();await at('#figure').press('ArrowRight');
  assert.equal(await at('#figure').getAttribute('aria-valuenow'),'69');
  await at('#walk').click();
  await page.waitForSelector('#walk[aria-pressed=true]');
  await page.waitForFunction(()=>+document.querySelector('#figure').getAttribute('aria-valuenow')>120);
  await at('#walk').click();
  // The gallery can orbit freely. Return to the exact
  // reference angle for the closed / open / closed pixel comparison.
  await at('#reset').click();await at('#figure').press('ArrowRight');
  // Let the last pointer and button actions reach an animation tick.
  await page.evaluate(()=>new Promise(resolve=>{
    const start=performance.now();
    function tick(now){if(now>start+130)requestAnimationFrame(()=>resolve());else requestAnimationFrame(tick)}
    requestAnimationFrame(tick);
  }));
  const screenshot=()=>at('#sculpture').evaluate(el=>el.toDataURL());
  const closed=await screenshot();
  await at('#toll').click();
  await page.waitForFunction(()=>+document.querySelector('.stage').style.getPropertyValue('--heat')>.995);
  await page.waitForSelector('.stage[data-visit="1"]');
  await at('#open').click();
  assert.equal(await at('#open').getAttribute('aria-pressed'),'true');
  await at('#figure').press('End');
  await at('#open').click();
  await page.waitForFunction(()=>document.querySelector('.stage').style.getPropertyValue('--heat')==='0');
  await at('#reset').click();
  await at('#figure').press('ArrowRight');
  await page.waitForFunction(image=>document.querySelector('#sculpture').toDataURL()===image,closed,{polling:150});
  assert.ok(await at('.aisle').evaluate(el=>+getComputedStyle(el).opacity>0));
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const key of ['bell','vesper','knight']) {
    await at('[data-relic="'+key+'"]').click();
    await page.waitForSelector('#open:enabled');
    await at('#open').click();
    await page.waitForFunction(()=>document.querySelector('.stage').style.getPropertyValue('--heat')==='1');
    await at('#figure').press('Home');
    await at('#open').click();
    await page.waitForFunction(()=>document.querySelector('.stage').style.getPropertyValue('--heat')==='0');
    assert.equal(await at('#figure').getAttribute('aria-valuenow'),'0');
  }
  assert.equal(videos.length,0,'No video fetch on page load');
  // Issue a seek only after the browser has presented the paused state.
  // WebKit can discard a seek that races a pending media pause.
  const pause=video=>video.evaluate(v=>{
    if(v.paused)return;
    return new Promise(done=>{
      v.addEventListener('pause',()=>requestAnimationFrame(()=>done()),{once:true});
      v.pause();
    });
  });
  await at('.references .film-link').click();
  await page.waitForFunction(()=>document.getElementById('film').currentTime>.2);
  await pause(at('#film'));
  const length=await at('#film').evaluate(v=>{v.currentTime=10; return v.duration});
  assert.ok(Math.abs(length-25)<.1);
  await page.waitForFunction(()=>{
    const v=document.getElementById('film');
    return !v.seeking && Math.abs(v.currentTime-10)<.1 && v.readyState>=2;
  });
  await page.keyboard.press('Escape');
  const waitForCurtain=()=>page.waitForFunction(()=>{
    const v=document.getElementById('film');
    return v.paused&&!v.closest('dialog').open;
  });
  await waitForCurtain();
  await at('.references .film-link').click();
  await page.waitForFunction(()=>{
    const v=document.getElementById('film');
    return v.currentTime>.05&&v.currentTime<2&&!v.paused&&!v.seeking;
  });
  await at('#curtain').click();
  await waitForCurtain();
  const player=at('#floorView');
  await player.scrollIntoViewIfNeeded();
  await at('#runNight').click();
  await page.waitForFunction(()=>document.getElementById('floorView').currentTime>.1);
  await pause(player);
  // WebKit can finish seeking before drawImage sees the newly decoded frame.
  await player.evaluate(v=>{
    if(v.requestVideoFrameCallback){
      const inspect=(_,frame)=>{
        v.presented={url:v.currentSrc,time:frame.mediaTime};
        v.requestVideoFrameCallback(inspect);
      };
      v.requestVideoFrameCallback(inspect);
    }
    v.currentTime=6.9;
  });
  const checkFrame=async stem=>{
    await page.waitForFunction(stem=>{
      const v=document.getElementById('floorView');
      return v.currentSrc.includes('/'+stem+'.')&&v.paused&&!v.seeking&&v.readyState>=3&&Math.abs(v.currentTime-6.9)<.05&&
        (!v.requestVideoFrameCallback||(v.presented?.url===v.currentSrc&&Math.abs(v.presented.time-6.9)<.025));
    },stem);
    const frame=await player.evaluate(v=>{
      const c=document.createElement('canvas');c.width=180;c.height=135;
      c.getContext('2d').drawImage(v,0,0,180,135);
      return c.toDataURL();
    });
    assert.equal(await at('[data-night="'+stem+'"]').getAttribute('aria-pressed'),'true');
    return frame;
  };
  const now=await checkFrame('night');
  await at('[data-night="night-before"]').click();
  assert.ok(await checkFrame('night-before')!==now,'The previous camera should show a different image');
  await at('[data-night="night"]').click();
  assert.ok(await checkFrame('night')===now,'Switching back should restore the same presented frame');
  assert.ok(await player.evaluate(v=>Math.abs(v.duration-13)<.05));
  // An impatient second switch should keep the active take's clock,
  // including while the replacement decoder still has no metadata.
  await player.evaluate(v=>v.play());
  await page.waitForFunction(()=>document.getElementById('floorView').currentTime>7);
  const changedAt=await player.evaluate(v=>{
    const at=v.currentTime;
    for(const key of ['night-before','night','night-before'])
      document.querySelector('[data-night="'+key+'"]').click();
    return at;
  });
  await page.waitForFunction(t=>{
    const v=document.getElementById('floorView');
    return v.currentSrc.includes('/night-before.')&&!v.paused&&!v.seeking&&v.currentTime>t+.08;
  },changedAt,{timeout:5000});
  await player.evaluate(v=>v.pause());
  await at('#palette button').last().click();
  assert.match(await at('#chip').textContent(),/#BEE0D0/);
  await at('.cutaway').scrollIntoViewIfNeeded();
  await page.waitForSelector('#level:enabled');
  await at('#level').press('End');
  assert.equal(await at('#layerNumber').textContent(),'120 / 120');
  await at('#level').press('Home');
  assert.equal(await at('#layerNumber').textContent(),'001 / 120');
  await at('#nextPose').click();
  assert.match(await at('#poseNumber').textContent(),/04 \/ 12/);
  await at('#previousPose').click();
  await at('#stride').click();
  await page.waitForFunction(()=>!document.querySelector('#poseNumber').textContent.includes('03 / 12'));
  await at('#stride').click();
  await at('#frame').press('End');
  assert.equal(await at('#count').textContent(),'24 / 24');
  await at('#spin').click();
  await page.waitForFunction(()=>document.querySelector('#frame').value!=='23');
  await at('#spin').click();
  assert.equal(await at('#closed').evaluate(el=>el.style.backgroundPosition),await at('#parted').evaluate(el=>el.style.backgroundPosition));
  const names=await at('#recipe option').evaluateAll(els=>els.map(e=>e.value));
  assert.equal(new Set(names).size,20);
  for(const name of names){
    await at('#recipe').selectOption(name);
    await page.waitForSelector('#editor:not([hidden])');
    const href=await at('#editor').getAttribute('href');
    assert.ok(href.startsWith('https://nanoodle.com/#j='));
    const {graph}=await decodeShareUrl(href);
    const file='graphs/ashglass/'+name+'.noodle-graph.json';
    assert.deepEqual(graph,JSON.parse(readFileSync(file)));
    const costNote=await at('#recipeNote').textContent();
    assert.match(costNote,[5,6,7,8].includes(parseInt(name)) ? /Runs locally/ : /paid/i);
  }
  const local=await at('a').evaluateAll(els=>els.map(el=>el.href).filter(h=>h.startsWith(location.origin)));
  for(const url of new Set(local))assert.ok((await page.request.head(url)).ok(),url);
  assert.deepEqual(failures,[]);
  await page.close();
  console.log(engine,'gallery,',layouts.length,'layouts, film, cutaway, locked cameras, all 20 graph imports and local links passed');
}
async function night(touch,quiet=false) {
  const page=await browser.newPage({
    viewport:touch ? {width:390,height:844} : {width:1370,height:850},hasTouch:touch,
    reducedMotion:quiet?'reduce':'no-preference'
  });
  checkEvents(page);
  const assets=new Set();
  page.on('request',r=>{if(r.url().includes('/assets/ashglass/')) assets.add(r.url().split('/').pop())});
  // Observe the actual volumes drawn on the game canvas. A successful
  // fetch alone would not prove the stack appeared on screen.
  await page.addInitScript(()=>{
    window.drawn={};window.turns=[];window.targets=[];window.portraits=[];
    let create;
    Object.defineProperty(window,'GrimArena',{get(){return create},set(make){
      create=(cv,...rest)=>{
        const arena=make(cv,...rest),render=arena.render;
        if(cv.id==='game')arena.render=(run,ui,...extra)=>{
          // Aiming uses the inverse of the image the player saw. Sample
          // that matrix before the next simulated tick gets painted.
          if(run.phase==='wave'&&run.aim&&ui.mouse.screen){
            const {x,y}=ui.mouse.screen,q=arena.toWorld(x,y);
            targets.push({x:q.x,y:q.y,error:Math.hypot(run.aim.x-q.x,run.aim.y-q.y)});
          }
          const result=render(run,ui,...extra);
          if(run.phase==='wave'&&!window.firstWave)
            window.firstWave={tick:run.tick,layered:!!window.drawn.idle,entered:!document.getElementById('nave-entry')};
          return result;
        };
        return arena;
      };
    }});
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      const volume=image?.dataset?.volume;
      if(volume){
        window.drawn[volume]=true;
        if(+image.dataset.open>.11)window.drawn[volume+'-open']=true;
        if(this.canvas.id==='game'&&['idle','walk'].includes(volume)&&args[6]===args[7]){
          window.played=image;
          turns.push({a:+image.dataset.yaw,k:+image.dataset.open,cuts:+image.dataset.cuts,
            z:this.getTransform().a*960/this.canvas.width});
        }
        if(this.canvas.id==='living-portrait'&&['idle','walk'].includes(volume)){
          portraits.push({image,angle:+image.dataset.yaw});
          window.portraitSheet=image;
        }
      }
      if(image?.src?.includes('/assets/ashglass/')){
        const key=image.src.split('/').pop();
        if(key==='vigil.webp') window.drawn['row'+(args[1]/160)]=true;
        else window.drawn[key]=true;
      }
      return draw.call(this,image,...args);
    };
    if (!localStorage.getItem('grimpack-road-v1-vigil')) localStorage.setItem('grimpack-road-v1-vigil','original');
  });
  if (!touch&&!quiet) {
    await page.goto(path('?art=classic'));
    await page.waitForSelector('#title-screen:visible');
    assert.equal(await page.locator('body.ashglass').count(),0);
    assert.equal(assets.size,0);
  }
  if(touch) {
    await page.goto(path('ashglass/'));
    await page.tap('#sound');
    await page.tap('#open');
    await page.waitForFunction(()=>document.querySelector('.stage').dataset.visit==='1');
    await page.tap('.play');
    await page.waitForSelector('#title-screen:not([inert]) #btn-start');
    await page.goto(path('?art=ashglass&night=1'));
  }else {
    // Stall the very first pose. The small 3D knight should already be
    // turning, but combat must not consume a tick behind the doorway.
    let release,held=false;
    const wait=new Promise(resolve=>{release=resolve});
    await page.route('**/assets/ashglass/idle.agz',async route=>{
      held=true;
      await wait;
      await route.continue();
    });
    try{
      await page.goto(path('?art=ashglass&guide=knell'),{waitUntil:'domcontentloaded'});
      const entry=page.locator('#nave-entry canvas[data-cuts]');
      await entry.waitFor();
      const measure=await entry.boundingBox();
      assert(Math.abs(measure.width-measure.height)<1);
      const frame=()=>entry.evaluate(c=>c.toDataURL());
      const start=await frame();
      await page.waitForTimeout(430);
      assert.ok(held);
      assert.equal(await frame()===start,quiet,'The entrance should follow the motion setting');
      assert.ok(await page.evaluate(()=>!window.firstWave&&!localStorage.getItem('grimpack-nave-v1-vigil')));
    }finally{release()}
  }
  await page.waitForSelector('#app[data-phase=wave]:not([data-practice])');
  await page.waitForFunction(()=>window.drawn.bell && window.drawn.idle);
  assert.deepEqual(await page.evaluate(()=>window.firstWave),{tick:0,layered:true,entered:true});
  assert.ok(await page.locator('#echo-ready').isHidden());
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.ok(await page.evaluate(()=>document.querySelector('body').classList.contains('ashglass')));
  assert.equal(await page.evaluate(()=>localStorage.getItem('grimpack-road-v1-vigil')),'original');
  const save=await page.evaluate(()=>localStorage.getItem('grimpack-nave-v1-vigil'));
  assert.ok(save && JSON.parse(save));
  await page.waitForFunction(quiet=>window.drawn[quiet?'transept.webp':'pools.webp'] &&
    window.drawn['company.webp'] && window.drawn['choir-cuts.webp'],quiet);
  if(quiet)assert.equal(await page.evaluate(()=>!!window.drawn['pools.webp']),false);
  if(!quiet){
    await page.waitForFunction(()=>turns.some(v=>Math.abs(v.z-1)<.001&&v.cuts===240));
    if(touch){
      await page.waitForFunction(()=>new Set(portraits.map(q=>q.angle)).size>=6);
      assert(await page.evaluate(()=>played===portraitSheet),'The close-up did not use the knight from play');
      assert(await page.locator('#living-portrait').isVisible());
    }
    if(!touch){
      await page.waitForFunction(()=>new Set(turns.map(v=>Math.floor(v.a/10))).size>=5);
      assert(await page.evaluate(()=>turns.every(v=>v.k===0)),'Idle armor opened without a cue');
      const rect=await page.locator('#game').boundingBox();
      await page.mouse.move(rect.x+.71*rect.width,rect.y+.51*rect.height);
      await page.mouse.down();
      await page.keyboard.down('d');
      await page.waitForFunction(()=>targets.length>=12);
      await page.keyboard.up('d');
      await page.mouse.up();
      assert(await page.evaluate(()=>targets.every(t=>t.error<.01)),'Held aim slipped with the camera');
      await page.keyboard.press('b');
      await page.waitForFunction(()=>Math.abs(turns.at(-1).z-1)<.001);
      await page.keyboard.press('Escape');
      assert(await page.evaluate(()=>turns.every(v=>Math.abs(v.z-1)<.001)));
    }
  }else {
    assert(await page.locator('#btn-layers').isHidden());
    assert(await page.evaluate(()=>turns.every(t=>Math.abs(t.z-1)<.001)));
  }
  // A charged bell is playable once there is a target in the room.
  await page.waitForSelector((touch?'#touch-knell':'#btn-knell')+':enabled');
  if (touch) await page.tap('#touch-knell');
  else await page.keyboard.press('e');
  if (!quiet) {
    await page.waitForFunction(()=>window.drawn.tongue && window.drawn['idle-open']);
    assert(await page.evaluate(()=>!window.drawn.witness&&turns.every(v=>v.k<=.24)));
    await page.keyboard.down('a');
    await page.waitForFunction(()=>window.drawn.walk);
    await page.keyboard.up('a');
  }else {
    await page.waitForFunction(()=>document.getElementById('btn-knell').disabled);
    await page.waitForTimeout(450);
    assert.ok(await page.evaluate(()=>!window.drawn.witness && !window.drawn['idle-open'] && !window.drawn['pressure.webp']));
  }
  for(const name of ['knight','idle','walk','bell','vesper','witness','company-play','hand'])assert(assets.has(name+'.agz'),name);
  await page.reload();
  await page.waitForSelector('#app[data-phase=wave]:not([data-practice])');
  assert.equal(await page.evaluate(()=>localStorage.getItem('grimpack-road-v1-vigil')),'original');
  assert.ok(await page.evaluate(()=>!!localStorage.getItem('grimpack-nave-v1-vigil')));
  if(!touch && !quiet){
    await page.goto(path('?art=ashglass'));
    await page.waitForSelector('#resume-road:visible');
    assert.equal(await page.locator('#btn-hunt').evaluate(a=>a.href),path('ashglass/'));
    assert.equal(await page.locator('#btn-trailer').evaluate(a=>a.href),path('assets/ashglass/the-drowned-nave.mp4'));
    assert.equal(await page.evaluate(()=>localStorage.getItem('grimpack-road-v1-vigil')),'original');
  }
  assert.deepEqual(failures,[]);
  console.log(engine,touch?'touch':'keyboard',quiet?'reduced motion':'Knell, reflection, walking', 'and separate checkpoint passed');
  await page.close();
}
try {
  await study();
  await night(false);
  await night(true);
  await night(false,true);
} finally {
  await browser.close();
  if (server) server.close();
}
