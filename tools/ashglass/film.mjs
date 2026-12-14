// A wordless study in match cuts. The witness has its own camera, pinned
// across changes of subject and background. Every pose comes from Nanoodle's
// painted 240-cut stacks. Render offline, independent of machine frame rate.
import {gunzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {resolve,join,delimiter} from 'node:path';
import {homedir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const site=fileURLToPath(new URL('../..',import.meta.url));
const dir=resolve(process.argv[2]||'assets/ashglass');
const rushes=process.argv.includes('--proof');
const fps=24,duration=25;
const browser=await chromium.launch();
const bin=join(homedir(),'.local','share','grimpack-ashglass','bin');
const env={...process.env};
delete env.NANOGPT_API_KEY;
if (existsSync(bin))env.PATH=bin+delimiter+env.PATH;

async function camera() {
  const {readPlates,makeRenderer}=await import('/relief.mjs');
  const W=1920,H=1080,mid=W/2;
  function surface(w,h,opaque=false){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    return c.getContext('2d',{alpha:!opaque,willReadFrequently:true});
  }
  const ctx=surface(W,H,true), actor=surface(512,512), shade=surface(512,512);
  const draw=makeRenderer(512,2);
  const models={}, plates={};
  await Promise.all(['witness','knight','walk','vesper','bell'].map(async id=>{
    models[id]=readPlates(new Uint8Array(await (await fetch('/'+id+'-fine.agz')).arrayBuffer()));
  }));
  await Promise.all(['west','vale','choir'].map(async name=>{
    const im=new Image();im.src='/'+name+'.webp';await im.decode();plates[name]=im;
  }));
  const clamp=v=>Math.min(1,Math.max(0,v));
  const smooth=v=>clamp(v)**2*(3-2*clamp(v));
  const ease=(t,a,b)=>smooth((t-a)/(b-a));
  const {abs,cos,sin,round,PI}=Math;
  const vignette=ctx.createRadialGradient(mid,518,312,mid,518,1120);
  vignette.addColorStop(0,'#04060a00');vignette.addColorStop(.62,'#04060a46');vignette.addColorStop(1,'#020407ee');
  const pool=ctx.createRadialGradient(0,0,0,0,0,1);
  pool.addColorStop(0,'#040509ed');pool.addColorStop(.52,'#03050bb0');pool.addColorStop(1,'#03050b00');
  function shadow(x,y,w,al){
    ctx.save();ctx.globalAlpha=al;ctx.translate(x,y);ctx.scale(w,w*.135);ctx.fillStyle=pool;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function echo(c,x,y,h,t,al) {
    ctx.save();ctx.imageSmoothingEnabled=true;
    for(let line=0;line<Math.min(h*.73,H-y);line+=2) {
      const d=line/h;
      const a=sin(t*2-line*.32)*sin(line*.67+t*.9);
      const j=379-round(d*338+2.2*sin(line*.25+t));
      ctx.globalAlpha=al*(1-clamp(1.4*d))*(.54+.22*sin(line*4.32+t));
      ctx.drawImage(c,100,j,312,2,x-h*.609+round(a*(2+28*d)),y+line,h*1.218,2);
    }
    ctx.restore();
  }
  function ring(x,y,r,al,t) {
    if(r<=0 || al<=0)return;
    ctx.save();ctx.globalAlpha=al;ctx.strokeStyle='#b5c5c6';ctx.lineWidth=1.45;
    for(let i=0;i<3;i++){
      ctx.beginPath();ctx.ellipse(x,y,r*(1-.045*i),r*(.132-.006*i),0,i*1.05+sin(t+.07*i),i*1.05+2.6+.96*sin(t*.37));ctx.stroke();
    }
    ctx.restore();
  }
  function place(c,x,y,h,alpha=1){
    if(alpha<=0)return;
    ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=h<264;
    // Use a square registered to the full 512 px depth buffer. The empty
    // border provides space to part the surfaces without changing the origin.
    ctx.drawImage(c,round(x-h),round(y-h),round(2*h),round(2*h));ctx.restore();
  }
  const veil=draw(models.witness,{yaw:81,pitch:3,scale:2});
  shade.putImageData(new ImageData(veil,512,512),0,0);
  let lastPose='';
  window.expose=time=>{
    const t=time, walk=t<4.5;
    const vesper=t>=8.875&&t<12.625, bell=t>=12.625&&t<16.875;
    const key=walk?'walk':bell?'bell':vesper?'vesper':'knight';
    const hall=vesper?'choir':bell?'vale':'west';
    const open=ease(t,6,7.14)*(1-ease(t,10.05,11.56))+ease(t,14,15.01)*(1-ease(t,17.87,19.05));
    const h=walk?300/(1-(1-300/742)*(t/4.5)):742;
    const seat=walk?560+h*.485:920;
    const cy=seat-h*.498;
    const view=vesper ? 55+61*ease(t,8.3,12.8) :
      bell ? 48+64*ease(t,11.2,17.3) :
      t<9 ? 38+24*ease(t,4.52,6.36)+68*ease(t,6.47,9.4) : 123-81*ease(t,16.12,19.74);
    const f=walk?Math.floor(t*8)%12:0;
    const k=round(open*150)/150;
    const mark=[key,f,round(view),k].join(':');
    if(mark!==lastPose){
      const scale=2*(1-k*(vesper?.34:bell?.26:.21));
      const pixels=draw(models[key],{yaw:round(view),frame:f,pitch:4+5*k,open:k,
        hero:key==='knight'||walk,bell,scale});
      actor.putImageData(new ImageData(pixels,512,512),0,0);
      lastPose=mark;
    }
    const zoom=1.025+.04*ease(t,0,6)+.035*ease(t,19.1,24);
    const offset=vesper?142:0;
    ctx.drawImage(plates[hall],round(mid*(1-zoom))-offset,round(H*(1-zoom)/2),
      round(W*zoom)+offset,round(H*zoom));
    ctx.fillStyle=bell?'#09030923':'#0b101722';ctx.fillRect(0,0,W,H);
    ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    // After the last closing we return to the original framing, but one
    // mourner has changed places. Hold the cuts long enough to notice it.
    const gone=t>=21.75;
    if(t>=18.62&&!gone){
      const near=t>=20.375;
      const sh=near?405:190,x=near?mid-301:mid+206,y=near?835:703;
      shadow(x,y,sh*.42,.6);
      place(shade.canvas,x,y-sh*.49,sh,(near?.76:.54)*ease(t,18.62,19.28));
      echo(shade.canvas,x,y,sh,t,.38);
    }
    const x=mid+(walk?round(3*sin(PI*t*8/6)):0);
    const floor=round(seat-6);
    const opening=gone?1:k;
    const inner=gone?760:472, innerY=gone?540:555, feet=round(innerY+.485*inner);
    if(!gone)shadow(x,floor,h*(bell?.46:.34),1-.65*k);
    if(!gone)echo(actor.canvas,x,floor,h,t,.66*(1-k*.72));
    if(opening>0)echo(shade.canvas,mid,feet,inner,t,.65*opening);
    if(walk||t<6) {
      // Successive heel strikes are separated by six frames in a full step.
      for(let i=0;i<6;i++){
        const then=i*.75+.32,q=(t-then)/1.52;
        if(q<0||q>1)continue;
        const z=300/(1-(1-300/742)*(then/4.5));
        ring(mid+(i%2?-1:1)*z*.083,552+z*.485,z*(.03+.38*q),.5*sin(PI*q),t+i);
      }
    }
    for(const beat of [6,14,18.9])for(let j=0;j<3;j++){
      const u=(t-beat-.22*j)/3.4;
      if(u>0&&u<1)ring(mid,914,35+u*925,.57*sin(PI*Math.sqrt(u)),t+j);
    }
    // The inner image is identical at every match cut. Its plane never
    // inherits the orientation, animation, or origin of the outer figure.
    if(opening>0){
      shadow(mid,feet,inner*.37,.74*opening);
      place(shade.canvas,mid,innerY,inner,opening);
    }
    if(!gone)place(actor.canvas,x,cy-(bell?23*k:0),h);
    ctx.fillStyle='#b1b2b4';
    for(let i=0;i<135;i++){
      const d=(i*.27832+t*(.019+.005*(i%5)))%1;
      const px=(i*137.54+21*sin(6*d+i)+t*11)%W;
      ctx.globalAlpha=(.11+.23*sin(t+i)**2)*sin(PI*d);
      ctx.fillRect(round(px),round(d*H),i%8?1:2,i%7?2:3);
    }
    ctx.globalAlpha=1-ease(t,0,1.3)+ease(t,23.15,24.55);
    ctx.fillStyle='#020306';ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=1;
    return ctx.canvas.toDataURL('image/jpeg',.955).split(',')[1];
  };
}
try {
  const p=await browser.newPage();
  // Map only the materials needed for the shot. No network or web server.
  await p.route('**/*', async route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if(!path)return route.fulfill({body:'<!doctype html><title>The Drowned Nave</title>',contentType:'text/html'});
    if(path==='relief.mjs')return route.fulfill({path:join(site,'ashglass/relief.mjs'),contentType:'text/javascript'});
    if(/^[a-z-]+\.webp$/.test(path))return route.fulfill({path:join(dir,path)});
    if(/^[a-z-]+\.agz$/.test(path))return route.fulfill({body:gunzipSync(readFileSync(join(dir,path)))});
    return route.abort();
  });
  await p.goto('http://studio.test/');
  await p.evaluate(camera);
  const frame=async t=>Buffer.from(await p.evaluate(t=>window.expose(t),t),'base64');
  if(rushes){
    const scratch=resolve('runs/ashglass/film');
    mkdirSync(scratch,{recursive:true});
    let n=0;
    for(const t of [1.24,3.6,4.55,5.91,6.6,7.4,8.83,8.875,10.96,12,12.7,14.77,15.35,16.87,16.88,18.5,19.75,21,22.44,24])
      writeFileSync(join(scratch,String(n++).padStart(2,'0')+'.jpg'),await frame(t));
  }else{
    const out=join(dir,'the-drowned-nave');
    const filters=[
      '[1:a]aloop=loop=1:size=882000,atrim=duration=25,volume=0.72[water]',
      '[2:a]asplit=2[b][c]',
      '[b]volume=1.16,adelay=6000:all=1[first]',
      '[c]asetrate=41500,aresample=44100,volume=1.07,adelay=14000:all=1[last]',
      '[water][first][last]amix=inputs=3:normalize=0:duration=first,afade=t=out:st=23.3:d=1.7,alimiter=limit=0.925:level=false[a]'
    ];
    const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0',
      '-i',join(dir,'nave.mp3'),'-i',join(dir,'toll.mp3'),'-filter_complex',filters.join(';'),
      '-map','0:v','-map','[a]','-c:v','libx264','-preset','medium','-crf','16','-threads','5','-pix_fmt','yuv420p',
      '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv',
      '-c:a','aac','-b:a','192k','-t',String(duration),'-metadata','title=Grimpack • The Drowned Nave',
      '-movflags','+faststart',out+'.part.mp4'],{env,stdio:['pipe','ignore','inherit']});
    const end=once(ff,'close');
    let problem;
    ff.stdin.on('error',e=>{problem=e});
    try {
      for(let i=0;i<fps*duration;i++){
        if(problem || ff.exitCode!=null)throw problem||Error('Encoder stopped early');
        if(i%(fps*5)===0)console.log('Exposing second',i/fps);
        if(!ff.stdin.write(await frame(i/fps)))await once(ff.stdin,'drain');
      }
    }finally{ff.stdin.end()}
    const [code]=await end;
    if(code!==0)throw Error('Encoder failed with code '+code);
    renameSync(out+'.part.mp4',out+'.mp4');
    console.log('Finished',out+'.mp4');
    execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-i',out+'.mp4','-vf','scale=1280:720',
      '-c:v','libvpx-vp9','-deadline','good','-row-mt','1','-threads','4','-speed','4','-crf','27','-b:v','0',
      '-c:a','libopus','-b:a','128k',out+'.part.webm'],{env,stdio:'inherit'});
    renameSync(out+'.part.webm',out+'.webm');
    console.log('Finished',out+'.webm');
  }
} finally {await browser.close()}
