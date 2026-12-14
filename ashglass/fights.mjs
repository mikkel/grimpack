import {scenes} from './moments.mjs?v=25.1.0';

const $=selector=>document.querySelector(selector);
const field=$('#toggle'), track=$('#position'), quiet=matchMedia('(prefers-reduced-motion: reduce)');
const root='../assets/ashglass/fights/';
const master=$('#clip'), other=master.cloneNode(false);
other.id='earlier'; other.hidden=true; field.append(other);
const clips={proposed:master,current:other};
const frameCount=n=>String(n).padStart(3,'0');
const seconds=n=>(n/60).toFixed(2)+' s';
const paths=['mp4','webm'];
if (!master.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'))paths.reverse();
$('#all-fights').href=root+'ashglass-fights.'+paths[0]+'?v=25.1.0';
const views=[...document.querySelectorAll('nav a')];
const speeds=[1,.5,.25];
let scene, version=new URLSearchParams(location.search).get('cut')==='a'?'current':'proposed';
let index=0, frame=0, clip=clips[version];
master.hidden=clip!==master;other.hidden=clip!==other;
let sound=false, speed=0, playing=!quiet.matches, timer=0, animation=0, revision=0;
const source=(id,key,ext=paths[0])=>root+id+'-'+key+'.'+ext+'?v=25.1.0';
const still=(key,part)=>root+scene.id+(key==='current'?'-current':'')+'-'+part+'.webp?v=25.1.0';
const current=()=>!document.hidden && playing;

function controls() {
  const live=current();
  $('#playback use').setAttribute('href',live?'#pause':'#play');
  $('#playback').setAttribute('aria-label',live?'Pause':'Play');
  $('#sound').setAttribute('aria-pressed',String(sound));
  $('#sound use').setAttribute('href',sound?'#hear':'#mute');
  $('#sound span').textContent=sound?'Sound on':'Sound off';
  $('#speed').textContent=['1×','½×','¼×'][speed];
  $('#speed').setAttribute('aria-label','Speed '+speeds[speed]+' times. Change playback speed');
  for(const key of Object.keys(clips))$('#'+key).setAttribute('aria-pressed',String(key===version));
  $('.try').href='../?art=ashglass&fight='+scene.id+'&impact='+(version==='proposed'?1:0);
  $('.try').title='Take control · '+scene.title+' · '+version;
  $('#layers').href='../?art=ashglass&fight='+scene.id+'&impact=1&layers=1';
  $('#movie').href=source(scene.id,version,'mp4');
  $('#direct').href=$('#movie').href;
}
function showFrame(n,force=false) {
  n=Math.max(0,Math.min(scene.length-1,Math.floor(n)));
  if(n===frame&&!force)return;
  frame=n;
  track.value=n;
  track.setAttribute('aria-valuetext','Frame '+(frame+1)+' of '+scene.length);
  $('.scrubber').style.setProperty('--progress',n/(scene.length-1)*100+'%');
  $('#count').textContent=frameCount(n+1);
  $('#previous').disabled=!playing&&n===0;
  $('#forward').disabled=!playing&&n===scene.length-1;
  for(const el of $('#moments').children)el.setAttribute('aria-pressed',String(!playing&&n===Number(el.dataset.frame)));
}
function clock(){
  if(!current())return;
  if(clip.readyState>=2&&!clip.seeking)showFrame(clip.currentTime*60+.0001);
  animation=requestAnimationFrame(clock);
}
function waiting(on){
  clearTimeout(timer);
  $('#loading').hidden=true;
  if(on)timer=setTimeout(()=>{$('#loading').hidden=false},340);
}
let confirmSeek;
function place(el,n) {
  clearTimeout(confirmSeek);
  if(el.readyState<1){el.dataset.pending=String(n);return}
  delete el.dataset.pending;
  // A hidden WebKit decoder can finish seeking the *previous* version
  // just after a switch. Check the visible paused frame after it settles.
  // New input cancels this request, including a change of scene.
  const at=(n+.24)/60,selected=scene;
  el.currentTime=at;
  let remaining=6;
  function verify(){
    if(playing||el!==clip||selected!==scene||n!==frame||el.error)return;
    if(!el.seeking&&el.readyState>=1){
      if(Math.floor(el.currentTime*60)===n)return;
      el.currentTime=at;
    }
    if(--remaining)confirmSeek=setTimeout(verify,220);
  }
  if(!playing)confirmSeek=setTimeout(verify,100);
}
function run(){
  cancelAnimationFrame(animation);
  const id=++revision;
  controls();showFrame(frame,true);
  clip.muted=!sound;
  clip.playbackRate=speeds[speed];
  if(!current()){clip.pause();return}
  if(frame>=scene.length-1){showFrame(0);place(clip,0)}
  clip.play().catch(error=>{
    if(revision!==id||error.name==='AbortError'||error.name==='NotSupportedError')return;
    playing=false;controls();showFrame(frame,true);
  });
  animation=requestAnimationFrame(clock);
}
function pauseAt(n){
  playing=false;
  clip.pause();showFrame(n,true);
  place(clip,frame);run();
}
function edition(key){
  if(key===version)return;
  const at=frame;
  clip.muted=true;clip.pause();clip.hidden=true;
  version=key;clip=clips[key];
  for(const [i,el] of [...document.querySelectorAll('#moments img')].entries())el.src=still(key,scene.moments[i][0]);
  $('#error').hidden=true;
  clip.hidden=false;
  if(clip.readyState<2)waiting(true);
  if (!clip.src)load(clip,key);
  place(clip,at);
  run();
}
function load(el,key,fallback=false) {
  delete el.dataset.pending;
  el.dataset.alternate=fallback?'yes':'no';
  el.poster=still(key,'poster');
  el.src=source(scene.id,key,paths[Number(fallback)]);
  el.load();
}
for(const [key,el] of Object.entries(clips)){
  el.muted=true;el.playsInline=true;
  el.addEventListener('loadedmetadata',()=>{
    if(el.dataset.pending!=null) {
      const n=Number(el.dataset.pending);delete el.dataset.pending;place(el,n);
    }
    el.playbackRate=speeds[speed];
  });
  el.addEventListener('error',()=>{
    if (!el.hasAttribute('src'))return;
    if (el.dataset.alternate!=='yes') {
      load(el,key,true);
      if(el===clip){place(el,frame);run()}
      return;
    }
    if(el===clip){
      waiting(false);playing=false;controls();
      $('#error').hidden=false;
    }
  });
  for(const event of ['playing','canplay','seeked','loadeddata'])
    el.addEventListener(event,()=>{if(el===clip)waiting(false)});
  el.addEventListener('waiting',()=>{if(el===clip)waiting(true)});
  $('#'+key).addEventListener('click',()=>edition(key));
}
function select(){
  index=Math.max(0,scenes.findIndex(s=>location.hash==='#'+s.id));
  scene=scenes[index];
  for(const [i,link] of views.entries()) {
    if(i===index) link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  const next=scenes[(index+1)%scenes.length];
  $('#setting').textContent=scene.setting;
  $('#scene').textContent=scene.title;
  $('#line').textContent=scene.line;
  $('#direction').textContent=scene.direction;
  $('#more').href='#'+next.id;
  $('#more span').textContent=(index===scenes.length-1?'Back to ':'Next · ')+next.title;
  const [x,y,z]=scene.crop;
  field.style.setProperty('--crop','translate('+(50-x*z/9.6)+'%, '+(50-y*z/6.4)+'%) scale('+z+')');
  $('#moments').replaceChildren();$('.markers').replaceChildren();
  for(const [tick,label] of scene.moments){
    const n=tick-scene.first;
    const button=document.createElement('button'),image=document.createElement('img');
    button.dataset.frame=n;
    image.src=still(version,tick);image.alt='';
    const stamp=document.createElement('span');stamp.className='stamp';stamp.textContent=seconds(n);
    button.append(image,label,stamp);
    button.addEventListener('click',()=>{
      pauseAt(n);
      if(field.getBoundingClientRect().top<0)field.scrollIntoView({block:'center'});
    });
    $('#moments').append(button);
    const spot=document.createElement('i');spot.style.left=100*n/(scene.length-1)+'%';$('.markers').append(spot);
  }
  track.max=scene.length-1;
  $('#total').textContent=scene.length;
  $('#error').hidden=true;
  waiting(true);
  for(const el of Object.values(clips)){
    el.pause();el.muted=true;
    if(el!==clip){el.removeAttribute('src');el.load()}
  }
  load(clip,version);
  // Start still on the strongest readable pose when motion is reduced.
  const start=playing?0:scene.poster-scene.first;
  showFrame(start,true);
  if(start)place(clip,start);
  run();
}
function toggle(){playing=!playing;run()}
function step(delta){pauseAt(frame+delta)}
$('#playback').onclick=field.onclick=toggle;
$('#previous').onclick=()=>step(-1);
$('#forward').onclick=()=>step(1);
track.addEventListener('input',()=>pauseAt(track.valueAsNumber));
$('#speed').onclick=()=>{speed=(speed+1)%speeds.length;clip.playbackRate=speeds[speed];controls()};
$('#sound').onclick=()=>{sound=!sound;clip.muted=!sound;controls()};
$('#view').onclick=()=>{
  const full=field.classList.toggle('full');
  $('#view use').setAttribute('href',full?'#focus':'#expand');
  $('#view span').textContent=full?'Close-up':'Full arena';
};
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key.toLowerCase()==='a'||e.key.toLowerCase()==='b') {
    e.preventDefault();edition(e.key.toLowerCase()==='a'?'current':'proposed');
  }else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();step(e.key==='ArrowRight'?1:-1);
  }else if(e.code==='Space'&&!e.target.closest('button,a,input')){
    e.preventDefault();toggle();
  }
});
document.addEventListener('visibilitychange',run);
quiet.addEventListener('change',()=>{if(quiet.matches){playing=false;run()}});
window.addEventListener('hashchange',()=>{
  select();if($('header').getBoundingClientRect().top<0)window.scrollTo(0,0);
});
select();
