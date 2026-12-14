// Film the actual inspector at thirty poses a second, then let each cut
// land at game speed. The only animation inputs here are Turn and Split.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {preview} from './serve.mjs';
import {scenes} from '../../ashglass/moments.mjs';
import {shots} from '../../ashglass/sequence.mjs';

const out='runs/ashglass/layer-film',art='assets/ashglass',cuts=art+'/fights';
async function film(){
  const server=process.env.ART_URL?null:preview().listen(0,'127.0.0.1');
  if(server)await once(server,'listening');
  const base=process.env.ART_URL||'http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({args:['--disable-gpu']});
  try{
    const page=await browser.newPage({viewport:{width:1540,height:980}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.addInitScript(()=>{
      window.stamps={};
      const paint=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(img,...rect){
        if(this.canvas.id==='game' && img?.dataset?.volume)
          window.stamps[img.dataset.volume]=[+img.dataset.open,+img.dataset.yaw,img.width];
        return paint.call(this,img,...rect);
      };
    });
    for(const {id,fight,count,yaw,pose} of shots.filter(x=>x.id)){
      const folder=out+'/'+id;
      mkdirSync(folder,{recursive:true});
      const params=new URLSearchParams({art:'ashglass',impact:1,fight,layers:1});
      if(yaw)for(const [key,v] of Object.entries({relic:id,yaw,split:0}))params.set(key,v);
      await page.goto(base+'?'+params);
      await page.waitForSelector('#layer-lens:visible');
      await page.waitForFunction(id=>window.stamps[id] && window.stamps[id][2]>192 &&
        (id==='hand'||window.stamps[id][2]!==384),id);
      await page.evaluate(async()=>{
        const cv=document.getElementById('game');
        const turn=document.getElementById('layer-turn'),split=document.getElementById('layer-split');
        if(cv.dataset.layers!=='open')throw Error('No live layers');
        await document.fonts.ready;
        const frame=()=>new Promise(r=>requestAnimationFrame(r));
        window.exposePose=async(a,k,id)=>{
          turn.value=a;split.value=+split.max*k;
          // The water reflects the previous render. Let it settle without
          // consuming a simulation tick, just as it does on a paused shot.
          for(let pass=0;pass<2;pass++){
            window.stamps={};
            split.dispatchEvent(new Event('input',{bubbles:true}));
            await frame();await frame();
          }
          return {stamp:window.stamps[id],picture:cv.toDataURL().split(',')[1]};
        };
      });
      let peak=0;
      for(let i=0;i<count;i++){
        const [a,k]=pose(i/(count-1));
        const {stamp,picture}=await page.evaluate(args=>window.exposePose(...args),[a,k,id]);
        if(yaw){
          assert(stamp && Math.abs(stamp[0]-k)<.005,id+' split '+i);
          assert.equal(stamp[1],(yaw+Math.round(a)+360)%360,id+' angle '+i);
        }
        if(stamp)peak=Math.max(peak,stamp[0]);
        writeFileSync(folder+'/'+i+'.png',Buffer.from(picture,'base64'));
      }
      assert(peak>=(yaw?.99:.7));
      console.log(id,count,'camera positions');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();server?.close()}
}
if(!process.argv.includes('--encode-only')&&!process.argv.includes('--webm-only'))await film();

// Keep the action at sixty ticks a second, including the original sound
// at each contact. Leave a beat of room tone between inspections.
function encode(){
  const inputs=[],filters=[],pictures=[],sounds=[];
  let length=0;
  const input=(...params)=>{const ix=inputs.length;inputs.push(params);return ix};
  for(const [i,s] of shots.entries()){
    const frames=s.id?2*s.count:s.to-s.from;
    const video='[v'+i+']';
    if(s.id){
      const n=input('-framerate','30','-start_number','0','-i',out+'/'+s.id+'/%d.png');
      filters.push('['+n+':v]trim=end_frame='+s.count+',fps=60,scale=900:600:flags=lanczos,setsar=1,format=yuv420p'+video);
    }else{
      const scene=scenes.find(e=>e.id===s.fight);
      const start=s.from-scene.first,end=s.to-scene.first;
      assert(start>=0&&end<=scene.length);
      const [cx,cy,z]=scene.crop;
      const w=6*Math.round(1200/z/6),h=w*2/3;
      const crop=[w,h,Math.round(cx*1.25-w/2),Math.round(cy*1.25-h/2)].join(':');
      const n=input('-i',cuts+'/'+s.fight+'-proposed.mp4');
      filters.push('['+n+':v]trim=start_frame='+start+':end_frame='+end+',setpts=PTS-STARTPTS,'+
        'crop='+crop+',scale=900:600:flags=lanczos,setsar=1,format=yuv420p'+video);
      const sound='[a'+i+']';
      filters.push('['+n+':a]atrim=start_sample='+start*800+':end_sample='+end*800+
        ',asetpts=PTS-STARTPTS,afade=in:d=0.006,afade=out:st='+(frames/60-.05)+':d=0.05,'+
        'adelay=delays='+(length*800)+'S:all=1'+sound);
      sounds.push(sound);
    }
    length+=frames;pictures.push(video);
  }
  const room=input('-i',art+'/nave.mp3'),toll=input('-i',art+'/toll.mp3');
  const seconds=length/60,file=cuts+'/layers.mp4';
  filters.push(pictures.join('')+'concat=n='+shots.length+':v=1:a=0,fade=out:st='+(seconds-.32)+':d=0.3[picture]');
  filters.push('['+room+':a]aresample=48000,volume=.62[air]');
  filters.push('['+toll+':a]aresample=48000,volume=.57,adelay=480:all=1[bronze]');
  filters.push('[air][bronze]'+sounds.join('')+'amix=inputs='+(sounds.length+2)+':normalize=0,'+
    'alimiter=limit=.88:level=0:latency=1,atrim=end_sample='+length*800+',afade=out:st='+(seconds-.7)+':d=0.68[mix]');
  execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-filter_complex_threads','4',...inputs.flat(),
    '-filter_complex',filters.join(';'),'-map','[picture]','-map','[mix]','-r','60','-threads','6',
    '-c:v','libx264','-preset','medium','-crf','17','-g','60','-c:a','aac','-b:a','160k',
    '-movflags','+faststart','-metadata','title=Ashglass · The layers in combat',file]);
  const frames=execFileSync('ffprobe',['-v','error','-count_packets','-select_streams','v:0',
    '-show_entries','stream=nb_read_packets','-of','csv=p=0',file]);
  assert.equal(Number(frames.toString()),length);
  console.log('Encoded',length,'frames at 60 Hz');
}
if(!process.argv.includes('--webm-only'))encode();
for(const key of ['layers','ashglass-fights']){
  const stem=cuts+'/'+key;
  execFileSync('ffmpeg',['-nostdin','-y','-loglevel','error','-i',stem+'.mp4',
    '-c:v','libvpx-vp9','-row-mt','1','-tile-columns','1','-threads','6','-speed','4',
    '-crf','27','-b:v','0','-g','60','-c:a','libopus','-b:a','128k',stem+'.webm']);
}
