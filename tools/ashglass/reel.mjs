// The short cut plays once at game speed, with no instructions over the
// fight. Join the last two views on the same moment to avoid a repeated hit.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {scenes} from '../../ashglass/moments.mjs';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../..',import.meta.url));
const input=[], filters=[];
const dir=resolve(root,'runs/ashglass/fights'), dest=resolve(root,'assets/ashglass/fights');
const join=2376;
const trace=id=>JSON.parse(readFileSync(resolve(dir,id+'-proposed','trace.json'))).log;
assert.deepEqual(trace('vesper').filter(r=>r[0]>=2364),trace('fall').filter(r=>r[0]<2388));
let length=0;
for(const [i,s] of scenes.entries()){
  const folder=resolve(dir,s.id+'-proposed');
  const start=s.id==='fall'?join-s.first:0;
  const end=s.id==='vesper'?join-s.first:s.length;
  const [x,y,z]=s.crop;
  const width=6*Math.round(1200/z/6),height=width*2/3;
  const crop=[width,height,Math.round(x*1.25-width/2),Math.round(y*1.25-height/2)].join(':');
  input.push('-framerate','60','-start_number',String(s.first),'-i',folder+'/%d.png',
    '-f','f32le','-ar','48000','-ac','2','-i',folder+'/audio.f32');
  const seconds=(end-start)/60;
  length+=seconds;
  const tail=i===3 ? .21 : .043;
  filters.push('['+(i*2)+':v]trim=start_frame='+start+':end_frame='+end+',setpts=PTS-STARTPTS,'+
    'crop='+crop+',scale=900:600:flags=lanczos,format=yuv420p[v'+i+']');
  filters.push('['+(i*2+1)+':a]atrim=start_sample='+start*800+':end_sample='+end*800+
    ',asetpts=PTS-STARTPTS,afade=in:d=0.025,afade=out:st='+(seconds-tail)+':d='+tail+'[a'+i+']');
}
filters.push('[v0][a0][v1][a1][v2][a2][v3][a3]concat=n=4:v=1:a=1[out][audio]');
filters.push('[out]fade=out:st='+(length-.245)+':d=0.24[picture]');
execFileSync('ffmpeg',['-loglevel','error','-y','-filter_complex_threads','4',...input,
  '-filter_complex',filters.join(';'),'-map','[picture]','-map','[audio]','-r','60','-threads','6',
  '-c:v','libx264','-preset','medium','-crf','19','-g','60','-c:a','aac','-b:a','160k',
  '-movflags','+faststart','-metadata','title=Ashglass · The weight of a blow',dest+'/ashglass-fights.mp4']);
console.log(length,'seconds at game speed');
