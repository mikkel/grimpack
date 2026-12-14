import {moment,turns} from './sequence.mjs';
import {scenes} from './moments.mjs?v=25.1.1';

const film=document.querySelector('video');
const inspect=document.querySelector('#inspect'),fight=document.querySelector('#fight');
const links=[...document.querySelectorAll('nav a')];
const title=document.querySelector('#subject'),legend=document.querySelector('#legend');
const figures={knight:'The grave-knight',bell:'The Grave Bell',hand:'The Grasp',vesper:'Vesper'};
const still=matchMedia('(prefers-reduced-motion: reduce)');
let shown='',last;
function sync(){
  const m=moment(film.currentTime);
  if(m.inspect!==last){
    last=m.inspect;
    inspect.href=m.inspect;
    fight.href=m.fight;
  }
  const mark=m.subject+'-'+m.scene+'-'+m.pose;
  if(shown===mark)return;
  shown=mark;
  const scene=scenes.find(s=>s.id===m.scene);
  title.textContent=m.pose?figures[m.subject]:scene.title;
  legend.textContent=scene.setting;
  document.querySelector('.compare').href='fights.html#'+m.scene;
  for(const a of links){
    if(a.hash==='#'+m.subject)a.setAttribute('aria-current','true');
    else a.removeAttribute('aria-current');
  }
}
function stopOn(id){
  const shot=turns.find(s=>s.id===id);
  if(!shot)return false;
  film.pause();
  const peak=id==='vesper'?.86:.63;
  film.currentTime=(shot.start+2*Math.floor(shot.count*peak)+.3)/60;
  sync();
  return true;
}
for(const a of links)a.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(stopOn(a.hash.slice(1)))history.replaceState(null,'',a.hash);
});
for(const link of [inspect,fight]){
  link.addEventListener('pointerdown',()=>{film.pause();sync()});
  link.addEventListener('click',()=>{film.pause();sync()});
}
let next;
function frame(){
  sync();
  if(!film.paused&&!film.ended)next=requestAnimationFrame(frame);
}
film.addEventListener('playing',()=>{
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  cancelAnimationFrame(next);frame();
});
for(const event of ['seeked','pause','ended','timeupdate'])film.addEventListener(event,sync);
window.addEventListener('hashchange',()=>stopOn(location.hash.slice(1)));
still.addEventListener('change',()=>{if(still.matches)film.pause()});
function start(){
  if(stopOn(location.hash.slice(1)))return;
  if(still.matches){stopOn('knight');return}
  sync();film.play().catch(()=>{});
}
if(film.readyState)start();
else film.addEventListener('loadedmetadata',start,{once:true});
