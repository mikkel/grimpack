// Copy vetted site files to a new directory. The copy never depends on symlinks
// to a live workspace, a Nanoodle credential or an active generation process.
import {copyFileSync,readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {siteFiles} from './serve.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const source=fileURLToPath(new URL('../..',import.meta.url));
if(!process.argv[2])throw Error('Specify a new directory outside the game.');
const dest=resolve(process.argv[2]);
assert(!dest.startsWith(source) && !existsSync(dest),'Choose a fresh directory outside the source tree');
const files=siteFiles(source);
const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:source,encoding:'utf8'}).split('\0'));
mkdirSync(dest,{mode:0o700,recursive:true});
let n=0;
for(const [route,from] of files){
  const rel=route.slice(1);
  if (!tracked.has(rel) && !/^(ashglass\/|assets\/ashglass\/|graphs\/ashglass\/|docs\/ASHGLASS\.md$)/.test(rel))continue;
  const to=join(dest,rel);
  mkdirSync(dirname(to),{recursive:true});
  copyFileSync(from,to);
  n++;
}
for(const file of ['index.html','ashglass/index.html','assets/ashglass/knight.agz','docs/ASHGLASS.md'])
  assert(existsSync(join(dest,file)),'Missing '+file);
if(process.argv[3]){
  const archive='ashglass/ashglass-studio.zip';
  copyFileSync(process.argv[3],join(dest,archive));
  const file=join(dest,'ashglass/index.html');
  writeFileSync(file,readFileSync(file,'utf8').replace('<!-- Optional studio archive -->',
    '<a download href="ashglass-studio.zip">Studio archive · all 20 graphs <small>ZIP</small><svg><use href="#save"/></svg></a>'));
}
console.log('Staged',n,'files in',dest);
