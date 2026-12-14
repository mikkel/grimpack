import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const [dir='runs/ashglass/black/camera',out='assets/ashglass']=process.argv.slice(2);
const report=JSON.parse(readFileSync(join(dir,'report.json')));
// Keep each pair in the same cell. A single scrubber can inspect either turn
// at exactly 15 degree steps without depending on the browser's video seek.
for(const part of ['Closed','Parted']){
  assert.equal(report.frameFiles[part].length,24);
  const cells=[],size=336;
  for(let i=0;i<24;i++){
    const file=report.frameFiles[part][i].split('/').pop();
    const input=await sharp(join(dir,file)).resize(size,size).png().toBuffer();
    cells.push({input,left:i%6*size,top:Math.floor(i/6)*size});
  }
  await sharp({create:{width:size*6,height:size*4,channels:3,background:'#f2f3f5'}})
    .composite(cells).webp({quality:93}).toFile(join(out,part.toLowerCase()+'.webp'));
}
