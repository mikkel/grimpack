// Turn the mask at the seam above a locked robe. The layers keep exactly
// the lighting and the neck of the original six-view Nanoodle cast.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import sharp from 'sharp';
import {readPlates,makeRenderer} from '../../ashglass/relief.mjs';
const dir=process.argv[2]||'assets/ashglass';
const figure=id=>readPlates(gunzipSync(readFileSync(dir+'/'+id+'-fine.agz')));
const old=figure('witness'),bell=figure('bell'),size=502;
const render=makeRenderer(size,2);
const span=192,width=span*13,height=span*2;
const out=Buffer.alloc(4*width*height);
function cell(row,col,model,options,w,h){
  const img=render(model,options);
  for(let y=0;y<span;y++)for(let x=0;x<span;x++){
    const u=Math.round(size*.5+(x/span-.5)*w),v=Math.round(y/span*h);
    const src=4*(u+v*size),dst=4*(x+col*span+(y+row*span)*width);
    if(!img[src+3]) continue;
    const grey=(img[src]*.27+img[src+1]*.61+img[src+2]*.12);
    const f=row?(.26+.46*(1-y/span)):(v<91?.82:.12+.22*Math.min(1,Math.abs(u-250)/66)**2);
    out[dst]=Math.min(255,grey*f*.92+4);
    out[dst+1]=Math.min(255,grey*f*.977+7);
    out[dst+2]=Math.min(255,grey*f*1.02+12);
    out[dst+3]=255;
  }
}
// Section nine ends at the crown. Cut a single rigid cap at the neck and
// pivot above the two hands. Every step retains a common camera and size.
const pixels=Buffer.from(old.frames[0]);
for(let i=0;i<pixels.length;i+=5)pixels[i+4]=+(pixels[i+1]>=201);
for(let i=0;i<13;i++){
  const angle=(19+10*i)*Math.PI/180;
  cell(0,i,{...old,frames:[pixels]},{scale:3.72,pitch:5,yaw:78,arrange(t,j){
    if(j===1){t.s=Math.sin(angle);t.c=Math.cos(angle)}
  }},217,240);
  cell(1,i,bell,{scale:3.72,pitch:9,yaw:65+i*4,bell:true},318,204);
}
await sharp(out,{raw:{width,height,channels:4}}).webp({lossless:true,effort:6}).toFile(dir+'/choir-cuts.webp');
