// Free offline production pass. The purchased models and scenery are inputs.
// Keep each run in a new folder, including Nanoodle's native outputs.
import assert from 'node:assert/strict';
import {copyFileSync,existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {join,delimiter} from 'node:path';
import {homedir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../..',import.meta.url)));
const env = {...process.env};
delete env.NANOGPT_API_KEY;
const pathToMedia=join(homedir(),'.local','share','grimpack-ashglass','bin');
if(existsSync(pathToMedia)) env.PATH=pathToMedia+delimiter+env.PATH;
for(const name of ['ffmpeg','ffprobe']) {
  try {execFileSync(name,['-version'],{env,stdio:'ignore'})}
  catch {throw Error('Install '+name+' on PATH for the local video passes. See docs/ASHGLASS.md.')}
}
const run=(script,...args)=>execFileSync(process.execPath,['tools/ashglass/'+script+'.mjs',...args],{env,stdio:'inherit'});
const source='runs/ashglass/black', input='assets/ashglass';
mkdirSync(source,{recursive:true});
const root=mkdtempSync(join('runs/ashglass','local-')), out=join(root,'exports');
mkdirSync(out);
console.log('Working in',root);
const full=process.argv.includes('--from-sources');
for(const name of ['enamel.png','west.webp','choir.webp','vale.webp'])copyFileSync(join(input,name),join(out,name));
const local=new Set(['comment','mupload','upload','slice-3d','sprite-stack-render','render3d','vframes']);
function graph(name,dir,field,model,...steps) {
  const file='graphs/ashglass/'+name+'.noodle-graph.json';
  const graph=JSON.parse(readFileSync(file));
  for(const node of graph.nodes) assert.ok(local.has(node.type),'Unexpected node in local run: '+node.type);
  const dest=join(root,dir);
  mkdirSync(dest);
  console.log(name,model);
  const json=execFileSync(process.execPath,[
    'node_modules/nanoodle/bin/nanoodle.mjs','run',file,'--out',dest,'--timeout','600000','--json',
    '--input',field+'.model=@'+join(out,model+'.glb'),...steps.flatMap(step=>['--save-step',step])
  ],{env,stdio:['ignore','pipe','inherit'],encoding:'utf8'});
  writeFileSync(join(dest,'report.json'),json,{mode:0o600});
  const result=JSON.parse(json);
  assert.ok(!result.errors?.length, 'Graph returned errors');
  assert.equal(result.costUsd,0);
}
for(const [name,original] of [['knight','cast/Knight'],['vesper','cast/Vesper'],['bell','bell/Bell'],['witness','cast/Witness']]){
  const file=join(out,name+'.glb');
  if(full) run('glaze',join(source,original+'.glb'),join(source,name+'-lights'),file);
  else copyFileSync(join(input,name+'.glb'),file);
}
if(full){
  run('scenery',source,out);
  run('sound',join(source,'stage'),out);
}
run('divide',join(out,'bell.glb'),join(out,'marked-bell.glb'));
graph('05-procession','cut-knight','actor','knight','rest','walk','idle');
for(const model of ['bell','vesper','witness'])graph('06-reliquary','cut-'+model,'actor',model,'layers');
run('plates',root,out);
run('sections',join(root,'cut-knight/step-walk.png'),out);
run('proofs',out);
run('atlas',out);
graph('07-camera','camera','form','marked-bell','closed','parted');
run('turns',join(root,'camera'),out);
run('board',out);
if(full){
  const company='runs/ashglass/company';
  run('company',company,out);
  run('grasp',company,out);
  run('fingers',out);
  run('choir',out);
  run('pools',company,out);
  run('reliques',out);
  run('pressure',out);
  run('water',out);
}
console.log('Complete. Local game and study exports in',out);
