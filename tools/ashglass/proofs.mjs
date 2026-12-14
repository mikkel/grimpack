// Same slice renderer for the study's loading stills and portrait details.
import sharp from 'sharp';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {makeRenderer,readPlates} from '../../ashglass/relief.mjs';
const out=process.argv[2] || 'assets/ashglass';
const draw=makeRenderer(512,2);
for(const [name,yaw,top,width] of [['knight',54,126,116],['vesper',91,132,115],['bell',104,170,177],['witness',68,124,119]]){
  const sheet=readPlates(gunzipSync(readFileSync(out+'/'+name+'-fine.agz')));
  const pose=sharp(Buffer.from(draw(sheet,{yaw,pitch:5,scale:2,bell:name==='bell',hero:name==='knight'})),
    {raw:{width:512,height:512,channels:4}});
  await pose.clone().webp({lossless:true}).toFile(out+'/'+name+'.webp');
  await pose.clone().extract({left:256-width/2|0,top,width,height:width}).resize(142,142,{kernel:'nearest'})
    .webp({lossless:true}).toFile(out+'/'+name+'-icon.webp');
}
