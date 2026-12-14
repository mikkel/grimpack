// Start at the real front door. Check the images the player actually
// receives, with no gallery flags, synthetic encounter or modified save.
import {chromium,firefox,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {preview} from './serve.mjs';

const name=process.env.BROWSER||'chromium';
const server=process.env.ART_URL?null:preview().listen(0,'127.0.0.1');
if(server)await once(server,'listening');
const base=process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/';
const browser=await ({chromium,firefox,webkit})[name].launch();
const slot='grimpack-road-v1-vigil';
const errors=[];
async function open(touch=false){
  const p=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1360,height:900},
    hasTouch:touch,reducedMotion:'no-preference'});
  p.setDefaultTimeout(25000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
    window.views=[];window.cues=[];window.drawn=new Set();window.releases=[];
    let make;
    Object.defineProperty(window,'GrimArena',{get:()=>make,set:factory=>{
      make=(...args)=>{
        const arena=factory(...args),draw=arena.render,event=arena.event;
        if(args[0].id==='game'){
          arena.render=(s,...rest)=>{window.state=s;return draw(s,...rest)};
          arena.event=(type,d,...rest)=>{
            if(type==='cue')cues.push({name:d.name,tick:d.tick,x:d.x,y:d.y,empty:d.empty});
            return event(type,d,...rest);
          };
        }
        return arena;
      };
    }});
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      const data=img?.dataset;
      if(this.canvas.id==='battle'&&data?.volume)drawn.add(data.volume);
      if(this.canvas.id==='game'&&data?.volume){
        drawn.add(data.volume);
        if(args[6]===args[7] && ['walk','idle'].includes(data.volume) && state.phase==='wave'){
          const m=this.getTransform(),d=this.canvas.width/960;
          const tip=data.tip?.split(',').map((v,j)=>(j?m.f:m.e)/d+v*args[6]*1.30/192);
          views.push({tick:state.tick,step:data.volume,cut:+data.cuts,angle:+data.yaw,k:+data.open,
            bow:data.equipment,draw:+data.draw,aim:+data.aim,fired:state.player.fireAngle,tip,
            age:state.tick-state.player.firedAt,
            echoes:+data.echoes,left:state.knell.left,z:m.a/d,x:m.e/d,y:m.f/d,
            px:state.player.x,py:state.player.y});
        }
      }
      // The tip and the bolt are projected by independent draw calls.
      // Compare their actual canvas positions, including the phone scale.
      if(this.canvas.id==='game'&&img.width===152&&args.length===4&&args[0]===-50){
        const v=views.at(-1);
        if(v?.tip&&v.tick===state.tick&&v.age>=0&&v.age<6){
          const m=this.getTransform(),d=this.canvas.width/960;
          releases.push({age:v.age,tick:v.tick,gap:Math.hypot(m.e/d-v.tip[0],m.f/d-v.tip[1])});
        }
      }
      return draw.call(this,img,...args);
    };
  });
  return p;
}
async function title(p,path){
  await p.goto(base+path,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('body.nave #title-screen:not([inert]) #btn-start');
  assert.equal(await p.locator('#btn-ashglass,#the-turn,#turn-ring,#btn-layers,#layer-lens').count(),0);
  assert(await p.locator('#app').isHidden());
}
async function entrances(){
  const p=await open(true);
  for(const path of ['','play/','play','?art=ashglass&night=1&turn=1']){
    await title(p,path);
    assert.equal(await p.evaluate(()=>views.length),0);
    assert(await p.evaluate(()=>!Object.keys(localStorage).some(k=>/^grimpack-(nave|impact|road)-v1-/.test(k))));
  }
  for(const [width,height] of [[320,568],[390,844],[480,320],[844,390],[1024,768],[1366,768]]){
    await p.setViewportSize({width,height});
    const ok=await p.evaluate(async()=>{
      await document.fonts.ready;
      const controls=[...document.querySelectorAll('.corner-controls a,.corner-controls button,#btn-start,.mode')]
        .map(b=>b.getBoundingClientRect()).filter(r=>r.width);
      return controls.every((a,i)=>a.left>=-1&&a.right<=innerWidth+1&&controls.every((b,j)=>
        i===j||a.right<=b.left+.1||b.right<=a.left+.1||a.bottom<=b.top+.1||b.bottom<=a.top+.1));
    });
    assert(ok,'Overlapping menu controls at '+width+'x'+height);
  }
  await title(p,'?mode=torment');
  assert.equal(await p.locator('#diff-torment').getAttribute('aria-pressed'),'true');
  await p.tap('#btn-guide');
  const guide=await p.locator('#menu-content').textContent();
  assert.match(guide,/gold sight marks the next target/);
  assert.match(guide,/seam on the armor goes dark/);
  await p.tap('#resume');
  assert.equal((await p.locator('#btn-hunt').innerText()).trim().toLowerCase(),'spectate');
  await p.tap('#btn-hunt');
  await p.waitForSelector('body.ashglass #battle[data-layers="live"]');
  await p.waitForFunction(()=>drawn.has('walk')||drawn.has('idle'));
  await p.goto(base+'?art=classic');
  assert.equal(await p.locator('body.nave').count(),0);
  await p.tap('#btn-guide');
  assert.doesNotMatch(await p.locator('#menu-content').textContent(),/gold sight|seam on the armor/);
  await p.close();
  console.log(name,'regular title, six layouts, old links, live 3D spectator and Classic passed');
}

async function campaign(touch){
  const p=await open(touch);
  const press=selector=>touch?p.tap(selector):p.click(selector);
  // Compare the torso on the static cover with the first paint of the
  // moving knight, before pointer movement or breathing changes the pose.
  await p.addInitScript(()=>{
    const observer=new MutationObserver(()=>{
      const live=document.querySelector('canvas.nave-portrait');
      if(!live)return;
      observer.disconnect();
      const c=document.createElement('canvas');
      c.width=150;c.height=140;
      const brush=c.getContext('2d',{willReadFrequently:true});
      const sample=image=>{
        brush.drawImage(image,350,270,500,460,0,0,c.width,c.height);
        return brush.getImageData(0,0,c.width,c.height).data;
      };
      const a=sample(document.querySelector('img.title-art')),b=sample(live);
      window.entranceError=a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
    });
    observer.observe(document,{subtree:true,childList:true});
  });
  await title(p,'?mode=vigil&seed=255');
  await p.waitForSelector('canvas.nave-portrait');
  const error=await p.evaluate(()=>window.entranceError);
  assert(error<6,'Static and live crossbow poses differ by '+error);
  await p.evaluate(()=>{
    for(const key of ['nave','impact'])localStorage.setItem('grimpack-'+key+'-v1-vigil','old preview');
  });
  await press('#btn-start');
  await p.waitForSelector('#pilgrimage[open] .pilgrim[data-cast] canvas');
  await press('#road-travel');
  await press('#pack-closed');
  await p.waitForSelector('.gcard:enabled');
  await press('#pack-ask');
  await press('.gcard.favored');
  await press('#find-post');
  await press('#field-choices button:nth-child(2)');
  await press('#post-use');
  await p.waitForSelector('#game[data-layers=live]');
  await p.waitForFunction(()=>state.phase==='build'&&state.towers.length===1);
  await press('#btn-begin');
  await p.waitForSelector('#app[data-phase="wave"]:not([data-practice])');
  await p.waitForFunction(()=>views.some(v=>v.cut===240)&&state.tick>95);
  assert(await p.evaluate(()=>views.every(v=>v.k===0)&&state.map.fires.length===4),'Unbidden split');
  assert.equal(await p.locator('#btn-layers,#the-turn').count(),0);
  if(!touch){
    const rect=await p.locator('#game').boundingBox();
    await p.mouse.move(rect.x+.77*rect.width,rect.y+.53*rect.height);
    await p.mouse.down();
    await p.waitForFunction(()=>state.aim&&Math.abs(state.aim.x-.77*960)<4);
  }
  if(touch)await press('#touch-knell:enabled');else await p.keyboard.press('e');
  await p.waitForFunction(()=>cues.some(c=>c.name==='knell'));
  await p.waitForFunction(()=>cues.filter(c=>c.name==='answer').length===3&&views.at(-1).k===0);
  if(!touch)await p.mouse.up();
  const {frames,events,cast}=await p.evaluate(()=>({frames:views,events:cues,cast:Array.from(drawn)}));
  assert(frames.every(v=>v.bow==='crossbow'&&v.tip?.every(Number.isFinite)),'Unarmed campaign pose');
  const shots=frames.filter(v=>v.age>=0&&v.age<6);
  assert(shots.length&&shots.every(v=>v.draw===1&&v.py-v.tip[1]>30&&
    Math.cos(v.aim-v.fired)>.999),'Missed the raised pose or the recorded bearing');
  const starts=await p.evaluate(()=>releases);
  assert(starts.some(v=>v.gap<.1+v.age*20),'No visible bolt emerged from the crossbow');
  const echoes=events.filter(c=>c.name==='answer');
  assert.equal(echoes[2].tick-echoes[0].tick,60);
  assert(!cast.includes('witness') && cast.includes('tongue'),'A bell should strike its victim');
  assert(frames.some(v=>v.k>.12)&&frames.every(v=>v.k<=.24));
  for(const n of [3,2,1,0])assert(frames.some(v=>v.left===n&&v.echoes===n),'Missing echo count '+n);
  const at=await p.evaluate(()=>state.player.x);
  if(touch){
    const pad=await p.locator('#stick').boundingBox();
    await p.mouse.move(pad.x+pad.width*.85,pad.y+pad.height*.5);await p.mouse.down();
  }else await p.keyboard.down('d');
  await p.waitForFunction(at=>state.player.x>at+38&&views.at(-1).step==='walk',at);
  if(touch)await p.mouse.up();else await p.keyboard.up('d');
  if(touch)await press('#touch-dash');else await p.keyboard.press('Space');
  await p.waitForFunction(()=>cues.some(c=>c.name==='dash'));
  await p.keyboard.press('l');
  await p.waitForFunction(()=>views.at(-1).tick>cues.find(c=>c.name==='dash').tick+12);
  assert(await p.evaluate(()=>views.every(v=>Math.abs(v.z-1)<.001&&Math.abs(v.px-v.x)<16)&&
    new Set(views.map(v=>Math.round(v.angle/10))).size>=6),'Framing changed, or heading failed to follow action');
  const save=await p.evaluate(key=>localStorage.getItem(key),slot);
  assert(JSON.parse(save));
  await title(p,'play/');
  await p.waitForSelector('#resume-road:visible');
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),slot),save);
  assert(await p.evaluate(()=>['nave','impact'].every(k=>localStorage.getItem('grimpack-'+k+'-v1-vigil')==='old preview')));
  await press('#resume-road');
  await p.waitForFunction(()=>window.state?.towers.length===1&&state.phase==='build'&&state.seed===255);
  await p.close();
  console.log(name,touch?'touch':'keyboard','title, map, draw, tower, full board, three answers, movement, dash and resume passed');
}
async function rescue(){
  const p=await open(true);
  await p.goto(base+'ashglass/turn.html?v=25.1.1');
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.04);
  const v=p.locator('video');
  const d=await v.evaluate(node=>{node.pause();return [node.duration,node.videoWidth/node.videoHeight]});
  assert(Math.abs(d[0]-20)<.04&&d[1]===1.6);
  await v.evaluate(node=>node.textTracks[0].mode='hidden');
  await p.waitForFunction(()=>document.querySelector('video').textTracks[0].cues?.length===8);
  for(const [n,detail] of [[426,'Pyre'],[928,'turquoise'],[1040,'gold sight'],[1106,'saves the fire']]){
    await p.tap('[data-frame="'+n+'"]');
    await p.waitForFunction(i=>{
      const film=document.querySelector('video');
      return film.paused&&!film.seeking&&film.readyState>=2&&Math.abs(film.currentTime-i/60)<.025;
    },n);
    assert((await p.locator('#action').textContent()).includes(detail));
  }
  for(const [width,height] of [[320,568],[390,844],[660,320],[960,600],[1440,900]]){
    await p.setViewportSize({width,height});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
      [...document.querySelectorAll('header a,.stops button')].every(el=>{
        const r=el.getBoundingClientRect();
        return r.left>=-1&&r.right<=innerWidth+1;
      })),width+' rescue layout');
  }
  await p.click('.try');
  await p.waitForSelector('#title-screen:not([inert]) #btn-start');
  await p.close();
  console.log(name,'full rescue recording, four stops and direct play link passed');
}
try{
  await entrances();
  await campaign(false);
  await campaign(true);
  await rescue();
  assert.deepEqual(errors,[]);
}finally{await browser.close();server?.close()}
