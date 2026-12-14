import {undertow} from './undertow.mjs';
import {makeRenderer,readPlates,vigilPose} from './relief.mjs?v=25.1.1';
// Only this display stand turns by itself. A walking knight in the
// campaign faces his path and the things he is fighting.
function procession(seconds) {
  const phase=seconds/4.6, a=phase*Math.PI*2;
  return 360*phase+13*Math.sin(a)+8*Math.sin(2*a);
}

const $=sel=>document.querySelector(sel);
const stage=$('.stage'),figure=$('#figure'), turn=$('#reset');
const sculpture=$('#sculpture').getContext('2d'), witness=$('#witness').getContext('2d');
const poster=$('#poster'), play=$('#walk'), hold=$('#open'), toll=$('#toll'), sound=$('#sound');
const cinema=$('#cinema'), film=$('#film');
const campaign=$('#floorView');
const combat=$('#in-combat');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const path='../assets/ashglass/';
const subjects={
  knight:{name:'the grave-knight',yaw:54,caption:'They pulled him out of the water nine years ago. You can still hear him swallowing.'},
  bell:{name:'the Grave Bell',yaw:104,caption:'We took the clapper out. There was a tongue underneath.'},
  vesper:{name:'Vesper',yaw:91,caption:'We counted the faces sewn into her dress. At dawn there was one more.'}
};
const cache=new Map(),pending=new Map(),draw=makeRenderer(512,2);
const reflect=undertow($('#water'));
let key='knight',yaw=subjects.knight.yaw,playing=false,latched=false,opened=0,t0=-10000;
let muted=false,drag=null,visible=true,last=0,lastDraw='',previous=0,elapsed=0,started=false;
let ghostAngle=-1,stillFrame='',visits=0,inside=false;
let walkStart=null;
const bell=new Audio(path+'toll.mp3'),nave=new Audio(path+'nave.mp3');
bell.preload=nave.preload='none';bell.volume=.48;nave.volume=.26;nave.loop=true;
function ambience(){
  if(!muted && !cinema.open && campaign.paused && visible && !document.hidden && nave.paused){
    nave.play().then(()=>{started=true}).catch(()=>{});
  }
}
function icon(button,name){button.querySelector('use').setAttribute('href','#'+name)}
function press(button,state){button.setAttribute('aria-pressed',String(state))}
// One decoder, with the same time and playback state on both recordings.
// Leave preload off until the user starts the first take.
const versions=document.querySelectorAll('[data-night]');
const runNight=$('#runNight');
const format=!campaign.canPlayType('video/mp4; codecs="avc1.64002a, mp4a.40.2"') &&
  campaign.canPlayType('video/webm; codecs="vp9,opus"')?'.webm':'.mp4';
runNight.href='../assets/ashglass/fights/night'+format+'?v=25.1.1';
let changing;
runNight.onclick=event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  runNight.hidden=true;
  campaign.controls=true;
  campaign.src=runNight.href;
  campaign.muted=muted;
  campaign.focus({preventScroll:true});
  campaign.play().catch(()=>{});
};
for(const button of versions)button.onclick=()=>{
  if(button.getAttribute('aria-pressed')==='true')return;
  const key=button.dataset.night;
  for(const item of versions)press(item,item===button);
  const stem='../assets/ashglass/fights/'+key;
  campaign.poster=stem+'.webp?v=25.1.1';
  runNight.href=stem+format+'?v=25.1.1';
  if(!runNight.hidden)return;
  const at=changing?.at??campaign.currentTime;
  const play=changing?.play??!campaign.paused;
  campaign.src=runNight.href;
  changing={at,play};
  campaign.preload='auto';
  campaign.onloadedmetadata=()=>{
    campaign.currentTime=at;
    changing=null;
    campaign.onloadedmetadata=null;
  };
  campaign.load();
  if(play)campaign.play().catch(()=>{});
};
campaign.onplay=()=>{nave.pause();bell.pause()};
campaign.onpause=()=>{if(started)ambience()};
function round(deg){return ((Math.round(deg)%360)+360)%360}
function announce(msg){$('.status').textContent=msg}
function takePose(kind,frame,k){
  const fight=key==='vesper'?'vesper':'knell';
  const view=new URLSearchParams({art:'ashglass',fight,impact:1,layers:1,
    relic:kind,yaw:round(yaw),step:frame,split:Math.round(k*135)});
  combat.href='../?'+view;
}

function getPlate(id){
  if(pending.has(id))return pending.get(id);
  const promise=(async()=>{
    const response=await fetch(path+id+'.agz');
    if(!response.ok) throw Error('Missing sheet');
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    const sheet=readPlates(new Uint8Array(await new Response(stream).arrayBuffer()));
    cache.set(id,sheet);
    return sheet;
  })();
  pending.set(id,promise);
  promise.catch(()=>pending.delete(id));
  return promise;
}
function prepare(id){
  const ready=cache.has(id+'-fine')&&cache.has('witness-fine');
  poster.src=path+id+'.webp';poster.hidden=ready;
  sculpture.clearRect(0,0,512,512);
  stage.style.setProperty('--presence',0);
  stage.style.setProperty('--heat',0);
  stage.style.setProperty('--rise','0px');
  $('#sculpture').hidden=!ready;
  hold.disabled=toll.disabled=play.disabled=!ready;
  announce('');
  Promise.all([getPlate(id+'-fine'),getPlate('witness-fine')]).then(()=>{
    if(id!==key)return;
    $('#sculpture').hidden=false;poster.hidden=true;
    hold.disabled=toll.disabled=play.disabled=false;
    lastDraw='';
    stillFrame='';
  }).catch(()=>{
    if(id===key)announce('Still view only. Open the hosted study in a current browser for motion.');
  });
}
function labelPlay(){
  press(play,playing); icon(play,playing?'stop':'motion');
  play.querySelector('span').textContent=playing?'Pause':key==='knight'?'Walk':'Turn';
}
function labelHold(){
  press(hold,latched);
  hold.querySelector('span').textContent=latched?'Close':'Hold open';
}
function labelSound(){
  press(sound,!muted);icon(sound,muted?'quiet':'audio');
  sound.title=muted?'Enable sound':'Mute sound';
}
// Hold the stage and room tone while the short is playing. No video is
// fetched before a visitor chooses the film.
for (const link of document.querySelectorAll('.film-link')) link.onclick=event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!cinema.showModal)return;
  event.preventDefault();
  bell.pause();nave.pause();
  campaign.pause();
  const mp4=film.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
  const webm=film.canPlayType('video/webm; codecs="vp9,opus"');
  const compact=matchMedia('(max-width: 760px)').matches;
  const url=webm && (compact||!mp4) ? path+'the-drowned-nave.webm' : link.href;
  const replay=film.getAttribute('src')===url;
  if(!replay)film.src=url;
  film.muted=muted;
  cinema.showModal();
  // Seek only in a visible player. A second seek while the decoder is
  // going off screen can stall WebKit after scrubbing the film.
  if(replay&&film.readyState&&film.currentTime>0)film.currentTime=0;
  film.play().catch(()=>{});
};
$('#curtain').onclick=()=>cinema.close();
cinema.onclick=event=>{
  const b=cinema.getBoundingClientRect();
  if(event.target===cinema && (event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom))cinema.close();
};
cinema.onclose=()=>{
  if(cinema.open)return;
  film.pause();
  if(started)ambience();
};
function ring(){
  if(muted)return;
  ambience();bell.currentTime=0;
  bell.play().catch(()=>{muted=true;labelSound()});
}
sound.onclick=()=>{
  muted=!muted;
  if(muted){bell.pause();nave.pause()}else ambience();
  labelSound();
};
toll.onclick=()=>{
  ring();
  latched=false;t0=elapsed;labelHold();
};
hold.onclick=()=>{
  latched=!latched;t0=-10000;labelHold();
  if(latched)ring();
};
play.onclick=async()=>{
  if(!playing && key==='knight' && !cache.has('walk-fine')){
    play.disabled=true;
    play.querySelector('span').textContent='Loading';
    try {await getPlate('walk-fine')}
    catch {announce('The walking plates did not load. Try Walk again.');return}
    finally {if(key==='knight'){play.disabled=false;labelPlay()}}
    if(key!=='knight')return;
  }
  playing=!playing;
  walkStart=playing&&key==='knight'?{at:elapsed,yaw}:null;
  if(playing)ambience();
  labelPlay();
};
function angle(value){
  yaw=((value%360)+360)%360;
  const n=round(yaw);
  if(turn.textContent!==n+'°') {
    turn.textContent=n+'°';
    figure.setAttribute('aria-valuenow',String(n));
    figure.setAttribute('aria-valuetext',n+' degrees');
  }
}
function stopOrbit(){
  walkStart=null;
  if(playing&&key!=='knight'){playing=false;labelPlay()}
}
turn.onclick=()=>{stopOrbit();angle(subjects[key].yaw)};
for(const button of document.querySelectorAll('[data-relic]')){
  button.onclick=()=>{
    if(key===button.dataset.relic){turn.click();return}
    key=button.dataset.relic;ambience();
    stage.dataset.subject=key;
    for(const choice of document.querySelectorAll('[data-relic]'))press(choice,choice===button);
    $('#caption').textContent=subjects[key].caption;
    figure.setAttribute('aria-label','Turn '+subjects[key].name);
    combat.setAttribute('aria-label','See '+subjects[key].name+' in combat');
    t0=-10000;opened=0;latched=playing=inside=false;ghostAngle=-1;walkStart=null;
    labelPlay();labelHold();angle(subjects[key].yaw);takePose(key,0,0);prepare(key);
  };
}
figure.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0||!cache.has(key+'-fine'))return;
  stopOrbit();ambience();
  figure.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,x:event.clientX,initial:yaw};
});
figure.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag?.id)return;
  angle(drag.initial-(event.clientX-drag.x)*285/figure.clientWidth);
});
figure.addEventListener('lostpointercapture',()=>{drag=null});
figure.addEventListener('keydown',event=>{
  const k=event.key;
  if(!['ArrowLeft','ArrowDown','ArrowRight','ArrowUp','Home','End'].includes(k))return;
  event.preventDefault();stopOrbit();
  angle(k==='Home'?0:k==='End'?359:yaw+(['ArrowLeft','ArrowDown'].includes(k)?-15:15));
});
document.addEventListener('keydown',event=>{
  if(cinema.open||event.altKey||event.metaKey||event.ctrlKey||event.repeat||!visible)return;
  if(event.target.closest('button,a,input,select'))return;
  if(event.code==='Space'){event.preventDefault();toll.click()}
  if(event.key==='Escape'){latched=false;t0=-10000;playing=false;labelHold();labelPlay()}
  if(event.key.toLowerCase()==='m')sound.click();
});
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=v=>clamp(v)**2*(3-2*clamp(v));
const ash=$('#ash').getContext('2d');
new ResizeObserver(()=>{
  ash.canvas.width=Math.ceil(stage.clientWidth/2);
  ash.canvas.height=Math.ceil(stage.clientHeight/2);
  lastDraw='';
}).observe(stage);
function drift(t){
  const {width:w,height:h}=ash.canvas;
  ash.clearRect(0,0,w,h);
  if(reduced.matches)return;
  for(let i=1;i<68;i++){
    const u=(i*.318309+t*(.023+.014*(i%3)))%1;
    const x=(i*73.93+11*Math.sin(4*u+i)+9*t)%w;
    ash.globalAlpha=(.09+.31*Math.sin(t*1.2+i)**2)*Math.sin(Math.PI*u);
    ash.fillStyle=key==='bell'&&i%4===0?'#e06345':'#bbb9ad';
    ash.fillRect(Math.round(x),Math.round(h*u),1,i%14?1:2);
  }
  ash.globalAlpha=1;
}
function update(time){
  requestAnimationFrame(update);
  if(cinema.open||document.hidden||!visible){last=time;return}
  const delta=Math.min(75,time-last);
  if(delta<1000/32 && !drag)return;
  last=time;elapsed+=delta;
  const since=elapsed-t0,quiet=reduced.matches;
  const goal=latched?1:since<5100?smooth(since/930)*smooth((5100-since)/1250):0;
  if(quiet)opened=latched||since<3800?1:0;
  else opened+=Math.max(-delta/690,Math.min(delta/690,goal-opened));
  // Use the same quantized value for the pixels, CSS and cache key.
  // Otherwise the final fraction of a red seam can survive a full close.
  const k=Math.round(smooth(opened)*135)/135;
  if(playing&&key!=='knight')angle(yaw+delta*.026);
  if(walkStart&&!quiet)angle(walkStart.yaw+procession((elapsed-walkStart.at)/1000));
  const t=quiet?0:elapsed/1000;
  const kind=key==='knight'&&playing?'walk':key;
  const model=cache.get(kind+'-fine'),ghost=cache.get('witness-fine');
  if(!model||!ghost)return;
  const frame=kind==='walk'?Math.floor(elapsed/139)%12:0;
  const stamp=[kind,frame,round(yaw),k].join('-');
  if(quiet && stillFrame===stamp)return;
  stillFrame=quiet?stamp:'';
  if(time-previous>55||quiet){drift(t);previous=time}
  if(lastDraw!==stamp){
    lastDraw=stamp;
    const bytes=draw(model,vigilPose(kind,round(yaw),k,frame));
    sculpture.putImageData(new ImageData(bytes,512,512),0,0);
    takePose(kind,frame,k);
    stage.style.setProperty('--rise','calc(var(--h) * '+(.051*k)+')');
    stage.style.setProperty('--heat',String(k));
  }
  // The shroud never obeys the turn of the outer shell. It faces outward,
  // just behind the front plane. A little of it stays behind after a toll.
  const look=quiet?72:67+Math.round(5*Math.sin(t*.58));
  if(ghostAngle!==look && (k>0||ghostAngle<0)){
    ghostAngle=look;
    const bytes=draw(ghost,{yaw:look,scale:key==='bell'?1.26:1.56,pitch:3});
    witness.putImageData(new ImageData(bytes,512,512),0,0);
  }
  if(k>.995 && !inside){
    inside=true;
    visits=visits%4+1;
    stage.dataset.visit=visits;
  }else if(k<.005)inside=false;
  stage.style.setProperty('--presence',String(k));
  reflect(t,kind,sculpture.canvas,witness.canvas,k,since,quiet);
}
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(!visible){nave.pause();bell.pause()}else if(started)ambience();
}).observe(stage);
prepare(key);labelSound();requestAnimationFrame(update);

// Pick an exact color from the same small image used by the slicer.
const swatches=new Image();
swatches.onload=()=>{
  const c=document.createElement('canvas').getContext('2d');
  c.canvas.width=c.canvas.height=6;c.imageSmoothingEnabled=false;
  c.drawImage(swatches,0,0,6,6);
  const bytes=c.getImageData(0,0,6,6).data;
  const names=['Soot','Iron','Oxblood','Tarnish','Bone','Verdigris'];
  for(let i=0;i<36;i++){
    const hex='#'+Array.from(bytes.subarray(i*4,i*4+3),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
    const b=document.createElement('button');
    b.style.backgroundColor=hex;
    b.title=names[Math.floor(i/6)]+' '+(i%6+1)+' · '+hex;
    b.setAttribute('aria-label',b.title);press(b,false);
    b.onclick=()=>{
      $('#chip').textContent=b.title;
      for(const s of $('#palette').children)press(s,s===b);
    };
    $('#palette').append(b);
  }
};
swatches.src=path+'enamel.png';
const range=$('#frame'), spin=$('#spin');
let timer;
function showFrame(){
  const f=+range.value;
  const pos=(f%6*20)+'% '+(Math.floor(f/6)*100/3)+'%';
  $('#closed').style.backgroundPosition=pos;
  $('#parted').style.backgroundPosition=pos;
  $('#count').value=String(f+1).padStart(2,'0')+' / 24';
  range.setAttribute('aria-valuetext','Frame '+(f+1)+' of 24');
}
function stopSpin(){
  clearInterval(timer);timer=null;press(spin,false);icon(spin,'motion');
  spin.setAttribute('aria-label','Play both turns');
}
spin.onclick=()=>{
  if(timer)return stopSpin();
  press(spin,true);icon(spin,'stop');spin.setAttribute('aria-label','Pause both turns');
  timer=setInterval(()=>{range.value=(+range.value+1)%24;showFrame()},1000/12);
};
range.oninput=()=>{stopSpin();showFrame()};
showFrame();
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stopSpin()}).observe(range);

// The workshop reads the original 128 × 128 paint for the selected layer.
// Its section position uses the same vertical projection as the solid figure.
const side=$('#sectionSide').getContext('2d'),plan=$('#sectionPlan').getContext('2d');
const level=$('#level'), stride=$('#stride'), back=$('#previousPose'), next=$('#nextPose');
const showSide=makeRenderer(224,2);
let pose=2, sectionWalk, cuts, walking;
function cutName(i) {
  return i<15?'Boots':i<39?'Greaves':i<54?'Fauld':i<69?'Breastplate':
    i<81?'Shoulders':i<91?'Mantle':i<100?'Neck':i<111?'Visor':'Crown';
}
function section(){
  if(!cuts)return;
  const h=level.value-1, y=Math.round(112-1.45*1.05*(h-59.5));
  const data=showSide(sectionWalk,{hero:true,frame:pose,yaw:55,pitch:0,scale:1.45});
  side.putImageData(new ImageData(data,224,224),0,0);
  side.globalCompositeOperation='destination-out';
  side.fillStyle='#000a';side.fillRect(0,0,224,y);
  side.globalCompositeOperation='source-over';
  side.fillStyle='#ffe39b';side.fillRect(12,y,200,1);
  for(const x of [11,212]) {
    side.fillRect(x-1,y-1,3,3);side.fillRect(x,y-2,1,5);
  }
  plan.putImageData(new ImageData(cuts.paint(pose,h),128,128),0,0);
  $('#poseNumber').textContent='Step '+String(pose+1).padStart(2,'0')+' / 12';
  $('#layerNumber').value=String(h+1).padStart(3,'0')+' / 120';
  $('#sectionName').textContent=cutName(h);
  level.setAttribute('aria-valuetext','Layer '+(h+1)+' of 120, '+cutName(h));
}
function advance(by){
  pose=(pose+by+12)%12;
  section();
}
function stopWalk(){
  clearInterval(walking);walking=null;
  press(stride,false);icon(stride,'motion');
  stride.querySelector('span').textContent='Play walk';
}
stride.onclick=()=>{
  if(walking)return stopWalk();
  press(stride,true);icon(stride,'stop');
  stride.querySelector('span').textContent='Pause';
  walking=setInterval(()=>advance(1),1000/12);
};
back.onclick=()=>{stopWalk();advance(-1)};
next.onclick=()=>{stopWalk();advance(1)};
level.oninput=section;
const loadCutaway=new IntersectionObserver(async ([entry],observer)=>{
  if(!entry.isIntersecting)return;
  observer.disconnect();
  try{
    [sectionWalk,cuts]=await Promise.all([
      getPlate('walk'),
      (async()=>{
        const {readSections}=await import('./sections.mjs');
        const r=await fetch(path+'sections.agz');
        if(!r.ok)throw Error('Missing layers');
        const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
        return readSections(new Uint8Array(await new Response(stream).arrayBuffer()));
      })()
    ]);
    level.disabled=stride.disabled=next.disabled=back.disabled=false;
    section();
  }catch{
    $('#sectionStatus').textContent='The cross-sections could not be loaded. Reload to try again.';
  }
},{rootMargin:'450px 0px'});
loadCutaway.observe($('.cutaway'));
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stopWalk()}).observe($('.cutaway'));
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopSpin();stopWalk();nave.pause();bell.pause();film.pause();campaign.pause()}else if(started)ambience()});

// Hand the editor just the selected node graph in its URL fragment. Models
// stay on this machine until the artist supplies them to a node.
const selection=$('#recipe'), editor=$('#editor'), graphFile=$('#graphFile');
const recipeNotes={
  '01':'Paid when run. Compare six studies of the three subjects across two image models.',
  '02':'Paid when run. Compare two paintings of each of the three settings.',
  '03':'Paid when run. Supply the knight and Vesper studies. Only the knight needs a rig.',
  '04':'Paid when run. Supply the bell study for a solid cast. Cut the pieces after checking the new geometry.',
  '05':'Runs locally. Drop the painted knight onto Actor to cut the walk, idle and still poses.',
  '06':'Runs locally. Drop the painted Grave Bell, Vesper or the witness onto Relic for the 120-layer cut.',
  '07':'Runs locally. Use the bell in 20 pieces. Both cameras turn 15 degrees per frame.',
  '08':'Runs locally. Load the knight to check the face, profile and back before painting.',
  '09':'Paid when run. Supply the profile from graph 08 for three competing paint tests.',
  '10':'Paid when run. Generate the altar, candles and stone floor as separate plates.',
  '11':'Earlier version. Six paid edits for the first set of casts.',
  '12':'Paid when run. Ten figure studies, including the sealed knight and the shroud.',
  '13':'Paid when run. Eight settings for the drowned nave, the belfry and the crypt.',
  '14':'Paid when run. Four casts from the selected studies. Only the knight needs a rig.',
  '15':'Paid when run. Six angular paint passes per cast. Save all six camera masks for the projection.',
  '16':'Paid when run. Two treatments for the floor, one bell strike and the sound of the flooded nave.',
  '17':'Paid when run. Seventeen isolated studies of the hunters, towers and stonework for the reliefs.',
  '18':'Paid when run. Supply the four original hand poses. Fit the selected paint to the existing contours before slicing.',
  '19':'Paid when run. Alternate studies of the Brute, barricade and Frost Obelisk.',
  '20':'Paid when run. Five flooded floors for the ten arenas. Keep the playable center clear.'
};
async function chooseGraph(){
  const name=selection.value;
  graphFile.href='../graphs/ashglass/'+name+'.noodle-graph.json';
  editor.hidden=true;
  $('#recipeNote').textContent=recipeNotes[name.slice(0,2)];
  try{
    const response=await fetch(graphFile.href);
    if(!response.ok) throw Error();
    const g=await response.json();
    if(name!==selection.value)return;
    const bytes=new TextEncoder().encode(JSON.stringify(g));
    const encoded=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    editor.href='https://nanoodle.com/#j='+encoded;
    editor.hidden=false;
  }catch{
    if(name===selection.value)$('#recipeNote').textContent+=' Load the JSON file in Nanoodle.';
  }
}
selection.onchange=chooseGraph;
chooseGraph();
