// A frozen camera over genuine game runs. Render both versions at the same
// legal tick, with no event effects, camera shake, cue history or motion.
// Also record the unmodified game's resting portraits for the cast sheet.
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {chromium} from 'playwright';
import {preview} from './serve.mjs';
import {record} from './duels.mjs';
import {order} from './casting.mjs';
const root=fileURLToPath(new URL('../..',import.meta.url));
const out=resolve(root,'assets/ashglass/fights');
mkdirSync(out,{recursive:true});
const source=readFileSync(resolve(root,'index.html'),'utf8').split('<script defer src="road/sketches.js')[0];
const harness=source.slice(0,source.indexOf('<link rel="stylesheet"'))+
  '<link rel="stylesheet" href="style.css">'+source.slice(source.indexOf('<script defer'))+
  '</head><body><canvas width="960" height="640" style="display:block;width:1200px;height:800px"></canvas></body></html>';
const server=preview(root).listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({args:['--disable-gpu','--disable-dev-shm-usage']});
const drawings=['hero',...order.slice(0,7),'vesper','bell',...order.slice(7,15),'rubble'];
const failure=[];
const still=async(key,url,inputs)=>{
  const page=await browser.newPage({viewport:{width:1220,height:820}});
  page.on('pageerror',e=>failure.push(e.message));
  page.on('response',r=>{if(r.status()>=400)failure.push(r.status()+' '+new URL(r.url()).pathname)});
  await page.route(base+'/compare-frame**',r=>r.fulfill({contentType:'text/html',body:harness}));
  await page.goto(base+'/compare-frame'+url);
  await page.evaluate(async({inputs,drawings})=>{
    const settings={muted:true,reduced:true,subdued:false};
    const cv=document.querySelector('canvas');
    const missing=[], requested=[];
    const NativeImage=Image;
    window.Image=new Proxy(NativeImage,{construct(target,args){
      const item=new NativeImage(...args);
      requested.push(item);
      return item;
    }});
    let portraits;
    const crossing=window.GrimCrossing;
    window.GrimCrossing=(ctx,settings,art)=>{
      portraits=art.IMG;
      return crossing(ctx,settings,art);
    };
    const arena=GrimArena(cv,settings,e=>missing.push(e.target.src));
    arena.reset();arena.prepare();
    const games=inputs.map(({checkpoint,moves})=>{
      const game=GrimEngine.create({checkpoint});
      if(!game.begin())throw Error('Missing wave');
      for(const input of moves)game.step(input);
      if(game.phase!=='wave'||game.tick!==moves.length)throw Error('Bad game tick');
      arena.scenery.prepare(game.road.current,'high');
      return game;
    });
    await arena.studyReady;
    // A quiet HTTP connection can precede the onload handler that starts
    // the second batch. Follow that batch through actual image decode.
    for(let i=0;i<5;i++){
      const pending=requested.filter(img=>img.src);
      await Promise.all(pending.map(img=>img.decode()));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      if(pending.length===requested.length && portraits.brazier.width && portraits.abbot.width)break;
    }
    if(!portraits.brazier.width||!portraits.abbot.width)throw Error('Incomplete cast');
    window.Image=NativeImage;
    await Promise.all(['Cinzel','Source','CinzelDecorative'].map(f=>document.fonts.load('700 24px '+f)));
    const drawn=new Set(), trim=new WeakSet(), draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(img?.src?.includes('/assets/ashglass/'))drawn.add(img.src.split('/').pop());
      // The first map cuts the wall and gate from the company sheet once.
      // Later maps must draw that cached strip, or the sheet itself.
      if(img?.src?.endsWith('/assets/ashglass/company.webp'))trim.add(this.canvas);
      if(trim.has(img))drawn.add('company.webp');
      if(this.canvas===cv && img?.dataset?.volume)drawn.add('live:'+img.dataset.volume);
      return draw.call(this,img,...args);
    };
    window.canvasProof=index=>{
      if(missing.length)throw Error('Missing artwork '+missing.join());
      if(index===-1){
        const strip=document.createElement('canvas');
        strip.width=192*5;strip.height=192*4;
        const g=strip.getContext('2d');
        g.imageSmoothingQuality='high';
        drawings.forEach((id,i)=>{
          const frame=portraits[id];
          if(!frame?.width)throw Error('Missing original '+id);
          g.drawImage(frame,(i%5)*192,Math.floor(i/5)*192,192,192);
        });
        return {png:strip.toDataURL().split(',')[1]};
      }
      const s=games[index];
      Math.random=GRIM.rng(s.tick);
      drawn.clear();
      arena.render(s,{mouse:{inside:false},scout:true,fps:60,overview:true});
      const {tick,kills,player,enemies,ebolts,map,towers,hands}=s;
      return {png:cv.toDataURL().split(',')[1],sheets:[...drawn],state:{
        tick,kills,region:map.site.region,player:[player.x,player.y,player.hp],
        horde:enemies.map(e=>[e.type,e.x,e.y,e.hp]),shots:ebolts.map(e=>[e.kind,e.x,e.y]),
        works:towers.map(e=>[e.type,e.x,e.y]),hands:hands.map(h=>[h.x,h.y,h.width,h.length,h.dx,h.dy,h.tick])}};
    };
  },{inputs,drawings});
  await page.waitForLoadState('networkidle');
  const trace=[];
  if(key==='original'){
    const {png}=await page.evaluate(()=>window.canvasProof(-1));
    await sharp(Buffer.from(png,'base64')).webp({lossless:true,effort:6}).toFile(out+'/originals.webp');
  }else for(const [i,{id}] of inputs.entries()){
    const {png,state,sheets}=await page.evaluate(i=>window.canvasProof(i),i);
    if(key==='nave'){
      for(const file of ['company.webp','live:bell','pools.webp','choir-cuts.webp','live:husk'])
        assert(sheets.includes(file),id+' '+file);
      assert(!sheets.includes('vigil.webp') && ['live:walk','live:idle'].some(k=>sheets.includes(k)),id+' live player');
      if(id==='wood')assert(sheets.includes('grasp.webp'));
    }else {
      if(id==='gate')assert(sheets.includes('transept.webp'),'Missing Cinder Gate');
      assert(!['company.webp','grasp.webp','pools.webp','choir-cuts.webp'].some(f=>sheets.includes(f)));
    }
    for(const file of ['ripple.webp','pressure.webp'])assert(!sheets.includes(file),'Unexpected strike effect');
    trace.push(state);
    console.log(key,id,state.region,state.tick,state.horde.length,'actors',state.hands.length,'hands');
    await sharp(Buffer.from(png,'base64')).webp({quality:96,effort:5}).toFile(out+'/'+id+'-'+key+'.webp');
  }
  await page.close();
  return trace;
};
try{
  await still('original','',[]);
  const shots=[['gate','vigil',1,398],['wood','vigil',3,330],['belfry','torment',10,2286]].map(([id,mode,night,tick])=>{
    const {checkpoint,moves}=record(mode,night);
    return {id,checkpoint,moves:moves.slice(0,tick)};
  });
  const a=await still('earlier','?art=ashglass&impact=0',shots);
  const b=await still('nave','?art=ashglass&impact=1',shots);
  assert.deepEqual(a,b,'Gameplay changed in the stills');
  assert.deepEqual(failure,[]);
  console.log('All three encounters matched. Effects are disabled.');
}finally{await browser.close();server.close()}
