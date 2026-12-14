// Render the old and proposed mix from the same ticks. Run with Node 22+,
// Chromium from Playwright and FFmpeg. Pass --proof to export stills only.
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {preview} from './serve.mjs';
import {offlineClock} from '../record-trailer.js';
import {studies,record} from './duels.mjs';

const root=fileURLToPath(new URL('../..',import.meta.url));
const rate=48000, fps=60;
const proof=process.argv.includes('--proof');
const side=process.argv.find(a=>['current','proposed'].includes(a));
const choice=studies.filter(s=>process.argv.includes(s.id));
const files=resolve(root,'runs/ashglass/fights');
const output=resolve(root,'assets/ashglass/fights');
const sources=readFileSync(resolve(root,'index.html'),'utf8').split('<script defer src="road/sketches.js')[0];
assert(sources.includes('src="arena.js'));
const harness=sources.slice(0,sources.indexOf('<link rel="stylesheet"'))+
  '<link rel="stylesheet" href="style.css">'+sources.slice(sources.indexOf('<script defer'))+
  '</head><body><canvas width="960" height="640" style="display:block;width:1200px;height:800px"></canvas></body></html>';
const server=preview(root).listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({args:['--disable-gpu','--disable-dev-shm-usage']});
const records=new Map();
try{
  for (const study of choice.length?choice:studies) {
    const {id,difficulty,night,first,length,marks}=study;
    const tag=difficulty+night;
    if(!records.has(tag))records.set(tag,record(difficulty,night));
    const {checkpoint,moves,beats}=records.get(tag);
    for(const [name,tick] of marks)assert(beats.some(d=>d.tick===tick&&d.name===name),'Changed cue '+name);
    const last=first+length-1;
    assert(last<=moves.length);
    for(const version of side?[side]:['current','proposed']){
      const key=id+'-'+version, dest=resolve(files,key);
      if(process.argv.includes('--encode')) {
        encode(key,dest,first,length);
        continue;
      }
      console.log('Rendering',key);
      mkdirSync(dest,{recursive:true});
      const page=await browser.newPage({viewport:{width:1220,height:820}});
      page.on('pageerror',e=>console.error(e.message));
      page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())});
      await page.addInitScript(offlineClock,{rate,seconds:(length+99)/fps});
      await page.route(base+'/capture**',r=>r.fulfill({contentType:'text/html',body:harness}));
      await page.goto(base+'/capture?art=ashglass'+(version==='proposed'?'&impact=1':'&impact=0'));
      await page.evaluate(async({checkpoint,moves,first,version})=>{
        const {rawSet,decoded,ctx}=window.offline;
        const pause=ms=>new Promise(r=>rawSet(r,ms));
        Math.random=GRIM.rng(1173);
        const cv=document.querySelector('canvas');
        const missing=[];
        const settings={muted:false,reduced:false,subdued:false,music:.52,effects:.64};
        const audio=GrimAudio(settings,{ashglass:true,impact:version==='proposed',deferSamples:true});
        const arena=GrimArena(cv,settings,e=>missing.push(e.target.src));
        const ui={mouse:{inside:false},fps:60,scout:true,overview:true};
        const lead=first-90, seen=[], log=[];
        let live=false;
        const game=GrimEngine.create({checkpoint,emit(type,d){
          if(!live)return;
          if(type==='cue'){
            audio.cue(d);
            if(['knell','answer','counter','sever','reach','volley','inhale'].includes(d.name)||d.name==='kill'&&d.boss)
              seen.push([d.name,d.tick,Math.round(d.x),Math.round(d.y)]);
          }
          arena.event(type,d,game);
        }});
        audio.open();audio.preload();
        arena.reset(); arena.prepare(); arena.scenery.prepare(game.road.current,'high');
        await Promise.all(['Cinzel','Source','CinzelDecorative'].map(f=>document.fonts.load('700 24px '+f)));
        const start=performance.now();
        while(decoded.length<3&&performance.now()-start<20000)await pause(25);
        if(decoded.length!==3)throw Error('Missing sound bank or toll '+decoded.length);
        await Promise.all(decoded);
        await arena.studyReady;
        if(!game.begin())throw Error('Unplayable checkpoint');
        while(game.tick<lead)game.step(moves[game.tick]);
        live=true;
        window.beginFilm=async()=>{
          if(missing.length)throw Error('Missing art '+missing.join());
          audio.sync(game,false);
          const head=ctx.suspend(1/60);
          const render=ctx.startRendering();
          await head;
          window.paintTo=async(goal,jpeg)=>{
            while(game.tick<goal) {
              if(game.phase!=='wave')throw Error('Crossed dawn');
              // Isolate incidental variation in a frame from every later frame.
              Math.random=GRIM.rng(9301+game.tick);
              // Match the live RAF order. The first picture of a new effect
              // has age zero. The next tick begins its recoil.
              arena.tick(1/60);
              game.step(moves[game.tick]);
              audio.tick(game,0);
              Math.random=GRIM.rng(549+game.tick);
              arena.render(game,ui);
              const next=ctx.suspend((game.tick-lead+1)/60);
              await ctx.resume();
              await next;
            }
            if(game.tick!==goal)throw Error('Lost a frame');
            log.push([game.tick,game.player.x,game.player.y,game.player.hp,game.kills,game.ebolts.length,game.enemies.length]);
            return cv.toDataURL(jpeg?'image/jpeg':'image/png',.97).split(',')[1];
          };
          window.finishFilm=async(length)=>{
            await ctx.resume();
            const full=await render, n=length*800, pcm=new Float32Array(n*2);
            for(let i=0;i<2;i++) {
              const channel=full.getChannelData(i);
              for(let j=0;j<n;j++)pcm[j*2+i]=channel[j+90*800];
            }
            const data=new Uint8Array(pcm.buffer);
            let bytes='';
            for(let i=0;i<data.length;i+=24576)bytes+=btoa(String.fromCharCode(...data.subarray(i,i+24576)));
            return {log,seen,bytes,width:cv.width,height:cv.height};
          };
        };
      },{checkpoint,moves:moves.slice(0,last),first,version});
      await page.waitForLoadState('networkidle');
      await page.evaluate(()=>window.beginFilm());
      const points={
        knell:[371,398,402,405,409,414,420,424,440,454,481,487,507,535],
        grasp:[279,313,331,336,337,341,346,354,364,390],
        vesper:[2234,2288,2302,2324,2332,2339,2340,2345,2353,2365,2376],
        fall:[2387,2393,2410,2436,2441,2453,2463,2480,2492,2510,2538]
      }[id];
      const selected=proof?points.filter(t=>t>=first&&t<=last):Array.from({length},(_,i)=>first+i);
      for(const t of selected){
        const img=await page.evaluate(([t,proof])=>window.paintTo(t,proof),[t,proof]);
        writeFileSync(resolve(dest,t+(proof?'.jpg':'.png')),Buffer.from(img,'base64'));
      }
      const {bytes,seen,log,width,height}=await page.evaluate(n=>window.finishFilm(n),length);
      await page.close();
      console.log(key,width,height,seen.filter(([,tick])=>tick>=first).map(([n,t])=>n+t).join(' '));
      for(const [name,tick] of marks)assert(seen.some(e=>e[0]===name&&e[1]===tick),'Browser changed '+name);
      const report=JSON.stringify({seen,log});
      if(version==='proposed'&&!side)assert(report===readFileSync(resolve(files,id+'-current/'+(proof?'proof.json':'trace.json')),'utf8'),'A/B simulation diverged');
      writeFileSync(resolve(dest,proof?'proof.json':'trace.json'),report);
      if(proof)continue;
      writeFileSync(resolve(dest,'audio.f32'),Buffer.from(bytes,'base64'));
      encode(key,dest,first,length);
    }
  }
}finally{await browser.close();server.close()}

function encode(key,dest,first,length) {
  mkdirSync(output,{recursive:true});
  const input=['-loglevel','error','-y','-framerate',String(fps),'-start_number',String(first),
    '-i',dest+'/%d.png','-f','f32le','-ar',String(rate),'-ac','2','-i',dest+'/audio.f32',
    '-t',String(length/fps),'-af','afade=in:d=0.04,afade=out:d=0.14:st='+(length/fps-.14),
    '-pix_fmt','yuv420p','-threads','6','-g','30'];
  execFileSync('ffmpeg',[...input,'-c:v','libx264','-preset','medium','-crf','20','-movflags','+faststart',
    '-c:a','aac','-b:a','160k',output+'/'+key+'.mp4']);
  execFileSync('ffmpeg',[...input,'-vf','scale=960:640:flags=lanczos','-c:v','libvpx-vp9','-row-mt','1','-speed','4','-b:v','0','-crf','31',
    '-c:a','libopus','-b:a','128k',output+'/'+key+'.webm']);
}
