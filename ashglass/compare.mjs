// The arena comparison uses identical simulations. The cast and the hand
// are rendered again from the pieces as the viewer moves the controls.
import {volume,galleryPose,carvePose} from './living.mjs?v=25.1.0';
import {makeRenderer} from './relief.mjs?v=25.1.0';
import {handPoses,handPose,handLength} from './rig.mjs';
const $=s=>document.querySelector(s);
const items={
  cast:[
    ['knight','Grave-knight','The armor turns. Whoever is inside keeps looking at you.'],
    ['husk','Husk','A bare skull moves faster than the shoulders can follow.'],
    ['cultist','Cultist','Watch the red hem drag behind the mask.'],
    ['wraith','Wraith','The veil lifts before the mouth reaches you.'],
    ['brute','Brute','The load on its back goes up as the head drops.'],
    ['plague','Plague bearer','Only the stains carry green into the room.'],
    ['thief','Flame thief','Even when the shutters close, a sliver of fire gives it away.'],
    ['abbot','The Abbot','The sleeve rises. The face almost stays still.'],
    ['vesper','Vesper','The last face to fall is the one at the top.'],
    ['bell','Grave Bell','We took out the clapper. There was a tongue underneath.'],
    ['spire','Bone Spire','The narrowest point in the room is also the brightest.'],
    ['pyre','Soul Pyre','The fire stays low, banked beneath an iron rim.'],
    ['frost','Frost Obelisk','A cold needle catches a little light.'],
    ['gallows','Gallows Tree','Its branches know where the heaviest body is.'],
    ['font','Blood Font','One warm stain in a basin of cold stone.'],
    ['brazier','Brazier','When this light goes out the knight loses ground.'],
    ['gate','Gate','Look into the arch before the next procession comes.'],
    ['barricade','Barricade','Every gap between the rails lets the water through.'],
    ['rubble','Rubble','What remains after the fire goes out.']
  ],
  hand:[
    ['reach','The reach','The first knuckle appears before you see an eye.'],
    ['palm','The palm','The red pupil sits in the original fold.'],
    ['grasp','The Grasp','The last joint straightens just before contact.'],
    ['curl','The recoil','The fingers close around the empty lane.'],
    ['pack','Pack hand','A different hand comes to open the pack.']
  ],
  arena:[
    ['gate','Cinder Gate','Turn the water black. Leave the way out visible.','Night I',398,'knell'],
    ['wood','Hanger’s Wood','Keep your eye on the turquoise edge.','Night III',330,'grasp'],
    ['belfry','Vesper’s Belfry','The robe and the walls are watching the same person.','Night X',2286,'vesper']
  ]
};
const scenes={knell:'the Knell',grasp:'the Grasp',vesper:'the volley',fall:'Vesper fall'};
const src='../assets/ashglass/';
const gallery=makeRenderer(480,1);
const newSurface=()=>{const c=document.createElement('canvas');c.width=c.height=480;return c};
const shroud=newSurface(),palm=newSurface();
const images=new Map();
function picture(url){
  if(!images.has(url)){
    const el=new Image();el.src=url;
    const promise=el.decode().then(()=>el);
    images.set(url,promise);
    promise.catch(()=>images.delete(url));
  }
  return images.get(url);
}
let mode,index,stamp=0,draw=null,drag=null,job=0,outline=false,walk=0,stance=0;
function label(selector,text){$(selector).textContent=text}
function paint(target,body,options) {
  const pixels=gallery(body,{...options,scale:options.scale*2.5});
  target.getContext('2d').putImageData(new ImageData(pixels,480,480),0,0);
}
function range(turn,split,enabled=true) {
  $('.rulers').hidden=!enabled;
  $('#yaw').max=turn;$('#yaw').min=-turn;
  $('#yaw').value=0;$('#spread').value=split;
}
function redraw() {
  if(!draw||job)return;
  job=requestAnimationFrame(()=>{
    job=0;
    if(!draw)return;
    const angle=+$('#yaw').value,k=+$('#spread').value;
    label('#degrees',angle+'°');label('#percent',k+'%');
    draw(angle,k/100);
    $('#status').hidden=true;
  });
}
function action(title,change,pressed=false){
  const b=document.createElement('button');b.textContent=title;
  b.setAttribute('aria-pressed',String(pressed));
  b.onclick=()=>change(b);
  $('#choices').append(b);
  return b;
}
function stopWalk(){
  clearInterval(walk);walk=0;stance=0;
}
function details(scene,category,direction,how,detail){
  label('#category',category);
  label('#direction',direction);label('#how',how);label('#detail',detail);
  $('#scene-link').href='fights.html#'+scene;
  label('#scene-link span','Watch '+scenes[scene]);
  $('.try').href='../?art=ashglass&fight='+scene+'&impact=1&layers=1';
}
async function cast(id,version) {
  const actor=index<8,hero=id==='knight',full=hero||id==='vesper'||id==='bell';
  const scene=id==='vesper'?'fall':index===1||index===2?'grasp':index>2&&index<8?'vesper':'knell';
  const count=id==='bell'?20:10;
  range(full?180:34,full?78:28);
  details(scene,full?'Nanoodle · 3D cast':'Nanoodle · Carved relief',
    full?'Drag across the figure to turn it. Close the split to see the silhouette that goes into the arena.':
    'One painted view gives this piece a shallow back. Turn it a little to see the cut faces and the thickness of the rim.',
    '240 layers · '+count+' sections',
    full?'This close view uses the fine cuts. Combat uses 120 slices of the same model. The white figure is a separate cast.':
    actor?'The shoulders, hips and hem move in depth. The light on the mask follows the same joint as the face.':
    'The standing relief and the illustration share one carving. In a fight the red edge appears where two sections part.');
  const [source,body,inner,steps]=await Promise.all([picture(src+'fights/originals.webp'),volume(full?id+'-fine':'company'),
    full?volume('witness-fine'):null,hero?volume('walk-fine'):null]);
  if(version!==stamp)return;
  const a=$('#before').getContext('2d'),b=$('#after').getContext('2d');
  a.clearRect(0,0,192,192);
  a.drawImage(source,index%5*192,Math.floor(index/5)*192,192,192,0,0,192,192);
  if(full)paint(shroud,inner,galleryPose('witness',68,0));
  const start=hero?54:id==='vesper'?91:104;
  draw=(angle,k)=>{
    if(full){
      const moving=hero&&walk;
      paint(b.canvas,moving?steps:body,galleryPose(moving?'walk':id,start+angle,k,moving?stance-1:0));
      if(k>.13){
        const h=Math.round(480*(id==='bell'?.52:.61));
        b.save();b.globalCompositeOperation='destination-over';
        b.globalAlpha=Math.min(1,(k-.13)/.53);
        b.drawImage(shroud,(480-h)/2,(480-h)/2,h,h);
        b.restore();
      }
    }else{
      const {model,options}=carvePose(body,id,stance,[],angle,k*.74);
      paint(b.canvas,model,options);
    }
  };
  const shut=action('Close',()=>{$('#spread').value=0;redraw()});
  const fullOpen=action('Open',()=>{$('#spread').value=100;redraw()});
  if(actor){
    const stepping=action('Walk',()=>{
      if(walk)stopWalk();
      else{
        stance=1;
        walk=setInterval(()=>{if(!document.hidden){stance=stance%12+1;redraw()}},155);
      }
      redraw();
    });
    if(!hero)action('Reach',btn=>{
      const attacking=stance===15;
      stopWalk();stance=attacking?0:15;btn.setAttribute('aria-pressed',String(!attacking));redraw();
    });
    const project=draw;
    draw=(a,k)=>{
      stepping.setAttribute('aria-pressed',String(!!walk));
      stepping.textContent=walk?'Rest':'Walk';
      if(!hero)$('#choices button:last-child').setAttribute('aria-pressed',String(stance===15));
      project(a,k);
    };
  }
  const project=draw;
  draw=(a,k)=>{
    shut.setAttribute('aria-pressed',String(k===0));
    fullOpen.setAttribute('aria-pressed',String(k===1));
    project(a,k);
  };
  redraw();
}

function transparency(img){
  const canvas=document.createElement('canvas');
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const g=canvas.getContext('2d');
  g.drawImage(img,0,0);
  return g.getImageData(0,0,canvas.width,canvas.height);
}
function trace(source,other) {
  const a=transparency(source),b=transparency(other);
  if(a.width!==b.width||a.height!==b.height)throw Error('Different contact drawings');
  const {width:w,height:h,data}=a;
  const edge=new ImageData(w,h);
  let changes=0;
  for(let p=3;p<data.length;p+=4){
    if(data[p]!==b.data[p])changes++;
    if(data[p]<125)continue;
    if(Math.min(data[p-4]||0,data[p+4]||0,data[p-w*4]||0,data[p+w*4]||0)<125)
      edge.data.set([237,195,111,255],p-3);
  }
  const c=document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').putImageData(edge,0,0);
  return {changes,count:w*h,mask:c};
}
let registered;
async function hand(id,version){
  const pack=id==='pack';
  range(35,0,!pack);
  details(pack?'knell':'grasp',pack?'Pack opening · Pointer':'Hanger’s Wood · Pose '+(index+1)+' of 4',
    pack?'The pointing hand keeps its original silhouette and position. Its colors now come from the same 36 enamels as the armor.':
    'The reaching hand keeps the original outline. The split shows the ivory sections that come apart after a successful counter.',
    'Check the outline',
    'Trace both edges in amber. The count compares every alpha value on the two full sheets, including the translucent edges.');
  const [a,b,body]=await Promise.all([picture(pack?'../assets/spr/spr-packhand.webp':'../assets/choir/grasp.webp'),
    picture(src+(pack?'packhand':'grasp')+'.webp'),pack?null:volume('hand')]);
  if(version!==stamp)return;
  if(registered?.source!==a)registered={source:a,...trace(a,b)};
  const {count,changes,mask}=registered;
  const [x,y,w,h]=(pack?[0,0,1,1]:handPoses[index]).map((n,i)=>n*(i%2?a.naturalHeight:a.naturalWidth));
  const width=Math.min(680,300*w/h),height=width*h/w;
  function lay(canvas,model){
    const g=canvas.getContext('2d');
    g.clearRect(0,0,910,364);
    const copy=img=>g.drawImage(img,x,y,w,h,455-width/2,182-height/2,width,height);
    if(model){
      const size=width/handLength;
      g.save();g.translate(455,182);g.rotate(Math.PI/2);
      g.drawImage(palm,-size/2,-size/2,size,size);g.restore();
    }else copy(canvas.id==='old-hand'?a:b);
    if(outline)copy(mask);
  }
  draw=(angle,k)=>{
    const live=body&&(angle||k);
    if(live)paint(palm,body,handPose(index,angle,k*.74));
    lay($('#old-hand'),false);lay($('#new-hand'),live);
    $('#outline').setAttribute('aria-pressed',String(outline));
    label('#pixels',changes.toLocaleString('en-US')+' of '+count.toLocaleString('en-US')+' alpha values changed');
  };
  if(!pack){
    action('At contact',()=>{$('#yaw').value=0;$('#spread').value=0;redraw()});
    action('After the cut',()=>{$('#yaw').value=14;$('#spread').value=83;redraw()});
  }
  redraw();
}
function wipe(v) {
  $('#wipe').value=v;$('#arena-view').style.setProperty('--seam',v+'%');
  $('#wipe').setAttribute('aria-valuetext',v+'% earlier, '+(100-v)+'% Ashglass');
  $('.old-tag').hidden=v<26;$('.new-tag').hidden=v>75;
  $('.seam').hidden=v===0||v===100;
  for(const button of document.querySelectorAll('[data-at]'))button.setAttribute('aria-pressed',String(+button.dataset.at===v));
}
async function arena(id,version){
  const [,,,night,tick,scene]=items.arena[index];
  details(scene,night+' · Tick '+tick,'Drag the seam across the arena. The left side shows the earlier study. The right side shows the new cast, water and stone.',
    'One moment, two editions','The two captures use the same game, inputs and camera with motion effects off. Play in layers opens the live fight just before the action.');
  const [a,b]=await Promise.all(['earlier','nave'].map(tag=>picture(src+'fights/'+id+'-'+tag+'.webp')));
  if(version!==stamp)return;
  // Swap the two already decoded images together. Reassigning src and
  // decoding a second time can race the previous frame in Firefox.
  for(const [slot,ready] of [['#earlier-field',a],['#now-field',b]]){
    const old=$(slot);
    if(old===ready)continue;
    ready.id=old.id;ready.alt=old.alt;
    ready.width=1200;ready.height=800;
    old.replaceWith(ready);
  }
  wipe(+$('#wipe').value);
  $('#status').hidden=true;
}
async function show(){
  const [tab,choice]=location.hash.slice(1).split('/');
  mode=Object.hasOwn(items,tab)?tab:'cast';
  index=items[mode].findIndex(([id])=>id===choice);
  if(index<0)index=mode==='hand'?2:0;
  stopWalk();drag=null;draw=null;
  const version=++stamp;
  const [id,title,line]=items[mode][index];
  document.title=title+' · Ashglass';
  for(const link of document.querySelectorAll('nav a')){
    if(link.hash==='#'+mode)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  $('.tray').dataset.show=mode;
  for(const key of Object.keys(items))$('#'+key+'-view').hidden=key!==mode;
  $('.rulers').hidden=mode==='arena';$('#mask-check').hidden=mode!=='hand';$('#wipe-tools').hidden=mode!=='arena';
  $('#choice').replaceChildren(...items[mode].map(([value,name])=>new Option(name,value)));
  $('#choice').value=id;
  label('#ordinal',String(index+1).padStart(2,'0')+' / '+String(items[mode].length).padStart(2,'0'));
  label('#subject',title);label('#line',line);
  $('#choices').replaceChildren();
  $('#status').hidden=false;label('#status','Opening the plates…');
  try{await ({cast,hand,arena})[mode](id,version)}
  catch(error){
    if(stamp!==version)return;
    label('#status','Couldn’t open this plate. Reload to try again.');
    console.error(String(error));
  }
}
$('#choice').onchange=e=>{location.hash=mode+'/'+e.target.value};
function step(d){const list=items[mode];location.hash=mode+'/'+list[(index+d+list.length)%list.length][0]}
$('#prev').onclick=()=>step(-1);$('#next-item').onclick=()=>step(1);
$('#yaw').oninput=$('#spread').oninput=redraw;
$('#outline').onclick=()=>{outline=!outline;$('#yaw').value=0;$('#spread').value=0;redraw()};
$('#wipe').oninput=e=>wipe(+e.target.value);
for(const b of document.querySelectorAll('[data-at]'))b.onclick=()=>wipe(+b.dataset.at);
for(const panel of document.querySelectorAll('.pair')){
  panel.onpointerdown=e=>{
    if(e.button!==0||$('.rulers').hidden)return;
    panel.setPointerCapture(e.pointerId);
    drag={x:e.clientX,a:+$('#yaw').value,id:e.pointerId};
  };
  panel.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const input=$('#yaw');
    input.value=drag.a+(e.clientX-drag.x)*2*input.max/panel.clientWidth;
    redraw();
  };
  panel.onlostpointercapture=()=>{drag=null};
}
addEventListener('hashchange',show);
addEventListener('pagehide',stopWalk);
show();
