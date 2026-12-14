// One ordinary night, using the page, HUD, engine and soundtrack. The keys
// are the only inputs. The manual presentation clock keeps every 60 Hz tick.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {preview} from './serve.mjs';
import {offlineClock} from '../record-trailer.js';
import sharp from 'sharp';

const proof=process.argv.includes('--proof'),old=process.argv.includes('--previous');
const rate=48000,seconds=13,frames=60*seconds;
const dir=resolve('runs/ashglass/night',old?'previous':'live');
const target=resolve('assets/ashglass/fights');
const name=old?'night-before':'night';
if(process.argv.includes('--encode')){
  await encode();
  process.exit(0);
}
const server=process.env.ART_URL?null:preview().listen(0,'127.0.0.1');
if(server)await once(server,'listening');
const base=process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({args:['--disable-gpu','--disable-dev-shm-usage']});
const errors=[];
mkdirSync(dir,{recursive:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1080}});
  page.on('pageerror',err=>{console.error(err.message);errors.push(err.message)});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
  const cdp=await page.context().newCDPSession(page);
  await page.addInitScript(offlineClock,{rate,seconds:seconds+1});
  await page.addInitScript(()=>{
    let make;
    window.trace=[];window.cues=[];window.poses=[];window.releases={};
    Object.defineProperty(window,'GrimArena',{get(){return make},set(arena){
      make=(...args)=>{
        const obj=arena(...args),paint=obj.render,event=obj.event;
        obj.render=(s,...rest)=>{
          window.run=s;
          if(s.phase==='wave')trace[s.tick]=[s.tick,s.player.x,s.player.y,s.player.hp,s.kills,s.enemies.length,s.ebolts.length];
          return paint(s,...rest);
        };
        obj.event=(type,d,...rest)=>{
          if(type==='cue'&&['knell','answer','counter','sever','reach','dash','hurt'].includes(d.name))
            cues.push([d.name,d.tick,Math.round(d.x),Math.round(d.y)]);
          return event(type,d,...rest);
        };
        window.ready=obj.studyReady;
        return obj;
      };
    }});
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      const data=img?.dataset;
      if(this.canvas.id==='game'&&['walk','idle'].includes(data?.volume)&&args[7]===args[6]){
        const m=this.getTransform();
        poses[run.tick]=[data.volume,+data.pose,+data.yaw,+data.open,+data.cuts||120,
          m.a*960/this.canvas.width,m.e*960/this.canvas.width,m.f*960/this.canvas.width];
        if(data.tip&&run.tick===run.player.firedAt&&run.bolts.some(b=>b.type==='knight'&&b.age<.02)){
          const [tx,ty]=data.tip.split(',').map(Number),k=args[6]*1.3/192;
          const point=m.transformPoint({x:tx*k,y:ty*k});
          releases[run.tick]={x:point.x,y:point.y,gap:1e6,above:run.player.y-point.y*960/this.canvas.width,
            facing:Math.cos(+data.aim-run.player.fireAngle),draw:+data.draw};
        }
      }
      if(this.canvas.id==='game'&&img.width===152&&args.length===4&&args[0]===-50){
        const shot=releases[run.tick];
        if(shot){
          const m=this.getTransform();
          shot.gap=Math.min(shot.gap,Math.hypot(m.e-shot.x,m.f-shot.y));
        }
      }
      return draw.call(this,img,...args);
    };
  });
  await page.goto(base+'?art=ashglass&night=1',{waitUntil:'networkidle'});
  await page.waitForSelector('#app[data-phase="wave"]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>offline.decoded.length>=3 && window.gameFrame);
  await page.evaluate(async()=>{
    await Promise.all([window.ready,document.fonts.ready,...offline.decoded]);
    const {draw,ctx}=offline;
    const keys=[[267,294,'d'],[284,312,'s'],[326,348,'w'],[331,332,' '],[352,385,'a'],
      [400,401,'e'],[462,488,'s'],[505,546,'d'],[554,579,'w'],[622,657,'a'],[665,703,'d'],[690,691,' ']];
    const cv=document.getElementById('game');
    let tick=0;
    draw(1000);
    if(run.seed!==2||run.tick!==0)throw Error('Incorrect opening');
    const head=ctx.suspend(1/60),full=ctx.startRendering();
    await head;
    window.advance=async n=>{
      while(tick<n){
        tick++;
        Math.random=GRIM.rng(9013+tick);
        for(const [a,b,key] of keys) if(a===tick||b===tick)
          cv.dispatchEvent(new KeyboardEvent(a===tick?'keydown':'keyup',{key,bubbles:true,cancelable:true}));
        draw(1000+tick*1000/60+.002);
        if(run.tick!==tick||run.phase!=='wave')throw Error('Clock slipped at '+tick+' · '+run.tick+' '+run.phase);
        const end=ctx.suspend((tick+1)/60);
        await ctx.resume();await end;
      }
    };
    window.finish=async count=>{
      await ctx.resume();
      const sound=await full;
      const pcm=new Float32Array(count*800*2);
      for(let ch=0;ch<2;ch++){
        const mono=sound.getChannelData(ch);
        for(let i=0;i<count*800;i++)pcm[i*2+ch]=mono[i];
      }
      const data=new Uint8Array(pcm.buffer);
      let bytes='';
      for(let i=0;i<data.length;i+=24576)bytes+=btoa(String.fromCharCode(...data.subarray(i,i+24576)));
      return {bytes,poses,cues,trace,releases};
    };
  });
  const inspect=new Set([1,78,123,168,217,252,294,318,330,338,354,384,400,405,413,426,439,456,473,494,518,557,603,635,689,697,732,770]);
  for(let i=0;i<frames;i++){
    if(proof&&!inspect.has(i)&&i%30)continue;
    await page.evaluate(n=>window.advance(n),i);
    const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:97,fromSurface:true,captureBeyondViewport:false});
    writeFileSync(resolve(dir,i+'.jpg'),Buffer.from(data,'base64'));
    if(i%240===0)console.log(old?'previous':'live',i,frames);
  }
  await page.evaluate(n=>window.advance(n),frames);
  const {bytes,poses,cues,trace,releases}=await page.evaluate(n=>window.finish(n),frames);
  assert.deepEqual(errors,[]);
  if(!old){
    const shots=Object.values(releases);
    assert.equal(shots.length,28);
    for(const [tick,v] of Object.entries(releases)){
      assert(v.gap<.1&&v.above>30&&v.facing>.999&&v.draw===1,'Misaligned bolt at tick '+tick);
    }
    console.log(shots.length,'releases. Largest gap in canvas pixels',Math.max(...shots.map(v=>v.gap)));
  }
  for(const [event,tick] of [['sever',331],['knell',400],['answer',420],['answer',450],['answer',480],['sever',690]])
    assert(cues.some(c=>c[0]===event&&c[1]===tick),'Missing cue '+event+' at '+tick);
  assert.equal(trace.length,frames+1);
  assert(poses.filter(Boolean).length>=frames);
  const report=JSON.stringify({cues,trace});
  const compare=resolve(dir,'../previous/simulation.json');
  if(!old&&existsSync(compare))assert(report===readFileSync(compare,'utf8'),'Campaign changed during comparison');
  writeFileSync(resolve(dir,'simulation.json'),report);
  writeFileSync(resolve(dir,'poses.json'),JSON.stringify(poses));
  writeFileSync(resolve(dir,'sound.f32'),Buffer.from(bytes,'base64'));
  console.log('Two cuts, three answers and',trace.length,'campaign states recorded');
}finally{await browser.close();server?.close()}
if(!proof)await encode();
async function encode(){
  mkdirSync(target,{recursive:true});
  const path=resolve(target,name);
  await sharp(resolve(dir,'50.jpg')).webp({quality:89}).toFile(path+'.webp');
  const source=['-y','-loglevel','error','-framerate','60','-i',dir+'/%d.jpg',
    '-f','f32le','-ar',String(rate),'-ac','2','-i',dir+'/sound.f32','-t',String(seconds),
    '-af','afade=in:d=0.04,afade=out:d=0.17:st='+(seconds-.17),'-pix_fmt','yuv420p',
    '-threads','5','-g','30'];
  execFileSync('ffmpeg',[...source,'-c:v','libx264','-preset','medium','-crf','20','-movflags','+faststart',
    '-c:a','aac','-b:a','160k',path+'.mp4']);
  execFileSync('ffmpeg',[...source,'-vf','scale=1152:864:flags=lanczos','-c:v','libvpx-vp9','-row-mt','1','-speed','4',
    '-crf','28','-b:v','0','-c:a','libopus','-b:a','128k',path+'.webm']);
  console.log('Encoded',name,seconds,'seconds at 60 Hz');
}
