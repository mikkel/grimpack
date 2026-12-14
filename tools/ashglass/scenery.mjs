// Export selected plates. The three spaces share dark ground and a clear
// reserve around the actor. The water and figures remain separate at runtime.
import sharp from 'sharp';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const [source='runs/ashglass/black',out='assets/ashglass']=process.argv.slice(2);
mkdirSync(out,{recursive:true});
async function web(file,name,width,quality=91){
  await sharp(join(source,file)).resize({width,withoutEnlargement:true}).webp({quality,effort:5})
    .toFile(join(out,name+'.webp'));
}
await web('plates/The_wet_nave_A.webp','west',1920);
await web('plates/The_watchers_B.png','choir',1920);
await web('plates/The_red_crossing_B.png','vale',1920);
await web('plates/Veiled_in_the_apse_B.png','apse',1650);
await web('stage/Ledger.webp','transept',1200);
await web('studies/Grave_watch_A.png','study',620);
await web('knight-lights/step-c60.png','proof',620);
await web('knight-lights/Paint60.png','paint',620);
await web('bell-lights/Paint120.png','bell-paint',520);
await web('vesper-lights/Paint60.png','vesper-paint',520);
await web('witness-lights/Paint60.png','witness-paint',520);
