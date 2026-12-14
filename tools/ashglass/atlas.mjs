// Bake gameplay from the exact sheets and depth test used by the reliquary.
// One WebP, 12 columns, 160 px cells. Keep the origin fixed through every pose.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {chromium} from 'playwright';
import {createPortrait,paintThreshold} from '../../ashglass/pilgrim.mjs';
import {readPlates,makeRenderer} from '../../ashglass/relief.mjs';
const dir=process.argv[2] || 'assets/ashglass';
const plates={};
for (const name of ['walk','idle','knight','bell','vesper']) {
  plates[name]=readPlates(gunzipSync(readFileSync(dir+'/'+name+'.agz')));
}
const size=160,cols=12,rows=12;
const raw={width:size,height:size,channels:4}, atlas={...raw,width:cols*size,height:rows*size};
const data=Buffer.alloc(atlas.width*atlas.height*4), draw=makeRenderer(size,3);
function cell(row,col,source,options) {
  const pixels=Buffer.from(draw(plates[source],{
    pitch:10,hero:!['bell','vesper'].includes(source),bell:source==='bell',scale:1,...options
  }));
  for(let y=0;y<size;y++){
    const off=(row*size+y)*atlas.width*4+col*size*4;
    const p=y*size*4;
    if(y<2||y>=size-2) assert(!pixels.subarray(p,p+size*4).some(v=>v),'Vertical crop, row '+row);
    assert(!(pixels[p+3]||pixels[p+size*4-1]),'Horizontal crop, row '+row);
    pixels.copy(data,off,p,p+size*4);
  }
}
for(let frame=0;frame<12;frame++){
  for(let dir=0;dir<8;dir++)cell(dir,frame,'walk',{yaw:dir*45-52,frame});
  for(let side=0;side<2;side++)cell(8+side,frame,'idle',{yaw:side?67:9,frame});
}
for(let f=0;f<6;f++){
  const u=f/5;
  // Keep the boots and the mask inside the combat ring at maximum separation.
  for(let side=0;side<2;side++)cell(10,side*6+f,'knight',{yaw:side?67:9,open:.14*u,scale:1-.065*u});
  cell(11,f,'bell',{yaw:102,open:.24*u,scale:.98-.06*u});
  cell(11,6+f,'vesper',{yaw:90,open:.09*u,scale:.96-.045*u});
}
await sharp(data,{raw:atlas}).webp({lossless:true,effort:6}).toFile(dir+'/vigil.webp');


// Capture the first live frame, including its reflection. This is also
// the whole title image when a visitor has enabled data saving.
const idle=readPlates(gunzipSync(readFileSync(dir+'/idle-fine.agz')));
const pixels=makeRenderer(464,1)(idle,createPortrait()(idle));
const body=await sharp(Buffer.from(pixels),{raw:{width:464,height:464,channels:4}}).png().toBuffer();
const browser=await chromium.launch({args:['--disable-gpu']});
try{
  const page=await browser.newPage();
  const scene=await page.evaluateHandle(async ({actor,room})=>{
    const load=async src=>{
      const image=new Image();
      image.src=src;
      await image.decode();
      return image;
    };
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1080;
    return {brush:canvas.getContext('2d',{alpha:false}),body:await load(actor),room:await load(room),t:0};
  },{
    actor:'data:image/png;base64,'+body.toString('base64'),
    room:'data:image/webp;base64,'+readFileSync(dir+'/west.webp').toString('base64')
  });
  await page.evaluate(paintThreshold,scene);
  const image=await page.evaluate(({brush})=>brush.canvas.toDataURL().split(',')[1],scene);
  await sharp(Buffer.from(image,'base64')).webp({quality:92,effort:5}).toFile(dir+'/cover.webp');
}finally{await browser.close()}
