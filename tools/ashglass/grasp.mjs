// The hand has four locked contact drawings. Project the ivory study back
// into those drawings, including every fractional pixel at the silhouette.
// Transfer only pigment. No new frame offsets, extra fingers or motion.
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PNG} from 'pngjs';

const [from='runs/ashglass/company',to='assets/ashglass',atlas='assets/choir/grasp.webp']=process.argv.slice(2);
const {data:source,info:{width,height}}=await sharp(atlas).ensureAlpha().raw().toBuffer({resolveWithObject:true});
assert.equal(width,848);assert.equal(height,424);
const ink=PNG.sync.read(readFileSync(to+'/enamel.png')).data;
const swatch=[...new Set(Array.from({length:ink.length/4},(_,i)=>ink.readUInt32BE(i*4)))].map(n=>[n>>>24,n>>>16&255,n>>>8&255]);
assert.equal(swatch.length,36);
const plate=await sharp(from+'/hands/Finger_bones.png').resize(width,height,{fit:'fill'}).removeAlpha().raw().toBuffer();
const out=Buffer.alloc(source.length);
// Control pairs in original sheet coordinates. Each triplet of lines
// follows the tendons, eye and the knuckles out to each individual claw.
const pins=[
  [
    [4,69,7,79],[4,169,7,162],[87,102,87,107],[66,139,70,141],[126,104,123,97],
    [202,96,187,99],[201,52,204,57],[142,155,139,156],[157,185,157,185],[198,196,201,195],
    [235,122,238,121],[251,157,250,156],[206,194,208,194],[278,83,278,84],
    [302,134,302,136],[262,180,262,180],[314,93,316,93],[338,126,340,126],[300,181,302,182]
  ],[
    [425,69,426,73],[425,156,426,154],[497,107,497,108],[561,101,555,106],
    [624,94,622,93],[624,124,621,125],[616,60,616,62],[703,21,703,26],
    [751,14,749,17],[818,57,812,46],[733,57,728,58],[784,64,782,66],
    [842,126,840,111],[688,110,688,108],[744,107,740,108],[784,128,781,132],
    [802,195,804,187],[600,159,601,157],[637,185,632,183],[714,198,709,200]
  ],[
    [3,269,6,271],[3,367,6,361],[65,304,64,308],[115,303,113,302],
    [187,306,186,304],[187,337,186,333],[190,267,189,274],
    [275,250,274,248],[334,244,330,243],[395,242,376,247],[424,261,401,258],
    [309,287,304,285],[359,289,353,286],[396,290,393,291],[447,311,440,298],
    [302,335,302,330],[350,338,345,338],[395,340,384,341],[440,367,423,346],
    [167,362,167,360],[205,389,202,386],[252,394,242,390],[302,400,281,391]
  ],[
    [458,267,458,272],[458,375,458,360],[520,304,520,305],[570,302,571,303],
    [631,309,633,305],[665,242,663,242],[723,238,720,238],[757,309,755,303],
    [712,254,711,254],[745,281,744,281],[740,325,735,322],[722,301,721,299],
    [738,332,734,330],[714,365,711,362],[706,338,704,335],[701,372,700,371],
    [665,379,661,377],[621,376,623,373],[656,407,654,407],[691,392,689,391]
  ]
];
const clamp=t=>Math.min(1,Math.max(0,t));
function texel(x,y,pose) {
  let du=0,dv=0,weight=0;
  for(const [a,b,c,d] of pins[pose]){
    const k=1/(12+(a-x)**2+(b-y)**2)**1.38;
    du+=(c-a)*k;dv+=(d-b)*k;weight+=k;
  }
  return (Math.max(0,Math.min(width-1,Math.round(x+du/weight)))+width*Math.max(0,Math.min(height-1,Math.round(y+dv/weight))))*3;
}
function color(r,g,b){
  let found,score=Infinity;
  for(const c of swatch){
    const dist=(c[0]-r)**2+(c[1]-g)**2+(c[2]-b)**2;
    if(dist<score){score=dist;found=c}
  }
  return found;
}
let visible=0;
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const p=(x+width*y)*4;
  if(!source[p+3])continue;
  const pose=y<218 ? +(x>408) : 2+ +(x>452);
  const at=texel(x,y,pose);
  const r=plate[at],g=plate[at+1],b=plate[at+2];
  const v=(source[p]*.245+source[p+1]*.65+source[p+2]*.105);
  // The original tendons run beneath the armor. Keep them wherever the
  // concept artist left a gap or moved a finger into the grey background.
  const neutral=clamp(1-Math.max(Math.abs(r-b),Math.abs(g-b))*.097)*clamp(1-Math.abs(g-194)*.052);
  const edge=Math.min(source[p-4+3]||0,source[p+7]||0,source[p-width*4+3]||0,source[p+width*4+3]||0)/255;
  const t=clamp(.92-neutral*1.9)*(.35+edge*.65);
  let rgb=[r,g,b].map((n,i)=>(n*t+(1-t)*v*[.96,1,1.035][i])*(1.035+.06*edge)-6);
  if(pose===1||pose===2){
    // Keep the eye centered on the original live pupil.
    const u=x-(pose===1?624:187),v=y-(pose===1?94:306);
    const eye=Math.abs(u)/(pose===1?13:15)+(v/(pose===1?22:26))**2;
    if(eye<1){
      const f=clamp((1-eye)*4);
      const red=Math.abs(u)<1.55?14:219-147*eye+.20*r;
      rgb=rgb.map((c,i)=>c*(1-f)+[red,red*.19,red*.17][i]*f);
    }
  }
  out.set(color(...rgb),p);out[p+3]=source[p+3];visible++;
}
const path=to+'/grasp.webp';
await sharp(out,{raw:{width,height,channels:4}}).webp({lossless:true,effort:6}).toFile(path);
const baked=await sharp(path).ensureAlpha().raw().toBuffer();
for(let p=3;p<source.length;p+=4)assert.equal(baked[p],source[p],'Grasp outline change at '+(p>>2));
console.log('Four poses,',visible,'painted pixels, all',width*height,'alpha values preserved.');
