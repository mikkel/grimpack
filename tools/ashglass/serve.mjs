// Static preview. Only serve the game, the study and selected production
// files. Raw Nanoodle runs, dotfiles and the dependency tree stay private.
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {open,constants} from 'node:fs/promises';
import {readdirSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pipeline} from 'node:stream';

const types={
  html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',
  mjs:'text/javascript; charset=utf-8',json:'application/json',jpg:'image/jpeg',png:'image/png',
  webp:'image/webp',woff2:'font/woff2',mp3:'audio/mpeg',mp4:'video/mp4',webm:'video/webm',
  vtt:'text/vtt',md:'text/plain; charset=utf-8',txt:'text/plain; charset=utf-8',
  agz:'application/octet-stream',glb:'model/gltf-binary',zip:'application/zip'
};

export function siteFiles(root) {
  const paths=new Map();
  const directories=new Set(['assets','ashglass','road','hunt','strategy','compare','trailer','graphs/ashglass']);
  const single=new Set(['index.html','trailer.mp4','tools/bot.js','tools/tactician.js','tools/road/player.js',
    'assets/ashglass/anchors.json','docs/ASHGLASS.md','docs/ART.md','docs/SOUND.md','docs/run-reports/v23-mobile.json','LICENSE','ashglass/ashglass-studio.zip']);
  function collect(dir) {
    let entries=[];
    try{entries=readdirSync(join(root,dir),{withFileTypes:true})}catch(e){if(e.code!=='ENOENT')throw e}
    for(const entry of entries) {
      if(!/^[A-Za-z0-9][\w.-]*$/.test(entry.name))continue;
      const rel=dir?dir+'/'+entry.name:entry.name;
      if(entry.isDirectory()) {
        if(directories.has(rel)||['assets','graphs','docs','docs/run-reports','tools','tools/road'].includes(rel)||
          rel.startsWith('assets/'))collect(rel);
        continue;
      }
      if(!entry.isFile())continue;
      const suffix=extname(entry.name).slice(1);
      const selected=single.has(rel) || (dir==='docs/run-reports' && /^v22-(balance|plans|players|pilot)\.json$/.test(entry.name)) || (!dir && ['js','css'].includes(suffix)) ||
        (dir==='graphs/ashglass' && /^\d\d-[-a-z0-9]+\.noodle-graph\.json$/.test(entry.name)) ||
        ((directories.has(dir)&&dir!=='graphs/ashglass'||dir.startsWith('assets/')) &&
          Object.hasOwn(types,suffix) && !['zip','json'].includes(suffix));
      if(selected)paths.set('/'+rel,join(root,rel));
    }
  }
  collect('');
  return paths;
}

export function preview(root=process.cwd(),{playAtRoot=false}={}) {
  const files=siteFiles(root);
  return http.createServer(async(req,res)=>{
    const reject=code=>{res.writeHead(code,{'Content-Length':0});res.end()};
    if(!['GET','HEAD'].includes(req.method))return reject(405);
    let route;
    const path=req.url.split('?')[0];
    try{route=decodeURIComponent(path)}catch{return reject(400)}
    // This host is the Ashglass preview. Keep explicit game links (seeds,
    // replays, the original game) and normal development servers intact.
    if(route==='/play/'||playAtRoot && (route==='/'||route==='/index.html') && !req.url.includes('?')){
      res.writeHead(302,{Location:'/play'+req.url.slice(path.length),'Cache-Control':'no-store'});
      return res.end();
    }
    // A file-style URL keeps every relative game asset at its normal URL.
    if(route==='/play')route='/index.html';
    if(route.endsWith('/'))route+='index.html';
    if(!files.has(route)&&files.has(route+'/index.html')){
      res.writeHead(308,{Location:route+'/'+req.url.slice(path.length)});return res.end();
    }
    const file=files.get(route);
    if(!file)return reject(404);
    let fd;
    try{
      fd=await open(file,constants.O_RDONLY | constants.O_NOFOLLOW);
      const stat=await fd.stat();
      if(!stat.isFile())return reject(404);
      const tag='"'+stat.size+'-'+stat.mtimeMs+'"';
      res.setHeader('Content-Type',types[extname(file).slice(1)]||types.txt);
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Cache-Control',/\.(html|m?js|css)$/.test(file)?'no-store':'no-cache');
      res.setHeader('ETag',tag);
      res.setHeader('Accept-Ranges','bytes');
      if(req.headers['if-none-match']===tag){res.writeHead(304);return res.end()}
      let start=0,end=stat.size-1;
      const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
      if(m&&(m[1]||m[2])&&(!req.headers['if-range']||req.headers['if-range']===tag)){
        start=m[1]?Number(m[1]):Math.max(0,stat.size-Number(m[2]));
        if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
        if(start>end){res.setHeader('Content-Range','bytes */'+stat.size);return reject(416)}
        res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+stat.size);
      }
      res.setHeader('Content-Length',end-start+1);
      if(req.method==='HEAD'||!stat.size||res.destroyed)return res.end();
      const stream=fd.createReadStream({start,end});
      fd=null;
      pipeline(stream,res,()=>{});
    }catch{if(!res.headersSent)reject(404);else res.destroy()}
    finally{await fd?.close()}
  });
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const host=process.argv.includes('--tailscale') ?
    execFileSync('tailscale',['ip','-4'],{encoding:'utf8'}).trim():'127.0.0.1';
  if(host!=='127.0.0.1'&&!/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+$/.test(host))
    throw Error('Could not identify this device on Tailscale.');
  const server=preview(process.cwd(),{playAtRoot:process.argv.includes('--tailscale')});
  server.listen(+process.env.PORT||8412,host,()=>console.log('http://'+host+':'+server.address().port+'/ashglass/'));
}
