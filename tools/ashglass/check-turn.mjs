// Check the public play link, including the case that prompted this test:
// the knight is large enough, but walking kept canceling the turn.
import {chromium,firefox,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {preview} from './serve.mjs';

const name=process.env.BROWSER||'chromium';
const server=process.env.ART_URL?null:preview(process.cwd(),{playAtRoot:true}).listen(0,'127.0.0.1');
if(server)await once(server,'listening');
const base=process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/';
const browser=await ({chromium,firefox,webkit})[name].launch();
const slot='grimpack-nave-v1-vigil';
const errors=[];
async function open({touch=false,quiet=false}={}){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1260,height:810},
    hasTouch:touch,reducedMotion:quiet?'reduce':'no-preference'});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await page.addInitScript(()=>{
    window.views=[];
    let make;
    Object.defineProperty(window,'GrimArena',{get:()=>make,set:factory=>{
      make=(...args)=>{
        const arena=factory(...args),draw=arena.render;
        if(args[0].id==='game')arena.render=(s,...rest)=>{
          window.state=s;
          return draw(s,...rest);
        };
        return arena;
      };
    }});
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      const data=img?.dataset;
      if(this.canvas.id==='game' && args[6]===args[7] && ['walk','idle'].includes(data?.volume) && state.phase==='wave'){
        views.push({tick:state.tick,step:data.volume,cut:+data.cuts,angle:+data.yaw,k:+data.open,
          z:this.getTransform().a*960/this.canvas.width});
      }
      return draw.call(this,img,...args);
    };
  });
  return page;
}
async function enter(p,path){
  await p.goto(base+path,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#turn-ring:visible');
  await p.waitForFunction(()=>views.length>0 && document.getElementById('game').dataset.layers==='live');
  assert.equal(await p.title(),'Ashglass · The Turn · Grimpack');
  assert(await p.locator('#btn-knell').isEnabled());
}
async function fit(p){
  for(const [width,height] of [[320,568],[390,844],[640,360],[844,390],[1024,768],[1536,864]]){
    await p.setViewportSize({width,height});
    const visible=await p.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const rects=[...document.querySelectorAll('#the-turn a,#the-turn button,.turn-title')].map(el=>el.getBoundingClientRect()).filter(r=>r.width);
      return rects.every((q,i)=>q.left>=0&&q.top>=0&&q.right<=innerWidth+1&&q.bottom<=innerHeight+1&&
        rects.every((r,j)=>i===j||r.left>=q.right||q.left>=r.right||r.top>=q.bottom||q.top>=r.bottom));
    });
    assert(visible,'Opening controls overlap or leave the viewport at '+width);
  }
}
async function firstNight(){
  const p=await open();
  await enter(p,server?'':'play/');
  const url=new URL(p.url());
  if(url.pathname!==new URL('play',base).pathname){
    assert.equal(url.pathname,new URL('index.html',base).pathname);
    for(const [key,value] of Object.entries({art:'ashglass',night:'1',turn:'1'}))
      assert.equal(url.searchParams.get(key),value);
  }
  await p.waitForFunction(()=>new Set(views.map(v=>Math.floor(v.angle/30))).size===12 && views.some(v=>v.k>.58));
  assert(await p.evaluate(()=>views.every(v=>v.tick===78&&v.z>3.3) && state.player.hp===100 && views.some(v=>v.cut===240)));
  const checkpoint=await p.evaluate(id=>localStorage.getItem(id),slot);
  assert.equal(JSON.parse(checkpoint).seed,2);
  await p.keyboard.press('l');
  await p.waitForFunction(()=>Math.abs(views.at(-1).z-1)<.01);
  await p.keyboard.press('l');
  await p.waitForFunction(()=>views.at(-1).z>3.3);
  await p.keyboard.press('e');
  await p.waitForFunction(()=>state.stats.knells===1&&views.some(v=>v.tick>78&&v.k>.92));
  assert(await p.locator('#the-turn').isHidden());
  await p.reload();
  await p.waitForSelector('#turn-ring');
  assert.equal(await p.locator('#app[data-practice]').count(),0);
  assert.equal(await p.evaluate(id=>localStorage.getItem(id),slot),checkpoint);
  await p.keyboard.press('Space');
  await p.waitForFunction(()=>state.tick>80&&state.player.dashCd>0);
  await p.close();
  console.log(name,'full turn at the held opening, actual bell on first input, repeat visit and first dash passed');
}
async function menu(){
  const p=await open({touch:true});
  await p.goto(base+'?art=classic',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#btn-ashglass:visible');
  for(const [width,height] of [[320,568],[390,844],[428,320],[480,320],[568,320],[844,390],[1024,768],[1366,768]]){
    await p.setViewportSize({width,height});
    assert(await p.evaluate(async()=>{
      await document.fonts.ready;
      const button=document.getElementById('btn-ashglass'),box=button.getBoundingClientRect();
      return box.left>=0&&box.right<=innerWidth+1&&box.top>=0&&box.bottom<=innerHeight+1&&
        [...document.querySelectorAll('#title-screen button,#title-screen a')].every(el=>{
          const r=el.getBoundingClientRect();
          return el===button||!r.width||r.right<=box.left||r.left>=box.right||r.top>=box.bottom||r.bottom<=box.top;
        });
    }),'Overlapping title controls at '+width);
  }
  await p.setViewportSize({width:390,height:844});
  await p.tap('#diff-torment');
  await p.tap('#btn-ashglass');
  await p.waitForSelector('#turn-ring:visible');
  assert.equal(new URL(p.url()).searchParams.get('mode'),'torment');
  assert(await p.evaluate(()=>!!localStorage.getItem('grimpack-nave-v1-torment')));
  await p.close();
  console.log(name,'title link, selected difficulty and eight sizes passed');
}
async function campaign(){
  const p=await open();
  await p.goto(base+'?art=ashglass&night=1',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#app[data-phase="wave"]');
  await p.keyboard.down('d');
  await p.waitForFunction(()=>state.tick>=44);
  await p.keyboard.up('d');await p.keyboard.down('a');
  await p.waitForFunction(()=>state.tick>=128);
  await p.keyboard.up('a');await p.keyboard.down('d');
  await p.waitForFunction(()=>state.tick>=214);
  await p.keyboard.up('d');await p.keyboard.down('a');
  await p.waitForFunction(()=>state.tick>=318);
  await p.keyboard.up('a');
  const walk=await p.evaluate(()=>views.filter(v=>v.step==='walk'&&v.tick<=320));
  const sectors=new Set(walk.map(v=>Math.floor(v.angle/30))).size;
  assert(sectors>=10,'Walking armor stalled in '+sectors+' sectors');
  assert(walk.some(v=>v.k>.55),'Moving never revealed the shroud');
  assert(walk.some(v=>v.k<.12&&v.angle>165&&v.angle<235),'The back was never visible');
  await p.close();
  console.log(name,'walking campaign with three reversals, intact back, shroud and',sectors,'sectors passed');
}
async function returning(){
  const p=await open({touch:true,quiet:true});
  await p.goto(base+'?art=classic');
  const saved=await p.evaluate(id=>{
    const g=GrimEngine.create({seed:107,campaign:true,difficulty:'vigil'});
    g.openPack();g.takeCard(0);
    const checkpoint=g.checkpoint();
    localStorage.setItem(id,checkpoint);
    localStorage.setItem('grimpack-settings',JSON.stringify({reduced:true,subdued:true}));
    localStorage.setItem('grimpack-road-v1-vigil','outside');
    return checkpoint;
  },slot);
  await enter(p,'play/');
  await p.waitForSelector('#app[data-practice=play] #the-turn>a');
  await fit(p);
  assert(await p.evaluate(()=>views.every(v=>v.k===0&&v.angle===views[0].angle)));
  await p.setViewportSize({width:390,height:844});
  await p.tap('#turn-motion');
  await p.waitForFunction(()=>new Set(views.map(v=>v.angle)).size>=6);
  assert.equal(await p.locator('#turn-motion').textContent(),'Show the shroud');
  await p.tap('#turn-motion');
  await p.waitForFunction(()=>views.some(v=>v.k>.58));
  await p.tap('#turn-ring');
  await p.waitForFunction(()=>state.stats.knells===1);
  await p.tap('#btn-mute');
  const stored=await p.evaluate(id=>[localStorage.getItem(id),localStorage.getItem('grimpack-road-v1-vigil'),
    JSON.parse(localStorage.getItem('grimpack-settings'))],slot);
  assert.deepEqual(stored.slice(0,2),[saved,'outside']);
  assert(stored[2].reduced&&stored[2].subdued);
  for (const direct of [false,true]) {
    if(direct){
      await enter(p,'play');
      await p.tap('#the-turn>a');
    }else{
      await p.tap('#btn-pause');
      await p.tap('#end-practice');
    }
    await p.waitForFunction(()=>window.state?.seed===107 && state.phase==='build' && state.hand.length);
    assert.equal(await p.evaluate(id=>localStorage.getItem(id),slot),saved);
  }
  await p.close();
  console.log(name,'touch, six sizes, temporary motion, intact save, and return to the saved deal passed');
}
async function matchedFilm(){
  const p=await open({touch:true});
  await p.goto(base+'ashglass/turn.html');
  const movie=p.locator('video');
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.15);
  const selected=await movie.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,v.currentSrc.split('/').pop()]);
  assert(selected[0]===1280&&selected[1]===720&&Math.abs(selected[2]-8)<.02);
  for(const n of [124,365,174]){
    await p.tap('[data-frame="'+n+'"]');
    await p.waitForFunction(n=>{
      const v=document.querySelector('video');
      return v.paused&&!v.seeking&&v.readyState>1&&Math.abs(v.currentTime-n/60)<.019&&
        document.querySelector('button[aria-current]')?.dataset.frame===String(n);
    },n);
  }
  for(const side of ['before','now','both']){
    await p.tap('[data-side="'+side+'"]');
    assert.equal(await movie.evaluate(v=>v.dataset.view||'both'),side);
    assert(Math.abs(await movie.evaluate(v=>v.currentTime)-2.9)<.02);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.reload();
  assert(await movie.evaluate(v=>v.paused));
  await p.tap('.try');
  await p.waitForSelector('#turn-ring:visible');
  await p.close();
  console.log(name,selected[3],'comparison played, three stops, enlarged views and play link passed');
}
async function olderLink(){
  const p=await open();
  await p.goto(base+'?art=ashglass&fight=knell&impact=1',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#echo-ready:visible');
  await p.waitForFunction(()=>new Set(views.map(v=>Math.floor(v.angle/30))).size>=7);
  assert(await p.evaluate(()=>views.every(v=>v.tick===views[0].tick && v.z>2)));
  await p.keyboard.press('e');
  await p.waitForFunction(()=>state.tick>views[0].tick && state.stats.knells===1);
  await p.close();
  console.log(name,'previous fight link turns while awaiting input and resumes on E');
}
try{
  await firstNight();
  await menu();
  await campaign();
  await returning();
  await olderLink();
  await matchedFilm();
  assert.deepEqual(errors,[]);
}finally{await browser.close();server?.close()}
