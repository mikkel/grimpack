// Build the pack portraits from the actual resting frames the player can
// place. Keep an exact copy of the second hand's pointing silhouette too.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const [dir='assets/ashglass',hint='assets/spr/spr-packhand.webp']=process.argv.slice(2);
const atlas=JSON.parse(readFileSync(dir+'/anchors.json','utf8'));
for(const [i,id] of ['spire','bell','pyre','frost','gallows','font'].entries()){
  const bell=id==='bell',cell=bell?160:192;
  const sprite=await sharp(dir+'/'+(bell?'vigil':'company')+'.webp')
    .extract({left:bell?0:atlas[id].col*cell,top:bell?11*cell:atlas[id].row*cell,width:cell,height:cell})
    .resize(384,384,{kernel:'nearest'}).png().toBuffer();
  const mask=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384">
    <defs><radialGradient id="fog"><stop stop-color="#a3bbc5" stop-opacity=".28"/>
    <stop offset=".64" stop-color="#19252e" stop-opacity=".24"/><stop offset="1" stop-color="#060609" stop-opacity=".94"/></radialGradient>
    <radialGradient id="root"><stop stop-color="#020308"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient></defs>
    <rect width="384" height="384" fill="url(#fog)"/><ellipse fill="url(#root)" cx="192" cy="302" rx="173" ry="52"/></svg>`);
  await sharp(dir+'/pools.webp').extract({left:i%3*1152+159,top:Math.floor(i/3)*768,width:768,height:768})
    .resize(384,384).modulate({brightness:.73}).composite([{input:mask},{input:sprite}])
    .webp({quality:94,effort:6}).toFile(dir+'/card-'+id+'.webp');
}
const {data,info:{width,height}}=await sharp(hint).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const palette=await sharp(dir+'/enamel.png').removeAlpha().resize(6,6,{kernel:'nearest'}).raw().toBuffer();
const result=Buffer.alloc(data.length);
const at=[0,1,2,6,7,8,9,10,11];
for(let p=0;p<data.length;p+=4){
  if(!data[p+3])continue;
  const intensity=data[p]*.34+data[p+1]*.51+data[p+2]*.15;
  const red=data[p]-data[p+1],x=(p/4%width)/width;
  const step=at[Math.max(0,Math.min(8,Math.floor((intensity+(x>.24?8:0))/27.7)))];
  const n=red>60&&x>.43&&intensity<144?12+Math.floor(intensity/30):step;
  result.set(palette.subarray(n*3,n*3+3),p);
  result[p+3]=data[p+3];
}
await sharp(result,{raw:{width,height,channels:4}}).webp({lossless:true,effort:6}).toFile(dir+'/packhand.webp');
const restored=await sharp(dir+'/packhand.webp').ensureAlpha().raw().toBuffer();
for(let i=3;i<data.length;i+=4)assert.equal(restored[i],data[i]);
console.log('Six matching tower portraits and the original pointing hand in enamel.');
await sharp(dir+'/company.webp').extract({left:56,top:6*192+11,width:80,height:80})
  .resize(160,160,{kernel:'nearest'}).webp({lossless:true}).toFile(dir+'/abbot-icon.webp');
