// Run against the workspace or set ART_URL for the private Tailscale build.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium,firefox,webkit} from 'playwright';
import {scenes} from '../../ashglass/moments.mjs';
import {preview} from './serve.mjs';

const name=process.env.BROWSER||'chromium';
const browser=await ({chromium,firefox,webkit})[name].launch();
const server=process.env.ART_URL ? null : preview().listen(0,'127.0.0.1');
if (server) await once(server,'listening');
const base=new URL(process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/');
const review=new URL('ashglass/fights.html',base);
const failures=[];
async function player(quiet=false,touch=false) {
  const page=await browser.newPage({
    viewport:touch?{width:390,height:844}:{width:1366,height:768},
    reducedMotion:quiet?'reduce':'no-preference',hasTouch:touch
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>failures.push(e.message));
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)failures.push('External request '+r.url());
  });
  page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url())});
  return page;
}
async function checkCompare(){
  const page=await player(true);
  const click=s=>page.locator(s).click();
  await page.goto(review.href);
  await page.evaluate(()=>document.fonts.ready);
  for(const [width,height] of [[320,586],[375,667],[390,844],[520,763],[540,720],[667,375],[844,390],[915,430],[768,1024],[1024,768],[1366,768],[1440,900]]){
    await page.setViewportSize({width,height});
    const geometry=await page.evaluate(()=>{
      const targets=[...document.querySelectorAll('header a,.filmbar button,.controls button,.frame,#moments button')];
      const boxes=targets.map(n=>n.getBoundingClientRect());
      return {
        overflow:document.documentElement.scrollWidth-innerWidth,
        clipped:boxes.some(r=>r.x<-.6 || r.right>innerWidth+.6),
        overlap:boxes.some((r,i)=>boxes.some((s,j)=>i<j && r.left<s.right-.25 && s.left<r.right-.25 &&
          r.top<s.bottom-.25 && s.top<r.bottom-.25))
      };
    });
    assert(geometry.overflow<1&&!geometry.clipped&&!geometry.overlap,width+' '+JSON.stringify(geometry));
  }
  async function exact(n,key){
    await page.waitForFunction(([n,k])=>{
      const v=document.querySelector('video:not([hidden])');
      return v.currentSrc.includes('-'+k+'.')&&v.paused&&!v.seeking&&v.readyState>=2&&
        Math.floor(v.currentTime*60)===n&&document.querySelector('#position').valueAsNumber===n;
    },[n,key],{timeout:9000}).catch(async e=>{
      console.log('Wanted',n,key,'found',await page.evaluate(()=>[...document.querySelectorAll('video')].map(v=>
        [v.hidden,v.currentSrc,v.readyState,v.paused,v.seeking,v.currentTime,v.error?.message,document.querySelector('#position').value])));
      throw e;
    });
  }
  for(const [i,s] of scenes.entries()){
    if(i)await click('nav a[href="#'+s.id+'"]');
    await exact(s.poster-s.first,'proposed');
    assert.equal(await page.locator('#scene').textContent(),s.title);
    for(const [tick] of s.moments){
      const n=tick-s.first;
      await click('#moments [data-frame="'+n+'"]');await exact(n,'proposed');
      await click('#current');await exact(n,'current');
      await page.keyboard.press('b');await exact(n,'proposed');
    }
    const last=s.moments.at(-1)[0]-s.first;
    await page.keyboard.press('ArrowLeft');await exact(last-1,'proposed');
    await click('#forward');await exact(last,'proposed');
    assert(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0)));
  }
  await click('#view');assert(await page.locator('.film.full').count());
  await click('#view');assert(!await page.locator('.film.full').count());
  await click('#sound');await click('#speed');await click('#playback');
  await page.waitForFunction(()=>{
    const v=document.querySelector('video:not([hidden])');return !v.paused&&!v.muted&&v.playbackRate===.5;
  });
  await page.keyboard.press('a');
  await page.waitForFunction(()=>!document.querySelector('#earlier').paused&&document.querySelector('#clip').paused);
  await click('#toggle');await click('#sound');
  assert(await page.evaluate(()=>[...document.querySelectorAll('video')].every(v=>v.paused&&v.muted)));
  assert.deepEqual(failures,[]);
  console.log(name,'4 scenes, 16 paired stops, keyboard, speed, audio and 12 layouts passed');
  await page.close();
}
async function battle(touch,quiet=false){
  const page=await player(quiet,touch);
  await page.addInitScript(()=>{
    localStorage.setItem('grimpack-road-v1-vigil','road');
    localStorage.setItem('grimpack-nave-v1-vigil','gallery');
    window.fightSheets={};
    // Track the same sheet through an optional decode, and only count it
    // when a patch of those pixels is actually copied to a canvas.
    const sources=new WeakMap();
    if(window.createImageBitmap){
      const decode=window.createImageBitmap.bind(window);
      window.createImageBitmap=async (source,...args)=>{
        const image=await decode(source,...args);
        if(source.src)sources.set(image,source.src);
        return image;
      };
    }
    const paint=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      const url=image?.src||sources.get(image);
      if(url?.includes('/assets/ashglass/'))window.fightSheets[url.split('/').pop()]=true;
      if(this.canvas.id==='game' && image?.dataset?.volume)
        window.fightSheets[image.dataset.volume+(+image.dataset.open>.11?'-open':'')]=true;
      return paint.call(this,image,...args);
    };
  });
  if(touch){
    await page.goto(review.href);
    if(!quiet)await page.waitForFunction(()=>document.querySelector('#clip').currentTime>.12);
    await page.tap('.journey');
    await page.waitForSelector('#title-screen:not([inert]) #btn-start');
    await page.goto(new URL('?art=ashglass&night=1&impact=1',base).href);
  }else await page.goto(new URL('?art=ashglass&night=1&impact=1',base).href);
  await page.waitForSelector('#app[data-phase=wave]:not([data-practice])');
  await page.waitForFunction(()=>window.fightSheets.idle && window.fightSheets.bell);
  const trigger=touch?'#touch-knell':'#btn-knell';
  await page.waitForSelector(trigger+':enabled');
  if(!quiet)await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/ripple.webp')));
  assert(!await page.evaluate(()=>window.fightSheets['ripple.webp']));
  if(touch)await page.tap(trigger);else await page.keyboard.press('e');
  await page.waitForFunction(()=>document.getElementById('btn-knell').disabled);
  if(!quiet){
    await page.waitForFunction(()=>window.fightSheets.tongue && window.fightSheets['idle-open'] && window.fightSheets['ripple.webp']);
    assert(!await page.evaluate(()=>window.fightSheets.witness));
  }
  else {
    await page.waitForTimeout(480);
    assert(!await page.evaluate(()=>window.fightSheets['idle-open'] || window.fightSheets['ripple.webp']));
  }
  const saves=await page.evaluate(()=>['road','nave','impact'].map(k=>localStorage.getItem('grimpack-'+k+'-v1-vigil')));
  assert.deepEqual(saves.slice(0,2),['road','gallery']);assert(JSON.parse(saves[2]));
  assert.deepEqual(failures,[]);
  console.log(name,touch?'touch':'keyboard',quiet?'reduced':'live strike','isolated save passed');
  await page.close();
}
async function handoffs(){
  const page=await player(false,true);
  await page.addInitScript(()=>{
    window.shown=[];
    for(const key of ['road','nave','impact'])for(const mode of ['vigil','torment'])
      localStorage.setItem('grimpack-'+key+'-v1-'+mode,'untouched');
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(this.canvas.id==='game' && img?.dataset?.volume)
        window.shown.push([img.dataset.volume,+img.dataset.open,+img.dataset.yaw]);
      return draw.call(this,img,...args);
    };
    const text=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(label,...args){
      if(String(label).toLowerCase().includes('counter'))window.counter=true;
      return text.call(this,label,...args);
    };
  });
  for(const id of ['knell','grasp','vesper','fall','original']){
    const original=id==='original',scene=original?'knell':id;
    await page.goto(review.href+'#'+scene);
    if(original)await page.tap('#current');
    await page.tap('.try');
    await page.waitForSelector('#app[data-practice="play"] #echo-ready:visible',{timeout:25000});
    assert.equal(await page.locator('#echo-ready').textContent(),'Take control');
    assert.equal(new URL(page.url()).searchParams.get('impact'),original?'0':'1');
    if (id==='vesper')await page.tap('#echo-ready');
    else if (id==='grasp')await page.tap('#touch-dash');
    else await page.tap('#touch-knell');
    await page.waitForSelector('#echo-ready',{state:'hidden'});
    if(id==='grasp') await page.waitForFunction(()=>window.counter && window.shown.some(([v,k])=>v==='hand'&&k>.45));
    else if(original){
      await page.waitForTimeout(380);
      assert.equal(await page.evaluate(()=>window.shown.length),0);
    }else{
      await page.waitForFunction(id=>window.shown.some(([v,k])=>
        id==='knell'?(v==='idle'||v==='walk')&&k>.11&&k<=.24:id==='vesper'?v==='vesper'&&k>.85:v==='fall8'),id);
    }
    assert(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^grimpack-(road|nave|impact)-v1-/.test(k))
      .every(k=>localStorage.getItem(k)==='untouched')));
    await page.keyboard.press('p');
    await page.locator('#end-practice').click();
    await page.waitForURL('**/fights.html*#'+scene);
    assert.equal(await page.locator(original?'#current':'#proposed').getAttribute('aria-pressed'),'true');
    console.log(name,id,'live handoff and return passed');
  }
  assert.deepEqual(failures,[]);
  await page.close();
}
try{
  await checkCompare();await battle(false);await battle(true);await battle(false,true);await handoffs();
} finally {await browser.close();server?.close()}
