// One portable art reference. Use the actual gallery models and fonts so a
// change of approved palette or pose also changes the printed specimen.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {makeRenderer,readPlates} from '../../ashglass/relief.mjs';

const dir=resolve(process.argv[2] || 'assets/ashglass');
const fonts=fileURLToPath(new URL('../../assets/fonts/',import.meta.url));
const encode=(file,type='image/webp')=>'data:'+type+';base64,'+readFileSync(file).toString('base64');
const still=name=>encode(join(dir,name+'.webp'));
const face=(font,name)=>'@font-face{font-family:'+font+';src:url('+encode(join(fonts,name+'-700.woff2'),'font/woff2')+') format("woff2");font-weight:700}';
const model=id=>readPlates(gunzipSync(readFileSync(join(dir,id+'-fine.agz'))));
const knight=model('knight'), ghost=model('witness');
const draw=makeRenderer(512,2);
function pose(sheet,yaw,k,spirit=false){
  const pixels=draw(sheet,{yaw,open:k,hero:!spirit,scale:spirit?1.56:2*(1-.20*k),pitch:spirit?3:5+4*k});
  const data=PNG.sync.write({width:512,height:512,data:Buffer.from(pixels)});
  return 'data:image/png;base64,'+data.toString('base64');
}
const lamps=[
  ['knight','west','Grave-knight','Seal the visor. Leave the iron ribs exposed.'],
  ['bell','vale','Grave Bell','Hang the mouth inside a cage of bone.'],
  ['vesper','choir','Vesper','Repeat the mask along the wet hem.']
];
const html=`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Ashglass · Art sheet</title>
<style>
${face('Title','cinzel-decorative')}${face('Cap','cinzel')}${face('Type','source-sans-3')}
*{box-sizing:border-box;margin:0}
body{font:normal 28px/1.35 Georgia,serif;color:#dcd8cc;
background:radial-gradient(ellipse at 52% 27%,#171c21,#090c10 70%,#060709);padding:0 72px;height:1620px}
header,section,aside,footer{display:flex}
header{height:218px;align-items:center;justify-content:space-between;position:relative}
h1,h2,h3{font:700 47px/1.3 Cap;letter-spacing:-.025em;color:#efebdf}
h1{font:700 121px/1.35 Title;letter-spacing:-.066em;
  background:linear-gradient(175deg,#f6f3e9 20%,#d1ccc0 50%,#8c7b6b 85%);
  background-clip:text;color:transparent;padding:12px 10px 0 0}
header div{text-align:right}
strong,b,footer,label{font:700 21px/1.3 Type;text-transform:uppercase;letter-spacing:.20em;color:#c3aa8b}
h2{font-size:55px;margin-top:6px}
header:after{content:"";position:absolute;width:28%;height:1px;background:#b4987366;left:36%;top:50%}
header:before{content:"";position:absolute;background:#c7b396;transform:rotate(45deg);width:12px;height:12px;left:calc(50% - 6px);top:calc(50% - 6px)}
section{height:859px;border-block:1px solid #b29b7a88}
article{position:relative;overflow:hidden;flex:1;background-size:cover;background-position:center;border-left:1px solid #ad98765e;text-align:center}
article:last-child{border-right:1px solid #ad98765e}
article:before,article:after{position:absolute;inset:0;content:"";pointer-events:none}
article:before{background:radial-gradient(ellipse at center,transparent 30%,#02050a82 90%),linear-gradient(0deg,#08090b 1%,transparent 35%)}
article:after{border:1px solid #debe861e;inset:12px}
article img{position:absolute;left:50%;top:42.6%;width:auto;height:138%;transform:translate(-50%,-50%);image-rendering:pixelated;filter:drop-shadow(4px 8px 6px #05070bba)}
article:nth-child(2) img{height:132%;top:43.6%}
article:nth-child(3){background-position:57% center}
article:nth-child(3) img{height:124%;top:45.3%}
article i{position:absolute;left:23%;width:54%;height:42px;top:74%;background:radial-gradient(ellipse,#05070bec,transparent 70%)}
article p{position:absolute;bottom:0;width:100%;height:192px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;
background:linear-gradient(transparent,#07090dfc 55%);font-size:25px;color:#cdc8bc}
article p span{font:700 47px/1.1 Cap;color:#f4eede}
aside{height:443px;align-items:center}
.inks{width:830px;padding-right:62px}
.inks section{display:grid;grid-template-columns:184px repeat(6,1fr);height:auto;gap:5px;border:0;margin-top:24px}
em{height:36px;display:block}
label{align-self:center;color:#d1cfc8;font-size:18px;letter-spacing:.15em}
b{display:block;color:#c4ab8a}
.sequence{border-left:1px solid #aa9b7954;padding-left:66px;flex:1}
.sequence div{display:flex;align-items:center;justify-content:space-around;height:266px;margin-top:13px}
figure{width:23%;height:100%;position:relative}
figure img{position:absolute;left:50%;top:50%;height:170%;width:auto;transform:translate(-50%,-50%);image-rendering:pixelated}
.sequence p{font-size:24px;text-align:center;color:#d3cfc6}
footer{height:100px;align-items:center;justify-content:space-between;border-top:1px solid #a5896b66;font-size:18px;color:#ae9f90}
</style>
<header><h1>Ashglass</h1><div><strong>Grimpack &nbsp; / &nbsp; Art direction</strong><h2>The Drowned Nave</h2></div></header>
<section>
${lamps.map(([name,place,title,rule])=>`<article style="background-image:url(${still(place)})"><i></i>
  <img src="${still(name)}"><p><span>${title}</span>${rule}</p></article>`).join('')}
</section>
<aside><div class="inks"><b>Enamel in cold light</b><section>
${['Soot','Iron','Oxblood','Tarnish','Bone','Verdigris'].map((name,i)=>'<label>'+name+'</label>'+
  Array.from({length:6},(_,j)=>'<em style="background:#'+Buffer.from(knight.palette.subarray(18*i+j*3,18*i+j*3+3)).toString('hex')+'"></em>').join('')).join('')}
</section></div>
<div class="sequence"><b>The toll &nbsp; / &nbsp; Four moments</b>
<div>${[[54,0],[54,.39],[54,1],[135,1]].map(([yaw,k])=>`<figure>
  ${k?'<img style="opacity:'+k+'" src="'+pose(ghost,68,0,true)+'">':''}
  <img src="${pose(knight,yaw,k)}"></figure>`).join('')}</div>
<p>The iron turns. The shroud keeps facing you.</p></div></aside>
<footer><span>Cold stone &nbsp; · &nbsp; Worn iron &nbsp; · &nbsp; Waterlogged cloth</span><span>Nanoodle &nbsp; / &nbsp; 120 cuts in play &nbsp; · &nbsp; 240 in close-up</span></footer>
</html>`;
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:2160,height:1620}});
  await page.setContent(html);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,im=>im.decode()))});
  await page.screenshot({path:join(dir,'art-sheet.png')});
}finally{await browser.close()}
