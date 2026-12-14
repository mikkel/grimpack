// Construct a shallow, double-sided relief and let Nanoodle make real
// horizontal cuts. Both resolutions share a physical bounding box. The
// registered warning hand keeps the paint transferred in grasp.mjs.
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {slicePixels} from '../../node_modules/nanoodle/src/sprite-slices.mjs';

const clamp=v=>Math.max(0,Math.min(1,v));
const ramp=(v,a,b)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k)};
const reference={
  husk:[.827,.253],cultist:[.572,.145],wraith:[.507,.104],brute:[.653,.144],
  plague:[.749,.298],thief:[.744,.163,.731,.426],abbot:[.51,.183],
};
export function geometry(id,plate){
  const {data,width:n,bounds:[x0,y0,x1,y1]}=plate;
  const factor=219/Math.max(x1-x0,y1-y0);
  const cx=(x1+x0)/2,cy=(y1+y0)/2;
  const distance=new Float32Array(n*n);
  const tone=new Float32Array(n*n);
  const value=(u,v)=>tone[Math.round(v)*n+Math.round(u)]||0;
  for(let i=0;i<distance.length;i++){
    const p=i*4;
    if(data[p+3]===0)continue;
    const r=data[p],g=data[p+1],b=data[p+2];
    distance[i]=1e5;
    tone[i]=(r+g*2+b)/1020;
    if(id==='grasp')continue;
    // A pixel of tarnish on the vessels, a thread of oxblood in the robe.
    // Separate these small status cues before firing the 36 enamels.
    const rust=id==='cultist'?ramp(r-g,5,41):0;
    const chilly=id==='frost'||id==='wraith'?.13:0;
    const green=id==='plague'?ramp(g-r,-12,8):0;
    const c=id==='wall'?.94:id==='brazier'||id==='pyre'?1.08:1.15;
    const contrast=c+(.5-tone[i])*.15;
    const fire=(id==='pyre'||id==='brazier'||id==='thief')?ramp(r-g,32,104):0;
    data[p]=clamp((r*contrast+rust*24+fire*30-green*7-b*chilly*.5-5)/255)*255;
    data[p+1]=clamp((g*contrast+green*12-g*rust*.11+g*chilly*.32-4)/255)*255;
    data[p+2]=clamp((b*contrast+green*8-b*rust*.13+b*chilly-b*fire*.5-2)/255)*255;
  }
  for(let i=0;i<distance.length;i++)if(distance[i])
    distance[i]=Math.min(distance[i],distance[i-1]+1,distance[i-n]+1,distance[i-n-1]+1.414,distance[i-n+1]+1.414);
  for(let i=distance.length-1;i>=0;i--)if(distance[i])
    distance[i]=Math.min(distance[i],distance[i+1]+1,distance[i+n]+1,distance[i+n-1]+1.414,distance[i+n+1]+1.414);
  function depth(x,y){
    const d=distance[Math.round(y)*n+Math.round(x)]||0;
    if(!d)return 0;
    let relief=0;
    for(const u of [-2,0,2])for(const v of [-2,0,2])relief+=value(x+u,y+v)/9;
    const near=id==='husk'?ramp(x,260,385)*10:id==='brute'?(1-ramp(y,73,148))*8:0;
    return 1.6+21*(1-Math.exp(-d*factor/15))+6*relief+near;
  }
  const count=170,step=n/count,verts=(count+1)**2;
  const positions=new Float32Array(6*verts),uv=new Float32Array(4*verts),idx=[];
  for(const side of [0,1])for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
    const x=Math.min(n-1,i*step), y=Math.min(n-1,j*step);
    const index=side*verts+j*(count+1)+i;
    const z=depth(x,y);
    positions.set([(x-cx)*factor,128-(y-cy)*factor,(side?-.62:1)*z],index*3);
    uv.set([(x+.5)/n,(y+.5)/n],index*2);
    if(!j||!i)continue;
    const a=index-count-2,b=index-count-1,c=index-1,d=index;
    if(![a,b,c,d].some(k=>positions[3*k+2]))continue;
    if(side)idx.push(a,b,d,a,d,c);else idx.push(a,d,b,a,c,d);
  }
  const mesh={factor:[1,1,1,1],alphaMode:'MASK',cutoff:.48,positions,mode:4,length:idx.length,
    idx:new Uint32Array(idx),uv:{n:2,data:uv},texture:{pixels:plate,sampler:{wrapS:33071,wrapT:33071}}};
  const points=[];
  if(id in reference){
    const coords=reference[id];
    for(let i=0;i<coords.length;i+=2){
      const x=n*coords[i], y=n*coords[i+1];
      points.push([(x-cx)*factor, (cy-y)*factor*(240/256),depth(x,y)]);
    }
  }
  return {mesh,points};
}

export function cutter(to){
  const swatch=PNG.sync.read(readFileSync(to+'/enamel.png'));
  const colors=new Map();
  for(let i=0;i<swatch.data.length;i+=4) {
    const color=swatch.data.readUInt32BE(i);
    if(!colors.has(color)) colors.set(color,colors.size);
  }
  assert.equal(colors.size,36);
  const palette=Buffer.from([...colors.keys()].flatMap(c=>[c>>>24,c>>>16&255,c>>>8&255]));
  function cut(mesh,factor=2){
    const size=128*factor, layers=120*factor,group=12*factor;
    const sheet=slicePixels({meshes:[mesh]},{size,layers,axis:'y',palette:36,outline:false},swatch,
      {min:[-128,0,-128],max:[128,256,128]});
    const bytes=Buffer.from(sheet.rgba.buffer);
    const cells=[];
    // Retain the six exposed faces of the volume, including faces on
    // either side of a cut. Deeper cells are never on screen.
    const layer=4*size, row=4*sheet.width;
    for(let y=0;y<layers;y++)for(let x=0;x<size;x++){
      for(let z=0;z<size;z++){
        const at=4*(z*sheet.width+y*size+x);
        if(!bytes[at+3])continue;
        if(y%group!==group-1&&y%group!==0&&bytes[at-1]&&bytes[at+7]&&bytes[at-row+3]&&
           bytes[at+row+3]&&bytes[at-layer+3]&&bytes[at+layer+3])continue;
        const pen=colors.get(bytes.readUInt32BE(at));
        assert.notEqual(pen,undefined);
        cells.push(x,y,z,pen,Math.floor(y/group));
      }
    }
    return Buffer.from(cells);
  }
  function encode(frames,factor=2){
    const parts=[Buffer.from([65,71,factor===2?3:1,frames.length]),palette];
    for(const cells of frames){
      const len=Buffer.alloc(4);
      len.writeUInt32LE(cells.length);
      parts.push(len,cells);
    }
    return gzipSync(Buffer.concat(parts),{level:9});
  }
  return {cut,encode,palette};
}
