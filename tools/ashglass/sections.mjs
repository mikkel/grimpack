// Keep the *inside* of every cut as well. The reliquary's surface mesh can
// discard hidden voxels. The workshop needs the actual paint under the skin.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {readStackApng} from '../../node_modules/nanoodle/src/sprite-sequence.mjs';
import {readSections} from '../../ashglass/sections.mjs';

const [source='runs/ashglass/black/cut-knight/step-walk.png',out='assets/ashglass']=process.argv.slice(2);
const walk=readStackApng(readFileSync(source));
assert.equal(walk.length,12);
const swatch=PNG.sync.read(readFileSync(out+'/enamel.png'));
const colors=new Map();
for(let i=0;i<swatch.data.length;i+=4){
  const rgb=swatch.data.readUInt32BE(i);
  if(!colors.has(rgb))colors.set(rgb,colors.size);
}
assert.equal(colors.size,36);
const palette=Buffer.from([...colors.keys()].flatMap(c=>[c>>>24,c>>>16&255,c>>>8&255]));
const rows=[Buffer.from([65,71,2,12]),palette];
for(let f=0;f<walk.length;f++){
  const {width,height,data}=PNG.sync.read(Buffer.from(walk.png(f)));
  assert.equal(width,120*128);
  assert.equal(height,128);
  for(let level=0;level<120;level++){
    const runs=[];
    for(let z=0;z<128;z++){
      for(let x=0;x<128;){
        let index=4*(width*z+level*128+x);
        if(!data[index+3]){ x++; continue; }
        const start=x, n=z*128+x;
        runs.push(n&255,n>>>8,0);
        const count=runs.length-1;
        while(x<128 && data[index+3]){
          const color=colors.get(data.readUInt32BE(index));
          assert.notEqual(color,undefined);
          runs.push(color);
          index+=4;
          x++;
        }
        runs[count]=x-start;
      }
    }
    assert.ok(runs.length<65536);
    rows.push(Buffer.from([runs.length&255,runs.length>>>8,...runs]));
  }
}
const bytes=Buffer.concat(rows);
const sections=readSections(bytes);
for(let f=0;f<12;f++){
  const {width,data}=PNG.sync.read(Buffer.from(walk.png(f)));
  for(let level=0;level<120;level++){
    const rgba=sections.paint(f,level);
    for(let z=0;z<128;z++){
      const at=4*(z*width+level*128);
      // An unused transparent pixel can retain arbitrary RGB.
      for(let i=0;i<128;i++){
        const p=at+4*i;
        const q=(128*z+i)*4;
        if(data[p+3])assert.equal(data.readUInt32BE(p), Buffer.from(rgba.buffer,q,4).readUInt32BE());
        else assert.equal(rgba[q+3],0);
      }
    }
  }
}
const file=gzipSync(bytes,{level:9});
writeFileSync(out+'/sections.agz',file);
console.log('All 1440 cross sections round-tripped.',file.length,'bytes');
