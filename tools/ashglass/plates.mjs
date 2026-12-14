// Compact Nanoodle's saved 128 × 128 cuts and resample the same GLB with
// Nanoodle's local slicing kernel at twice the linear density for close-ups.
// Keep the faces along seams too, otherwise the opening strips turn hollow.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {PNG} from 'pngjs';
import assert from 'node:assert/strict';
import {readStackApng} from '../../node_modules/nanoodle/src/sprite-sequence.mjs';
import {trianglePoses} from '../../node_modules/nanoodle/src/sprite-model.mjs';
import {expandModelBounds,slicePixels} from '../../node_modules/nanoodle/src/sprite-slices.mjs';
import {decodeSpriteBytes} from '../../node_modules/nanoodle/src/sprite-image.mjs';
import {bellVoxel} from './bell-parts.mjs';

const [from='runs/ashglass/black', to='assets/ashglass',models=to]=process.argv.slice(2);
mkdirSync(to,{recursive:true});
const swatch=PNG.sync.read(readFileSync(to+'/enamel.png'));
const colors=new Map();
for(let i=0;i<swatch.data.length;i+=4) {
  const color=swatch.data.readUInt32BE(i);
  if(!colors.has(color)) colors.set(color, colors.size);
}
assert.equal(colors.size,36);
const palette=Buffer.from([...colors.keys()].flatMap(c=>[c>>>24,c>>>16&255,c>>>8&255]));
function shell({width,height,data}, bell, factor){
  const size=128*factor, levels=120*factor, area=size*size;
  assert.equal(height,size);
  assert.equal(width,height*levels);
  const groups=new Uint8Array(area*levels), ink=new Uint8Array(groups.length);
  const visible=new Set();
  let total=0;
  // Iterate in image memory order. Every position stores one color index.
  for(let z=0;z<size;z++)for(let y=0;y<levels;y++)for(let x=0;x<size;x++){
    const src=4*(z*width+y*size+x);
    if(!data[src+3])continue;
    const color=colors.get(data.readUInt32BE(src));
    assert.notEqual(color,undefined,'Enamel swatch mismatch');
    const at=y*area+z*size+x;
    const group=bell?bellVoxel(x,y,z,size,levels):Math.floor(y/(12*factor));
    groups[at]=group+1;
    ink[at]=color;
    total++;
  }
  const cells=Buffer.alloc(total*5);
  let j=0;
  for(let at=0;at<groups.length;at++){
    const g=groups[at];
    if(!g)continue;
    if(groups[at+1]===g&&groups[at-1]===g&&groups[at+size]===g&&groups[at-size]===g&&
       groups[at+area]===g&&groups[at-area]===g)continue;
    cells[j++]=at%size;
    cells[j++]=Math.floor(at/area);
    cells[j++]=Math.floor(at/size)%size;
    cells[j++]=ink[at];
    cells[j++]=g-1;
    visible.add(g-1);
  }
  assert.equal(visible.size,bell?20:10);
  return cells.subarray(0,j);
}
function save(kind,frames,factor,draw){
  const blocks=[Buffer.from([65,71,factor===2?3:1,frames]),palette];
  for(let i=0;i<frames;i++){
    const cells=shell(draw(i),kind==='bell',factor);
    const length=Buffer.alloc(4);
    length.writeUInt32LE(cells.length);
    blocks.push(length,cells);
  }
  const data=gzipSync(Buffer.concat(blocks),{level:9});
  const name=kind+(factor===2?'-fine':'')+'.agz';
  console.log(name,frames,'poses',data.length,'bytes');
  writeFileSync(to+'/'+name,data);
}
for(const kind of ['knight','bell','vesper','witness','walk','idle']){
  const clip=['walk','idle'].includes(kind)?kind:'', frames=clip?12:1;
  const figure=clip?'knight':kind;
  const file=clip||(kind==='knight'?'rest':'layers');
  const source=readFileSync(from+'/cut-'+figure+'/step-'+file+'.png');
  const apng=readStackApng(source);
  assert.equal(apng?.length??1,frames);
  save(kind,frames,1,index=>PNG.sync.read(Buffer.from(apng?apng.png(index):source)));

  const model=await trianglePoses(readFileSync(models+'/'+figure+'.glb'),decodeSpriteBytes,{clip,frames});
  const bounds=expandModelBounds(model.pose(0));
  for(let i=1;i<frames;i++)expandModelBounds(model.pose(i),bounds);
  // A regular graph keeps each dimension at 128 or below. The direct local
  // kernel can work one oversampled frame at a time without a large APNG.
  const opts={size:256,layers:240,axis:'auto',outline:false,palette:36};
  save(kind,frames,2,index=>{
    const {width,height,rgba}=slicePixels(model.pose(index),opts,swatch,bounds);
    return {width,height,data:Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength)};
  });
}
