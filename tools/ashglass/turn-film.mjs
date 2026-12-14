// Match the previous close camera and the moving armor in two builds.
// BEFORE_URL and ART_URL point to the two Grimpack preview servers.
// No save data is read. Only the two game canvases feed the comparison.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {offlineClock} from '../record-trailer.js';
import assert from 'node:assert/strict';

const root=resolve('runs/ashglass/turn');
const target=resolve('assets/ashglass/fights/turn');
const rate=48000,seconds=8,count=60*seconds;
const keys=[[1,84,'d'],[85,226,'a'],[226,340,'d'],[348,349,'e'],[405,456,'a']];
if(!process.argv.includes('--encode'))await record([process.env.BEFORE_URL,process.env.ART_URL]);
async function record(links){
  assert(links.every(Boolean),'Specify BEFORE_URL and ART_URL');
  const errors=[];
  const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
  try{
    const runs=await Promise.all(links.map(async(url,side)=>{
      const dir=resolve(root,side?'now':'before');
      mkdirSync(dir,{recursive:true});
      const p=await browser.newPage({viewport:{width:1440,height:1080},deviceScaleFactor:1.25});
      p.on('pageerror',e=>errors.push(e.message));
      await p.addInitScript(offlineClock,{rate,seconds:seconds+1});
      await p.addInitScript(()=>{
        let make;
        Object.defineProperty(window,'GrimArena',{get:()=>make,set:create=>{
          make=(...args)=>{
            // The campaign's deterministic Math inherits random from the
            // native object. Set the parent, never the frozen game math.
            window.Math.random=GRIM.rng(2181);
            const a=create(...args),paint=a.render;
            a.render=(s,...rest)=>{
              // Keep random water particles and camera shake aligned, even
              // if audio decoding consumed a different number of samples.
              window.Math.random=GRIM.rng(8745+s.tick);
              window.run=s;
              return paint(s,...rest);
            };
            window.arena=a;
            return a;
          };
        }});
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(sheet,...args){
          if(this.canvas.id==='game' && args[6]===args[7] && ['idle','walk'].includes(sheet?.dataset?.volume))
            window.pose={...sheet.dataset};
          return draw.call(this,sheet,...args);
        };
      });
      await p.goto(new URL('?art=ashglass&night=1',url).href,{waitUntil:'networkidle'});
      await p.waitForSelector('#app[data-phase="wave"]');
      await p.keyboard.press('Enter');
      await p.waitForFunction(()=>offline.decoded.length>=3 && window.gameFrame);
      await p.evaluate(async({keys,side})=>{
        const {ctx,draw}=offline,game=document.getElementById('game');
        await Promise.all([arena.studyReady,...offline.decoded,document.fonts.ready,document.fonts.load('700 32px Cinzel')]);
        const w=640,h=720;
        const plate=document.createElement('canvas');
        plate.width=w;plate.height=h;
        const c=plate.getContext('2d');
        c.imageSmoothingQuality='high';
        draw(1000);
        if(run.tick!==0||run.seed!==2)throw Error('Incorrect first wave');
        const at=ctx.suspend(1/60),full=ctx.startRendering();
        await at;
        window.simulation=[];window.poses=[];
        window.frameAt=async n=>{
          if(n){
            window.Math.random=GRIM.rng(9013+n);
            for(const [a,b,key] of keys)if(a===n||b===n)
              game.dispatchEvent(new KeyboardEvent(a===n?'keydown':'keyup',{key,bubbles:true,cancelable:true}));
            draw(1000+n*1000/60+.002);
            const stop=ctx.suspend((n+1)/60);await ctx.resume();await stop;
          }
          if(run.tick!==n || run.phase!=='wave')throw Error('The clock slipped at '+n);
          const p=run.player,a=arena.toWorld(0,0),b=arena.toWorld(960,640);
          const scale=game.width/(b.x-a.x);
          // A matched crop around the player. The source rectangles have
          // identical world coordinates in both recordings on every tick.
          const span=200;
          const x=(p.x-a.x-span/2)*scale,y=(p.y-a.y-48-span/2)*scale;
          if(x<0||y<0||x+span*scale>game.width||y+span*scale>game.height)throw Error('Clipped crop at '+n);
          const yaw=Math.round(+pose.yaw)%360;
          poses.push([n,pose.volume,yaw,+pose.open,+pose.cuts]);
          simulation.push([n,p.x,p.y,p.hp,run.kills,run.knell.left,run.enemies.map(e=>[e.x,e.y,e.hp]),run.ebolts.length,x,y,scale]);
          c.fillStyle='#07090e';c.fillRect(0,0,w,h);
          c.drawImage(game,x,y,span*scale,span*scale,0,80,w,w);
          const shade=c.createLinearGradient(0,h-114,0,h);
          shade.addColorStop(0,'#05060900');shade.addColorStop(1,'#050709eb');
          c.fillStyle=shade;c.fillRect(0,h-114,w,114);
          c.fillStyle=side?'#e6c39d':'#b6bfc7';c.font='700 32px Cinzel';c.textAlign='left';
          c.fillText(side?'Now':'Before',28,54);
          c.fillStyle=side?'#d5b89b':'#9ba6ac';c.font='500 28px Source';c.textAlign='right';
          c.fillText(yaw+'°',w-28,52);
          const bar=c.createLinearGradient(0,0,w,0);
          bar.addColorStop(0,'#a3835f00');bar.addColorStop(.5,side?'#dab184':'#86939e');bar.addColorStop(1,'#a3835f00');
          c.fillStyle=bar;c.fillRect(0,78,w,2);
          c.fillStyle='#cfb09065';c.fillRect(side?0:w-1,0,1,h);
          const key=keys.find(([start,end,id])=>n>=start&&n<(id==='e'?start+57:end))?.[2];
          const label=key==='e'?'E   ·   Knell':key==='a'?'A   ·   Move left':key==='d'?'D   ·   Move right':'';
          c.fillStyle='#ecddc9';c.textAlign='center';c.font='700 24px Source';
          c.fillText(label,w/2,h-26);
          return plate.toDataURL('image/jpeg',.98).split(',')[1];
        };
        window.finish=async ticks=>{
          await ctx.resume();
          const sound=await full;
          const pcm=new Float32Array(ticks*800*2);
          for(let ch=0;ch<2;ch++){
            const channel=sound.getChannelData(ch);
            for(let i=0;i<ticks*800;i++)pcm[i*2+ch]=channel[i];
          }
          const bytes=new Uint8Array(pcm.buffer);
          let out='';
          if(side)for(let i=0;i<bytes.length;i+=24576)out+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
          return {out,simulation,poses};
        };
      },{keys,side});
      for(let i=0;i<count;i++){
        const data=await p.evaluate(n=>frameAt(n),i);
        writeFileSync(resolve(dir,i+'.jpg'),Buffer.from(data,'base64'));
      }
      const {out,simulation,poses}=await p.evaluate(n=>finish(n),count);
      if(side)writeFileSync(resolve(root,'sound.f32'),Buffer.from(out,'base64'));
      writeFileSync(resolve(dir,'poses.json'),JSON.stringify(poses));
      writeFileSync(resolve(dir,'simulation.json'),JSON.stringify(simulation));
      return {simulation,poses};
    }));
    assert.deepEqual(errors,[]);
    const mismatch=runs[0].simulation.findIndex((s,i)=>JSON.stringify(runs[1].simulation[i])!==JSON.stringify(s));
    assert.equal(mismatch,-1,'Game or crop changed at '+mismatch);
    const sectors=runs.map(({poses})=>new Set(poses.slice(0,300).map(p=>Math.floor(p[2]/30))).size);
    assert.equal(sectors[1],12);
    assert(runs[1].simulation.some(row=>row[5]>0));
    console.log(count,'identical game and crop states. Sectors in first 5 s',sectors);
  }finally{await browser.close()}
}
const inputs=['-y','-loglevel','error',...['before','now'].flatMap(id=>['-framerate','60','-i',resolve(root,id,'%d.jpg')]),
  '-f','f32le','-ar',String(rate),'-ac','2','-i',resolve(root,'sound.f32'),
  '-filter_complex','[0:v][1:v]hstack=inputs=2,format=yuv420p[image]','-map','[image]','-map','2:a',
  '-af','afade=t=in:d=0.05,afade=t=out:d=0.2:st=7.8','-threads','5','-g','30'];
execFileSync('ffmpeg',[...inputs,'-c:v','libx264','-preset','medium','-crf','18','-movflags','+faststart','-c:a','aac','-b:a','160k',target+'.mp4']);
execFileSync('ffmpeg',[...inputs,'-c:v','libvpx-vp9','-row-mt','1','-speed','4','-crf','26','-b:v','0',
  '-c:a','libopus','-b:a','128k',target+'.webm']);
execFileSync('ffmpeg',['-y','-loglevel','error','-ss','2.90','-i',target+'.mp4',
  '-frames:v','1','-c:v','libwebp','-quality','94',target+'.webp']);
console.log('Encoded the eight-second matched walk and poster');
