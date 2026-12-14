// Test what reaches the combat canvas. A 200 from a volume URL could
// still mean that an unrelated atlas was doing the drawing.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium,firefox,webkit} from 'playwright';
import {preview} from './serve.mjs';

const engine=process.env.BROWSER||'chromium';
const server=process.env.ART_URL?null:preview().listen(0,'127.0.0.1');
if(server)await once(server,'listening');
const base=process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/';
const browser=await ({chromium,webkit,firefox})[engine].launch();
const errors=[];
const sizes=[[320,670],[390,844],[667,375],[844,390],[768,1024],[1098,758],[1400,874]];
async function openPage(touch){
  const page=await browser.newPage({hasTouch:touch,viewport:{width:1360,height:832}});
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(/^http/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)errors.push('Unexpected '+r.url())});
  // Explicitly deny the obsolete sheets for all live passes.
  await page.route(/\/assets\/ashglass\/(vigil|pressure)\.webp(?:\?.*)?$/,r=>{
    errors.push('Requested atlas '+r.request().url());
    return r.abort();
  });
  return page;
}
async function bounds(page,selectors,viewports=sizes){
  for(const [width,height] of viewports){
    await page.setViewportSize({width,height});
    const check=await page.evaluate(async s=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const boxes=Array.from(document.querySelectorAll(s)).map(el=>{
        const {x,y,width:w,height:h}=el.getBoundingClientRect();
        return {id:el.id||el.tagName,x,y,w,h};
      }).filter(p=>p.w&&p.h);
      const clipped=boxes.filter(p=>p.x<-1||p.x+p.w>innerWidth+1);
      const overlap=boxes.filter((a,i)=>boxes.some((b,j)=>i<j&&
        a.x<b.x+b.w-.7&&b.x<a.x+a.w-.7&&a.y<b.y+b.h-.7&&b.y<a.y+a.h-.7));
      return {clipped,overlap,overflow:document.documentElement.scrollWidth-innerWidth};
    },selectors);
    assert(!check.clipped.length && !check.overlap.length && check.overflow<2,width+' '+JSON.stringify(check));
  }
}
async function live(){
  const p=await openPage(true), canvas=p.locator('#game');
  await p.addInitScript(()=>{
    window.latest={};window.seen={};window.exposures=[];
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...a){
      const name=img?.dataset?.volume;
      if(name && this.canvas.id==='game'){
        window.latest[name]=img;
        const state=window.seen[name]??={count:0,top:0};
        state.count++;state.top=Math.max(state.top,+img.dataset.open);
        if(['walk','idle'].includes(name)&&a[6]===a[7]){
          const z=this.getTransform().a*960/this.canvas.width;
          exposures.push({name,z,k:+img.dataset.open,yaw:+img.dataset.yaw,cuts:+img.dataset.cuts});
        }
      }
      return draw.call(this,img,...a);
    };
  });
  const scene=id=>base+'?art=ashglass&fight='+id+'&impact=1&layers=1';
  await p.goto(scene('knell'));
  await p.waitForSelector('#echo-ready:visible');
  await p.waitForFunction(()=>latest.walk?.width===384 && latest.husk && latest.bell);
  const controls='#topbar .tools button, #layer-lens input, #echo-ready, #btn-knell, #btn-barrier, #btn-dash';
  await bounds(p,controls);
  assert.equal(await canvas.getAttribute('data-layers'),'open');
  const input=(id,value)=>p.locator('#layer-'+id).evaluate((el,n)=>{
    el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  // Wait for the actual fine volume before comparing the return pixel for pixel.
  await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/walk-fine.agz')));
  await p.evaluate(async()=>{const m=await import('./ashglass/living.mjs?v=25.1.0');await m.volume('walk-fine')});
  await input('split',0);
  await p.waitForFunction(()=>+latest.walk.dataset.open===0);
  const snapshot=()=>p.evaluate(()=>latest.walk.toDataURL());
  const a=await snapshot();
  await input('turn',87);
  await p.waitForFunction(()=>+latest.walk.dataset.yaw===138);
  assert(a!==await snapshot(),'Turn left the same pixels');
  await input('split',100);
  await p.waitForFunction(()=>+latest.walk.dataset.open===1 && +latest.bell.dataset.open===1);
  const opened=await snapshot();
  await input('turn',0);
  await p.waitForFunction(()=>+latest.walk.dataset.yaw===51);
  assert(opened!==await snapshot(),'Opening froze the turn');
  await input('split',0);
  await p.waitForFunction(()=>+latest.walk.dataset.open===0);
  assert(a===await snapshot(),'The armor drifted when closed');
  const box=await canvas.boundingBox();
  await p.mouse.move(box.x+box.width*.45,box.y+box.height*.49);
  await p.mouse.down();
  await p.mouse.move(box.x+box.width*.64,box.y+box.height*.21,{steps:4});
  await p.mouse.up();
  await p.waitForFunction(()=>+latest.walk.dataset.yaw>300 && +latest.walk.dataset.open>.3);
  assert(await p.locator('#echo-ready').isVisible(),'Turning started the fight');
  await p.tap('#btn-layers');
  assert.equal(await canvas.getAttribute('data-layers'),'live');
  await p.keyboard.press('l');
  assert.equal(await canvas.getAttribute('data-layers'),'open');
  await p.evaluate(()=>exposures.length=0);
  await p.keyboard.down('d');
  await p.waitForFunction(()=>exposures.some(e=>e.name==='walk'&&Math.abs(e.z-1)<.001&&e.cuts===240&&e.k<.15));
  await p.keyboard.up('d');
  assert(await p.locator('#layer-lens').isHidden());
  assert.equal(await canvas.getAttribute('data-layers'),'live');
  assert(await p.locator('#btn-layers').isHidden());
  assert(await p.evaluate(()=>new Set(exposures.map(e=>e.yaw)).size>4));
  await p.keyboard.press('l');
  await p.waitForFunction(()=>Math.abs(exposures.at(-1)?.z-1)<.001 && +latest.idle?.dataset.open<.05);
  assert.equal(await p.locator('#btn-layers').getAttribute('aria-pressed'),'false');
  await p.evaluate(()=>{seen.idle.top=0;seen.bell.top=0});
  await p.keyboard.press('e');
  await p.waitForFunction(()=>seen.idle.top>.12 && seen.tongue);
  assert(await p.evaluate(()=>seen.idle.top<=.24&&seen.bell.top<.16&&!seen.witness));
  await p.setViewportSize({width:390,height:844});
  await p.goto(scene('grasp'));
  await p.waitForFunction(()=>latest.hand && latest.hand.width===384);
  await input('split',0);
  await p.waitForFunction(()=>+latest.hand.dataset.open===0);
  await p.tap('#touch-dash');
  await p.waitForFunction(()=>seen.hand?.top>.95 && document.getElementById('layer-lens').hidden);
  await p.goto(scene('vesper'));
  await p.waitForFunction(()=>latest.vesper?.width===384);
  // Night ten has the widest counters. Include both sides of the
  // portrait breakpoints, and make sure the pause button still fits.
  await bounds(p,controls+', #fires, #hud .vital, #hud .count',
    [[320,670],[375,720],[401,790],[431,868],[390,844]]);
  await p.keyboard.press('l');
  await p.tap('#echo-ready');
  await p.waitForFunction(()=>seen.vesper?.top>.96 && latest.vesper.dataset.open==='0');
  assert(await p.evaluate(()=>!Object.keys(localStorage).some(k=>/^grimpack-(nave|impact|road)-v1-/.test(k))));
  console.log(engine,'live turn, split, exact return, hand, Vesper, moving handoff, full arena, keyboard and touch passed without old atlases');
  await p.close();
}
async function comparisons(){
  const p=await openPage(false);
  await p.goto(base+'ashglass/compare.html');
  await p.evaluate(()=>{
    // The first tab already says "cast". Its previous drawing can still
    // be visible between navigation and the new hashchange handler.
    window.openedPlate=location.hash;
    addEventListener('hashchange',()=>{window.openedPlate=location.hash});
    return document.fonts.ready;
  });
  const ready=async (hash='')=>{
    const status=await p.waitForFunction(hash=>{
      if(window.openedPlate!==hash)return false;
      const el=document.querySelector('#status');
      return el.hidden?'painted':el.textContent.includes('Reload')?'failed':false;
    },hash);
    assert.equal(await status.jsonValue(),'painted','Artwork unavailable at '+p.url());
  };
  const controls='header a,.selector button,.selector select,.rulers input,#wipe-tools button,#outline,#choices button';
  await ready();
  for(const [tab,total] of [['cast',19],['hand',5],['arena',3]]){
    await p.locator('nav a[href="#'+tab+'"]').click();
    await p.waitForSelector('.tray[data-show='+tab+']');
    await ready('#'+tab);
    await bounds(p,controls);
    const subjects=await p.locator('#choice option').evaluateAll(els=>els.map(el=>[el.value,el.text]));
    assert.equal(subjects.length,total);
    for(const [key,name] of subjects){
      await p.locator('#choice').selectOption(key);
      await p.waitForFunction(text=>document.querySelector('#subject').textContent===text,name);
      await ready('#'+tab+'/'+key);
      if(tab==='arena'){
        for(const n of [100,0,50]){
          await p.locator('[data-at="'+n+'"]').click();
          assert.equal(await p.locator('#wipe').inputValue(),String(n));
        }
        await p.locator('#wipe').press('ArrowRight');
        assert.equal(await p.locator('#wipe').inputValue(),'51');
      }else{
        const counts=await p.locator('#'+tab+'-view canvas').evaluateAll(els=>els.map(c=>{
          const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let count=0;
          for(let i=3;i<data.length;i+=4)if(data[i]>0)count++;
          return count;
        }));
        assert(counts.every(n=>n>100),key+' missing pixels '+counts);
        if(tab==='hand'){
          assert.match(await p.locator('#pixels').textContent(),/^0 of (359,552|1,714,688) alpha/);
          await p.locator('#outline').click();
          if(key!=='pack'){
            await p.locator('#choices button').last().click();
            await p.waitForFunction(()=>document.querySelector('#percent').textContent==='83%');
          }
        }else if(key==='knight'||key==='thief'){
          await p.locator('#choices button').nth(2).click();
          await p.waitForSelector('#choices button:nth-child(3)[aria-pressed=true]');
          await p.locator('#choices button').nth(2).click();
          await p.locator('#spread').press('Home');
          await p.waitForFunction(()=>document.querySelector('#percent').textContent==='0%');
        }
      }
    }
  }
  console.log(engine,'19 cast comparisons, all five hand views and three arena wipes across seven sizes passed');
  await p.close();
}
async function carry(){
  const p=await openPage(false);
  // Capture the shell before the separately lit occupant is composited
  // behind it. Compare only a canvas that actually reached the world.
  await p.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype;
    const draw=proto.drawImage,put=proto.putImageData;
    const shells=new WeakMap();
    proto.putImageData=function(data,x,y,...rest){
      const value=put.call(this,data,x,y,...rest);
      if(data.width===512 && x<0){
        const c=document.createElement('canvas');
        c.width=c.height=512;
        draw.call(c.getContext('2d'),this.canvas,-x,-y);
        shells.set(this.canvas,c);
      }
      return value;
    };
    proto.drawImage=function(img,...args){
      if(this.canvas.id==='game' && shells.has(img))window.shell=shells.get(img);
      return draw.call(this,img,...args);
    };
  });
  for(const id of ['knight','bell','vesper','walk']){
    const key=id==='walk'?'knight':id;
    await p.goto(base+'ashglass/');
    await p.locator('[data-relic='+key+']').click();
    await p.waitForSelector('#open:enabled');
    await p.locator('#figure').press('ArrowLeft');
    if(id!=='bell'){
      await p.locator('#open').click();
      await p.waitForFunction(()=>document.querySelector('.stage').style.getPropertyValue('--heat')==='1');
    }
    if(id==='walk')await p.locator('#walk').click();
    await p.waitForFunction(id=>{
      const url=new URL(document.querySelector('#in-combat').href);
      return url.searchParams.get('relic')===id && url.searchParams.get('yaw')===
        document.querySelector('#figure').getAttribute('aria-valuenow') &&
        (id!=='walk'||Number(url.searchParams.get('step'))>0);
    },id);
    // The walk keeps moving. Read its link and the stamped canvas together.
    const [expected,url]=await p.evaluate(()=>[document.querySelector('#sculpture').toDataURL(),document.querySelector('#in-combat').href]);
    if(id==='walk')await p.goto(url);
    else await p.locator('#in-combat').click();
    await p.waitForSelector('#layer-lens:visible');
    await p.waitForFunction(()=>!!window.shell);
    assert(expected===await p.evaluate(()=>window.shell.toDataURL()),id+' changed in transit');
  }
  await p.close();
  console.log(engine,'gallery poses of knight, bell, Vesper and stride matched the combat canvas pixel for pixel');
}
async function film(){
  const p=await openPage(true),url=base+'ashglass/layers.html';
  await p.goto(url);
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.1);
  const source=await p.locator('video').evaluate(v=>{
    v.pause();return [v.videoWidth,v.videoHeight,v.duration,v.currentSrc.split('/').pop()];
  });
  assert(source[0]===900 && source[1]===600 && Math.abs(source[2]-920/60)<.02);
  await bounds(p,'header a, .choice a, video, h2');
  await p.setViewportSize({width:390,height:844});
  for(const id of ['knight','bell','hand','vesper']){
    await p.tap('a[href="#'+id+'"]');
    await p.waitForFunction(id=>document.getElementById('inspect').href.includes('relic='+id) &&
      !document.querySelector('video').seeking,id);
    const href=await p.locator('#inspect').evaluate(a=>a.href);
    await p.tap('#inspect');
    await p.waitForSelector('#layer-lens:visible');
    assert.equal(await p.locator('#game').getAttribute('data-layers'),'open');
    assert.equal(await p.locator('#layer-split').inputValue(),new URL(href).searchParams.get('split'));
    assert.equal(await p.locator('#layer-turn').inputValue(),new URL(href).searchParams.get('turn'));
    await p.goto(url);
    await p.waitForFunction(()=>document.querySelector('video').readyState>=1);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.goto(url+'#bell');
  await p.waitForFunction(()=>document.querySelector('video').paused &&
    document.getElementById('inspect').href.includes('relic=bell'));
  console.log(engine,source[3],'played, all four chapter links opened in the game and reduced motion paused');
  await p.close();
}
try{
  const only=process.argv.slice(2).find(arg=>arg.endsWith('-only'));
  if(!only||only==='--live-only')await live();
  if(!only||only==='--compare-only')await comparisons();
  if(!only||only==='--carry-only')await carry();
  if(!only||only==='--film-only')await film();
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.error(errors.slice(0,8));
  await browser.close();server?.close();
}
