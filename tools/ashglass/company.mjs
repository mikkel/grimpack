// A shallow double-sided relief for each new subject. These are single-view
// carvings, never substituted for the fully rigged, free-turning knight.
// Nanoodle cuts each mesh on a common 256 x 240 x 256 grid. Pose those cuts
// in depth around the joints and project the warning lights through the same
// camera. A swipe / death / glint never has to guess where the face went.
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {cutter,geometry} from './carving.mjs';
import {pose,stature} from '../../ashglass/rig.mjs';
import {makeRenderer} from '../../ashglass/relief.mjs';
import {order,silhouette} from './casting.mjs';

const [from='runs/ashglass/company',to='assets/ashglass']=process.argv.slice(2);
mkdirSync(to,{recursive:true});
const {cut,encode,palette}=cutter(to);
const cell=192,cols=16,rows=8,width=cols*cell,height=rows*cell;
const canvas=Buffer.alloc(width*height*4), render=makeRenderer(cell,3);
const programs={},proofs=[],play=[];
for(const [index,id] of order.entries()){
  const {mesh,points}=geometry(id,await silhouette(from,id));
  const cells=cut(mesh);
  proofs.push(cells);play.push(cut(mesh,1));
  const actor=index<7,frames=actor?16:1,row=actor?index:7,slot=actor?0:index-7;
  const scale=stature(id);
  const entry=programs[id]={row,col:slot};
  if(actor){entry.points=[];entry.pins=points}
  for(let f=0;f<frames;f++){
    const [p,anchors]=pose(id,cells,points,f);
    const pixels=Buffer.from(render({frames:[p],palette,factor:2},{pitch:0,yaw:0,scale}));
    if(actor)entry.points.push(anchors.flatMap(([x,y])=>[x,-y*1.05].map(v=>Math.round(v*scale/2))));
    let visible=0;
    for(let j=0;j<cell;j++){
      const dest=((row*cell+j)*width+(slot+f)*cell)*4;
      const src=j*cell*4;
      for(let i=0;i<cell;i++)if(pixels[src+4*i+3]){
        assert(i>1&&i<cell-2&&j>1&&j<cell-2,'Crop at '+[id,f,i,j]);
        visible++;
      }
      pixels.copy(canvas,dest,src,src+4*cell);
    }
    assert(visible>700);
  }
  console.log(id,cells.length/5,'samples',frames,'poses',entry.points?.[0]||'');
}
writeFileSync(to+'/company.agz',encode(proofs));
writeFileSync(to+'/company-play.agz',encode(play,1));
writeFileSync(to+'/anchors.json',JSON.stringify(programs)+'\n');
await sharp(canvas,{raw:{width,height,channels:4}}).webp({lossless:true,effort:6}).toFile(to+'/company.webp');
