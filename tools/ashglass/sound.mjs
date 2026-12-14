// The new bell starts at 3.211 s. The beat, not the file's leading silence,
// needs to coincide with the first visible movement.
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const [source='runs/ashglass/black/stage',out='assets/ashglass']=process.argv.slice(2);
function sound(from,to,start,filter){
  execFileSync('ffmpeg',['-loglevel','error','-y','-ss',String(start),'-i',join(source,from+'.mp3'),
    '-af',filter,'-c:a','libmp3lame','-b:a','160k','-map_metadata','-1',join(out,to+'.mp3')]);
}
sound('Afterbell','toll',3.185,'atrim=duration=16,afade=t=in:d=0.015,afade=t=out:st=12:d=4,volume=-4dB');
sound('Underwater','nave',0,'atrim=duration=20,afade=t=in:d=1.4,afade=t=out:st=16:d=4,volume=-2dB');
