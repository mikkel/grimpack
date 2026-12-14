import {scenes} from '../../ashglass/moments.mjs';
import sharp from 'sharp';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../..',import.meta.url));
const out=resolve(root,'assets/ashglass/fights');
for(const scene of scenes)for(const version of ['current','proposed']){
  const frame=tick=>sharp(resolve(root,'runs/ashglass/fights',scene.id+'-'+version,tick+'.png'));
  const prefix=out+'/'+scene.id+(version==='current'?'-current':'')+'-';
  await frame(scene.poster).resize({width:960}).webp({quality:92}).toFile(prefix+'poster.webp');
  for(const [tick,,x,y] of scene.moments)
    await frame(tick).extract({left:Math.round(x*1.25-111),top:Math.round(y*1.25-68),width:222,height:136})
      .resize(172,104).webp({quality:94}).toFile(prefix+tick+'.webp');
}
