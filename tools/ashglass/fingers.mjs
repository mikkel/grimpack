// Lift the registered paint into a relief, turn the wrist onto the cutting
// axis and slice it from root to tips. The real contact mask remains in
// grasp.webp for anticipation. This edition opens only after the counter.
import {writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {cutter,geometry} from './carving.mjs';
import {handPoses} from '../../ashglass/rig.mjs';
import assert from 'node:assert/strict';

const [to='assets/ashglass']=process.argv.slice(2);
const {cut,encode}=cutter(to);
const {data:paint,info:{width,height}}=await sharp(to+'/grasp.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true});
assert.equal(width,848);assert.equal(height,424);
const n=512,frames=[];
for(const [u,v,w,h] of handPoses){
  const x=Math.round(u*width), y=Math.round(v*height);
  const columns=Math.round((u+w)*width)-x,rows=Math.round((v+h)*height)-y;
  const ox=Math.floor((n-rows)/2),oy=Math.floor((n-columns)/2);
  const data=Buffer.alloc(n*n*4);
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const src=((y+j)*width+x+i)*4;
    const dst=((oy+columns-1-i)*n+ox+j)*4;
    data.writeUInt32BE(paint.readUInt32BE(src),dst);
  }
  const {mesh}=geometry('grasp',{data,width:n,height:n,bounds:[ox,oy,ox+rows-1,oy+columns-1]});
  const plate=cut(mesh);
  const sections=new Set();
  for(let p=4;p<plate.length;p+=5)sections.add(plate[p]);
  console.log('Hand',frames.length,plate.length/5,'surface samples in',sections.size,'sections');
  assert(sections.size>=9);
  frames.push(plate);
}
writeFileSync(to+'/hand.agz',encode(frames));
