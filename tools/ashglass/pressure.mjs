// Registered strike poses. Work from the Nanoodle surfaces again so that a
// newly exposed cut has actual enamel and depth. No warping of the portraits.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {readPlates,makeRenderer} from '../../ashglass/relief.mjs';

const dir=process.argv[2]||'assets/ashglass';
const model={};
for(const key of ['knight','vesper','witness','bell'])
  model[key]=readPlates(gunzipSync(readFileSync(dir+'/'+key+'-fine.agz')));
const cell=192, n=12, height=cell*5, width=cell*n;
const atlas=Buffer.alloc(width*height*4), render=makeRenderer(cell,3);
function pieces(plate,keep){
  const src=plate.frames[0], cells=Buffer.alloc(src.length);
  let i=0;
  for(let j=0;j<src.length;j+=5)if(keep(src[j+4])) {
    src.copy(cells,i,j,j+5); i+=5;
  }
  assert(i>0);
  return {...plate,frames:[cells.subarray(0,i)]};
}
function place(row,col,plate,options) {
  const pixels=Buffer.from(render(plate,{pitch:10,...options}));
  let opaque=0;
  for(let i=0;i<cell;i++){
    const offset=cell*4*i;
    for(let j=0;j<cell;j++)if(pixels[offset+4*j+3]){
      assert(i>0&&i<cell-1&&j>0&&j<cell-1,'Crop at '+[row,col,i,j]); opaque++;
    }
    pixels.copy(atlas,((row*cell+i)*width+col*cell)*4,offset,offset+cell*4);
  }
  assert(opaque>50);
}
for(let i=0;i<n;i++){
  const k=i/(n-1);
  // Make space for the inner shroud. The front of the helm barely moves.
  for(let side=0;side<2;side++)place(side,i,model.knight,{
    hero:true,scale:1.2,yaw:side?67:9,open:k*.76,
    arrange(part,j){part.u*=[.35,.65,.86,1,1,1,1,.93,.64,.26][j]; part.v*=.68}
  });
  place(2,i,model.bell,{bell:true,scale:1.01,yaw:102+11*k,open:.94*k});
  // Keep the face upstage, suspended above the alternating folds.
  place(3,i,model.vesper,{
    yaw:90,scale:1.145,open:.64*k,
    arrange(part,j){
      part.u*=[.63,.62,.65,.7,.75,.81,.74,.51,0,0][j];
      part.v=k*(j-1)*2.25;
      if(j>=8){part.s=1;part.c=0;part.w=0;part.v=17*k}
    }
  });
}
for(let i=0;i<10;i++)place(4,i,pieces(model.vesper,j=>i===j),{yaw:90,scale:1.145});
place(4,10,model.witness,{yaw:68,scale:1.28,pitch:4});
place(4,11,pieces(model.bell,i=>i===1||i===2||i===3),{bell:true,yaw:102,scale:1.28,pitch:6});
await sharp(atlas,{raw:{width,height,channels:4}}).webp({lossless:true,effort:6}).toFile(dir+'/pressure.webp');
