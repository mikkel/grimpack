// Bake gameplay from the exact sheets and depth test used by the reliquary.
// One WebP, 12 columns, 160 px cells. Keep the origin fixed through every pose.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import sharp from 'sharp';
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

// Crop around the perspective axis of the flooded nave. There is no base.
const width=1080;
const background=await sharp(dir+'/west.webp').resize(1920,1080).extract({left:378,top:0,width,height:width}).png().toBuffer();
const knight=await sharp(dir+'/knight.webp').extract({left:166,top:118,width:180,height:276})
  .resize(540,828,{kernel:'nearest'}).png().toBuffer();
const shadow=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="504" height="80">
<defs><radialGradient id="r"><stop offset="12%" stop-color="#060507"/><stop offset="100%" stop-color="#080715" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="252" cy="40" rx="252" ry="40" fill="url(#r)"/></svg>`)).png().toBuffer();
await sharp(background).composite([{input:shadow,left:330,top:867},{input:knight,left:312,top:116}])
  .webp({quality:96,effort:5}).toFile(dir+'/cover.webp');
