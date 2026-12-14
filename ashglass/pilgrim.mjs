// One traveller from the title to the first post. These are the combat
// volumes, using the same depth test, lighting and axes as the arena.
import {volume} from './living.mjs?v=25.1.1';
import {makeRenderer} from './relief.mjs?v=25.1.1';
import {bearing,createGesture,vestment} from './haunt.mjs?v=25.1.1';
import {equip} from './crossbow.mjs?v=25.1.1';

const canvas=(width,height=width)=>Object.assign(document.createElement('canvas'),{width,height});
const load=async url=>{
  const image=new Image();
  image.src=new URL(url,import.meta.url);
  await image.decode();
  return image;
};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

export async function onRoad(settings){
  const [still,walk]=await Promise.all([volume('idle'),volume('walk')]);
  const print=makeRenderer(128,1);
  return function travel(node,dx,dy,distance=0){
    if(!node?.isConnected)return;
    const moving=distance>0&&settings.mapAnimation&&!settings.reduced;
    const frame=moving?Math.floor(distance*.105)%12:0;
    const yaw=dx||dy?bearing(dx,dy):63;
    const a=Math.round(yaw/5)*5;
    const key=[moving,a,frame].join('/');
    if(node.dataset.cast===key)return;
    const tile=node.firstElementChild||node.appendChild(canvas(128));
    const options={frame,yaw:a,pitch:9,scale:.97,hero:true};
    const model=moving?walk:still;
    equip(model,still,moving?'walk':'idle',options,{stride:Math.sin(frame*Math.PI/6)});
    const pixels=print(model,options);
    tile.getContext('2d').putImageData(new ImageData(pixels,128,128),0,0);
    node.dataset.cast=key;
  };
}

// The loading poster, data-saver cover and live portrait start on this
// exact exposure. The offline atlas pass runs the same two functions.
export function createPortrait(){
  const gesture=createGesture();
  const p={vx:0,vy:0,walkPh:0,x:0,y:0};
  return function portrait(model,t=0,look=0,quiet=false){
    const m=gesture.pose({time:t,p});
    const attentiveness=quiet?0:look;
    m.look+=attentiveness*.74;
    m.angle+=attentiveness*.26;
    m.torso=attentiveness*.26;
    const pose=vestment(m,2.98);
    pose.frame=quiet?0:Math.floor(t*4)%12;
    equip(model,model,'idle',pose,m,{quiet});
    return pose;
  };
}

export function paintThreshold({brush,body,room,t}){
  const x=557,y=522,size=974;
  brush.drawImage(room,420,0,1080,1080,0,0,1080,1080);
  brush.save();
  brush.translate(x,916);
  brush.scale(1,.13);
  const contact=brush.createRadialGradient(0,0,3,0,0,221);
  contact.addColorStop(0,'#020307');contact.addColorStop(1,'#02030700');
  brush.fillStyle=contact;brush.fillRect(-222,-222,444,444);
  brush.restore();
  for(let i=0;i<166;i+=3){
    const wave=2.8*Math.sin(.48*i+t*3)+i*.042*Math.cos(.23*i+t*2.4);
    brush.globalAlpha=.32*(1-i/166);
    brush.drawImage(body,0,418-i*.6,464,2,x-size/2+wave,911+i,size,3);
  }
  brush.globalAlpha=1;
  brush.drawImage(body,x-size/2,y-size/2,size,size);
}

export async function atThreshold(cover,settings){
  const title=cover.closest('#title-screen');
  if(!title||navigator.connection?.saveData)return;
  const [room,model]=await Promise.all([
    load('../assets/ashglass/west.webp'),
    volume(settings.reduced?'idle':'idle-fine')
  ]);
  const art=canvas(1080),body=canvas(464);
  art.className='title-art nave-portrait';
  art.setAttribute('aria-hidden','true');
  const brush=art.getContext('2d',{alpha:false});
  const ink=body.getContext('2d');
  const draw=makeRenderer(body.width,1);
  const portrait=createPortrait();
  let glance=0,look=0,previous=-1,request,elapsed=0;
  // His eyes follow a visitor on the threshold. The feet stay planted.
  function watch(x){
    const {left,width}=art.getBoundingClientRect();
    glance=clamp(((left+width*.519-x)/width)*38,-24,25);
  }
  title.addEventListener('pointermove',e=>watch(e.clientX),{passive:true});
  title.addEventListener('pointerleave',()=>{glance=0});
  title.addEventListener('focusin',e=>{
    const r=e.target.getBoundingClientRect();
    watch(r.left+r.width*.5);
  });
  function paint(now){
    if(title.hidden||title.inert||document.hidden)return;
    const quiet=settings.reduced;
    if(!quiet)request=requestAnimationFrame(paint);
    if(previous>=0&&now-previous<65&&!quiet)return;
    const dt=previous<0?0:Math.min(.12,(now-previous)/1000);
    previous=now;elapsed+=dt;
    const t=quiet?0:elapsed;
    look+=(glance-look)*(1-Math.exp(-dt*5));
    const pixels=draw(model,portrait(model,t,look,quiet));
    ink.putImageData(new ImageData(pixels,body.width,body.height),0,0);
    paintThreshold({brush,body,room,t});
    if(!art.isConnected){
      cover.after(art);
      cover.classList.add('backplate');
    }
  }
  function schedule(){
    cancelAnimationFrame(request);previous=-1;
    if(!document.hidden&&!title.hidden&&!title.inert)request=requestAnimationFrame(paint);
  }
  new MutationObserver(schedule).observe(title,{attributes:true,attributeFilter:['hidden','inert']});
  document.addEventListener('visibilitychange',schedule);
  document.getElementById('menu').addEventListener('close',schedule);
  schedule();
}
