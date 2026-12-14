// A legal Bell Road opening, including the pack, placement and rescue.
// Capture the live page and soundtrack on one clock, at one picture per
// two game ticks. Nothing is cropped or added to the recording.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {offlineClock} from '../record-trailer.js';
import {preview} from './serve.mjs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const root=resolve('runs/ashglass/road-film');
const target=resolve('assets/ashglass/fights/turn');
const proof=process.argv.includes('--proof');
const rate=48000,seconds=20,count=60*seconds;
const shots=[0,40,102,152,216,246,286,348,386,426,454,484,510,544,576,622,788,882,918,928,994,1040,1050,1076,1106,1154,1190];
mkdirSync(root,{recursive:true});
if(!process.argv.includes('--encode')){
  const server=preview().listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/';
  const errors=[];
  const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const cdp=await page.context().newCDPSession(page);
    await page.addInitScript(offlineClock,{rate,seconds:seconds+1,fork:true});
    await page.addInitScript(()=>{
      let make;
      window.events=[];
      Object.defineProperty(window,'GrimArena',{get:()=>make,set:factory=>{
        make=(...args)=>{
          const arena=factory(...args),paint=arena.render,notify=arena.event;
          if(args[0].id==='game'){
            window.ready=arena.studyReady;
            arena.render=(s,...rest)=>{window.run=s;return paint(s,...rest)};
            arena.event=(type,d,...rest)=>{
              if(type==='cue'&&['sever','counter','knell','answer','tower','saved','hurt'].includes(d.name))
                window.events.push({frame:window.at,tick:d.tick,name:d.name,x:d.x,y:d.y});
              return notify(type,d,...rest);
            };
          }
          return arena;
        };
      }});
    });
    await page.goto(base+'?mode=vigil&seed=255',{waitUntil:'networkidle'});
    await page.waitForSelector('canvas.nave-portrait');
    await page.waitForFunction(()=>window.gameFrame&&window.ready);
    await page.evaluate(async()=>{
      const {ctx,draw,decoded}=offline;
      await Promise.all([window.ready,document.fonts.ready,...decoded]);
      const board=document.getElementById('game');
      const press=selector=>{
        const el=document.querySelector(selector);
        if(!el||!el.getClientRects().length||el.disabled)throw Error('No '+selector+' at frame '+window.at);
        el.click();
      };
      const cursor=(x,y,place=false)=>{
        const b=board.getBoundingClientRect();
        const opts={clientX:b.x+b.width*x/960,clientY:b.y+b.height*y/640,pointerType:'mouse',bubbles:true};
        board.dispatchEvent(new PointerEvent('pointermove',opts));
        if(place)board.dispatchEvent(new MouseEvent('click',opts));
      };
      const start=performance.now()+24;
      let tick=0;
      window.at=0;
      draw(start);
      const head=ctx.suspend(1/60),full=ctx.startRendering();
      await head;
      const keys=[[80,112,'d'],[137,170,'a'],[219,252,'w'],[322,342,'s'],[330,331,' '],
        [357,397,'w'],[381,432,'a'],[440,441,'e']];
      window.advance=async n=>{
        while(tick<n){
          const i=window.at=++tick;
          Math.random=GRIM.rng(i+2093);
          if(i===58){
            press('#btn-start');
            const end=Date.now()+12000;
            while(decoded.length<3&&Date.now()<end)await new Promise(done=>offline.rawSet(done,25));
            if(decoded.length<3)throw Error('Missing game audio');
            await Promise.all(decoded);
          }
          if(i===166)press('#road-travel');
          if(i===249)press('#pack-closed');
          if(i===403)press('#pack-ask');
          if(i===448)press('.gcard.favored');
          if(i>=477&&i<=531){
            const f=Math.min(1,(i-477)/42);
            cursor(480-220*f,355+25*f,i===531);
          }
          if(i===590){
            const tower=run.towers[0];
            if(tower?.type!=='pyre'||tower.x!==260||tower.y!==380)throw Error('Wrong post '+tower?.x+' / '+tower?.y);
            press('#btn-begin');
          }
          if(i>590){
            const t=run.tick+1;
            for(const [a,b,key] of keys)if(t===a||t===b)
              board.dispatchEvent(new KeyboardEvent(t===a?'keydown':'keyup',{key,bubbles:true,cancelable:true}));
            if(t===434)window.holdAim=true;
            if(t===529)window.holdAim=false;
          }
          draw(start+tick*1000/60+.002);
          if(i>600&&(run.phase!=='wave'||run.tick<i-593||run.tick>i-590))throw Error('Clock slipped at '+i+' / '+run.tick);
          const next=ctx.suspend((tick+1)/60);
          await ctx.resume();await next;
        }
        return [window.holdAim,window.run?.tick];
      };
      window.finish=async count=>{
        await ctx.resume();
        const sound=await full,pcm=new Float32Array(count*800*2);
        for(let ch=0;ch<2;ch++){
          const mono=sound.getChannelData(ch);
          for(let i=0;i<count*800;i++)pcm[i*2+ch]=mono[i];
        }
        const data=new Uint8Array(pcm.buffer);
        let bytes='';
        for(let i=0;i<data.length;i+=24576)bytes+=btoa(String.fromCharCode(...data.subarray(i,i+24576)));
        return {bytes,events,fires:run.lights.filter(Boolean).length,hp:run.player.hp};
      };
    });
    let pressed=false;
    for(let i=0;i<count;i+=2){
      const sample=!proof||shots.includes(i);
      if(!sample&&(i<1018||i>1128))continue;
      const [hold]=await page.evaluate(n=>window.advance(n),i);
      if(hold&&!pressed){
        const rect=await page.locator('#game').boundingBox();
        await page.mouse.move(rect.x+100/960*rect.width,rect.y+455/640*rect.height);
        await page.mouse.down();pressed=true;
      }else if(pressed&&!hold){
        await page.mouse.up();pressed=false;
      }
      if(!sample)continue;
      const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:97,fromSurface:true});
      writeFileSync(resolve(root,(i/2)+'.jpg'),Buffer.from(data,'base64'));
      if(i%240===0||proof)console.log('Campaign',i);
    }
    await page.evaluate(n=>window.advance(n),count);
    const {bytes,events,hp,fires}=await page.evaluate(n=>window.finish(n),count);
    writeFileSync(resolve(root,'events.json'),JSON.stringify(events));
    console.log(events.map(e=>e.name+'@'+e.tick+' ('+e.frame+')').join(' '));
    assert.deepEqual(errors,[]);
    assert.equal(fires,4);assert.equal(hp,100);
    for(const [key,tick] of [['counter',330],['sever',330],['knell',440],['answer',450],['answer',480],['answer',510],['saved',510]])
      assert(events.some(c=>c.name===key&&c.tick===tick&&c.frame===tick+592),'Missing '+key+' at '+tick);
    writeFileSync(resolve(root,'sound.f32'),Buffer.from(bytes,'base64'));
  }finally{await browser.close();server.close()}
}
if(!proof){
  await sharp(resolve(root,'459.jpg')).webp({quality:92}).toFile(target+'.webp');
  const args=['-y','-loglevel','error','-framerate','30','-i',root+'/%d.jpg','-f','f32le','-ar',String(rate),
    '-ac','2','-i',root+'/sound.f32','-t',String(seconds),'-af','afade=out:d=0.36:st=19.64',
    '-threads','5','-g','30','-pix_fmt','yuv420p'];
  execFileSync('ffmpeg',[...args,'-c:v','libx264','-crf','19','-preset','medium','-movflags','+faststart',
    '-c:a','aac','-b:a','160k',target+'.mp4']);
  execFileSync('ffmpeg',[...args,'-vf','scale=1152:720:flags=lanczos','-c:v','libvpx-vp9','-row-mt','1','-speed','4',
    '-crf','28','-b:v','0','-c:a','libopus','-b:a','128k',target+'.webm']);
}
