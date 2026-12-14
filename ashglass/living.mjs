// Project the Nanoodle volumes in the arena itself. A pose cache only
// remembers a particular camera, part transform and step. It has no fixed
// directions and stores no source images. The same z-buffer powers the nave.
import {readPlates,makeRenderer,projectPins,vigilPose,transforms} from './relief.mjs';
import {order,pose,rigPose,handPose,handLength,swing} from './rig.mjs';
import {createGesture,vestment,createThreads} from './haunt.mjs';
export {createDolly} from './dolly.mjs';
export {createFont} from './font.mjs';
const tau=2*Math.PI, rad=Math.PI/180;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=(v,a,b)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)};
const quant=(n,d)=>Math.round(n*d)/d;
const frames=12;
const pending=new Map();
export async function volume(name){
  if(!/^[a-z-]+$/.test(name))throw Error('Unknown plate');
  if(!pending.has(name)){
    const promise=fetch(new URL('../assets/ashglass/'+name+'.agz',import.meta.url)).then(async r=>{
      if(!r.ok)throw Error('Missing '+name+' stack');
      const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
      return readPlates(new Uint8Array(await new Response(stream).arrayBuffer()));
    });
    promise.catch(()=>pending.delete(name));
    pending.set(name,promise);
  }
  return pending.get(name);
}
function subset(model,test){
  const source=model.frames[0],pixels=new Uint8Array(source.length);
  let n=0;
  for(let i=0;i<source.length;i+=5)if(test(source[i+4])){
    for(let j=0;j<5;j++)pixels[n++]=source[i+j];
  }
  if(!n)throw Error('Empty part');
  return {...model,frames:[pixels.subarray(0,n)]};
}
export const shapeNames=['knight','idle','walk','bell','witness','vesper'];
export async function loadBodies(){
  const body=Object.fromEntries(await Promise.all(shapeNames.map(async id=>[id,await volume(id)])));
  body.tongue=subset(body.bell,i=>i===1||i===2||i===3);
  for(let j=0;j<10;j++)body['fall'+j]=subset(body.vesper,i=>i===j);
  return body;
}

export function carvePose(body,id,frame,rest=[],yaw=0,open=0) {
  const index=order.indexOf(id);
  const [pixels,pins]=pose(id,body.frames[index],rest,frame,body.factor);
  const options=rigPose(id,yaw,open);
  const marks=rest.length?projectPins(pins,rest,options):null;
  return {model:{...body,frames:[pixels]},options,marks};
}

// Keep the entire opening inside the stamped cell. Heroic scale comes
// from the world projection, not from pushing the head outside its crop.
export function galleryPose(id,yaw,k,frame=0){
  const hero=['idle','walk','knight'].includes(id);
  const bell=id==='bell'||id==='tongue';
  const ghost=id==='witness';
  const v=id==='vesper';
  const scale=hero?1.245-.29*k:bell?1.245-.335*k:ghost?1.34:v?1.15-.39*k:1.15;
  return {yaw,pitch:hero?7+k*5:bell?8+5*k:6+k*5,open:k,scale,frame,hero,bell};
}
export function layerPulse(age,answers){
  if(!Number.isFinite(age)||age<0)return 0;
  // Keep the shell apart through the first echo. The next answers travel
  // back through the armor. The player never loses control.
  const initial=ease(age,-.055,.114)*(1-ease(age,.53,1.05));
  const reply=answers>=0?(1-ease(answers,.07,.43))*.42:0;
  return Math.max(initial,reply);
}
export function createLayers(body,settings,{surface,fine=new Map()}){
  const draw=makeRenderer(192,1),cache=new Map();
  const gesture=createGesture(),threads=createThreads(),film=new Map();
  const veils=new Map();
  let pass=0,lastHurt=-10;
  let closeup, vigil, relic=null,depart=null;
  let time=0,lastBell=-10,lastReply=-10,cut=-10,lastTower=-10,release=-10,held=false;
  let heading=43,stage=null,turn=0,apart=null;
  function reset(){
    time=0;lastBell=lastReply=cut=lastTower=release=-10;heading=43;stage=null;turn=0;apart=null;relic=null;
    lastHurt=-10;depart=null;gesture.reset();threads.reset();
  }
  function cue(d){
    if(d.name==='knell')lastBell=time;
    if(d.name==='answer')lastReply=time;
    if(d.name==='hurt')lastHurt=time;
    if(d.name==='dash')cut=time;
    if(d.name==='tower'&&d.type==='bell')lastTower=time;
    if(d.name==='volley'&&d.type==='vesper')release=time;
  }
  function tick(dt){time+=dt}
  function setHeld(value){
    held=!!value;
  }
  function inspect(degrees=0,spread=null,source=null){
    if(apart!==null&&spread===null&&stage){
      depart=stage.sprite;
      gesture.release(depart.yaw,depart.open);
    }
    turn=Number(degrees)||0;
    apart=spread==null?null:clamp(spread);
    relic=apart===null?null:source;
  }
  const separation=motion=>apart??motion;
  function keyOf(id,a,k,f,extra=''){
    return [id,a,k,f,extra].join(':');
  }
  const reliefs=new Map(), strides=new Map(), lens=new Map();
  let worker;
  // The next footfalls can be projected in parallel while the present
  // one is on screen. A missed prediction runs the exact same cut locally.
  // No game state, timeline or controller input goes to this worker.
  function prepare(anchors){
    if(!body.company||settings.reduced||typeof Worker==='undefined')return;
    worker?.terminate();
    strides.clear();
    try{
      const work=worker=new Worker(new URL('./strides.mjs',import.meta.url),{type:'module'});
      work.onerror=e=>{e.preventDefault();work.terminate()};
      work.onmessage=({data})=>{
        if(work!==worker)return;
        if(!data){work.terminate();worker=null;return}
        const {id,frame,yaw,k,rgba,marks}=data;
        const key=keyOf(id,yaw,k,frame);
        if(!strides.has(key))strides.set(key,{rgba,marks});
      };
      work.postMessage({company:body.company,anchors,k:0});
    }catch{worker?.terminate();worker=null}
  }
  function remember(key,make,map=cache){
    let value=map.get(key);
    if(value)map.delete(key);
    else {
      value=make();
      const limit=map===lens?32:map===cache?90:map===strides?120:52;
      while(map.size>=limit)map.delete(map.keys().next().value);
    }
    map.set(key,value);
    return value;
  }
  function image(id,model,options,identity,inner=false,large=false,ready=null,camera=null){
    const {open:k=0,frame=0,yaw}=options;
    const live=!!options.joint;
    const size=camera?2*Math.round(96*camera.scale/options.scale):large?384:live&&model.factor===2?256:192;
    // A live exposure is unique. Reuse two surfaces so the flooded floor
    // can still read the preceding image without a cache of arbitrary angles.
    if(live&&!film.has(size))film.set(size,{cells:[surface(size),surface(size)],render:size===192?draw:makeRenderer(size,1)});
    const result=live?film.get(size).cells[pass++%2]:surface(size),g=result.getContext('2d');
    if(camera){
      // Project the original 240 cuts again at the gallery's sample rate.
      // Remove the clear margin only. The world camera handles display size.
      const pixels=(vigil??=makeRenderer(512,2))(model,camera);
      const margin=(size-512)/2;
      g.putImageData(new ImageData(pixels,512,512),margin,margin);
    }else if(live){
      const pixels=film.get(size).render(model,{...options,scale:options.scale*size/192});
      g.putImageData(new ImageData(pixels,size,size),0,0);
    }else{
      const pixels=ready||(large?(closeup??=makeRenderer(size,1))(model,{...options,scale:options.scale*2}):draw(model,options));
      g.putImageData(new ImageData(pixels,size,size),0,0);
    }
    if(inner&&k>.13&&!settings.subdued){
      const ghost=print('witness',68,0),h=Math.round(size*(id==='bell'?.52:.61));
      g.globalCompositeOperation='destination-over';
      g.globalAlpha=ease(k,.13,.66);
      g.imageSmoothingEnabled=false;
      g.drawImage(ghost.sheet,(size-h)/2,(size-h)/2,h,h);
      g.globalCompositeOperation='source-over';g.globalAlpha=1;
    }
    result.dataset.volume=id;
    result.dataset.pose=String(frame);
    result.dataset.open=String(k);
    result.dataset.yaw=String(yaw);
    result.dataset.cuts=String((model?.factor||1)*120);
    return {sheet:result,x:0,y:0,width:size,id,frame,yaw,open:k,key:identity};
  }
  function print(id,a,open=0,f=0,anchor=false){
    const fromVigil=id===relic?.id;
    if(fromVigil){a=relic.yaw+turn;f=relic.frame;open=apart}
    const yaw=(Math.round(a)%360+360)%360;
    const k=quant(open,fromVigil?135:36);
    const large=apart!==null && shapeNames.includes(id);
    if(large&&!fine.has(id)){
      fine.set(id,null);
      volume(id+'-fine').then(model=>fine.set(id,model)).catch(()=>{});
    }
    const model=large&&fine.get(id);
    const view=(model?'fine':large?'preview':'')+(anchor?'-mask':'')+(settings.subdued?'-quiet':'')+(fromVigil?'-vigil':'');
    const key=keyOf(id,yaw,k,f,view);
    return remember(key,()=>{
      const options=galleryPose(id,yaw,k,f);
      // On the inhale the highest two sections keep their registration.
      // Only the death cue lets the full mask fall. Inspection is free.
      if(anchor)options.arrange=(piece,i)=>{
        if(i<8)return;
        piece.s=Math.sin(yaw*rad);piece.c=Math.cos(yaw*rad);
        piece.u=piece.w=0;piece.v=16*k;
      };
      return image(id,model||body[id],options,key,
        ['knight','walk','idle','vesper','bell'].includes(id),large,null,
        fromVigil&&model?vigilPose(id,yaw,k,f):null);
    },large?lens:cache);
  }
  function relief(id,frame,rest,hit=0) {
    if(!body.company || !order.includes(id))return;
    const large=apart!==null;
    if(large&&!fine.has('company')){
      fine.set('company',null);
      volume('company').then(model=>fine.set('company',model)).catch(()=>{});
    }
    const high=large&&fine.get('company');
    const yaw=large?Math.round(24*Math.sin(turn*rad)):swing(frame);
    // The principal casts part all the way. A hunter only breaks at the
    // wound, keeping its head, direction and warning readable at 40 px.
    const k=large?quant(apart*.14,36):settings.reduced?0:quant(clamp(hit)*.44,10);
    const key=keyOf(id,yaw,k,frame,high?'fine':large?'preview':'');
    const steady=!large&&frame&&k===0;
    const ready=steady&&strides.get(key);
    if(ready?.rgba)strides.delete(key);
    return remember(key,()=>{
      const {model,options,marks}=ready||carvePose(high||body.company,id,frame,rest,yaw,k);
      const sprite=image(id,model,options||{yaw,open:k},key,false,large,ready?.rgba);
      sprite.sheet.dataset.pose=String(frame);
      sprite.frame=frame;
      sprite.marks=marks?.map(p=>p*sprite.width/192);
      return sprite;
    },large?lens:steady?strides:reliefs);
  }
  function hand(ctx,frame,left,width,elapsed){
    if(!body.hand || (apart===null && elapsed==null))return false;
    const large=apart!==null;
    const k=large?quant(apart*.72,36):quant(ease(elapsed,0,.42),24);
    if(k===0 && (!large || !turn))return false;
    const yaw=large?Math.round(35*Math.sin(turn*rad)):Math.round(21*k+12*Math.sin(4*elapsed));
    const key=keyOf('hand',yaw,k,frame,large?'fine':'');
    const palm=remember(key,()=>image('hand',body.hand,handPose(frame,yaw,k),key,false,true),lens);
    const size=width/handLength;
    ctx.save();
    ctx.translate(left+width*.5,0);
    ctx.rotate(Math.PI/2);
    ctx.drawImage(palm.sheet,-size/2,-size/2,size,size);
    ctx.restore();
    return true;
  }
  function interior(motion,model){
    if(motion.open<=.21||settings.subdued)return null;
    const size=model.factor===2?256:192;
    const witness=fine.get('witness')||body.witness;
    const yaw=67+Math.round(4*Math.sin(time*.58));
    const key=[size,witness.factor,yaw].join('-');
    if(!veils.has(key)){
      const view=makeRenderer(size,1);
      const pixels=view(witness,{yaw,pitch:3,scale:.98*size/192});
      if(veils.size>=8)veils.delete(veils.keys().next().value);
      veils.set(key,{pixels,depth:view.depth});
    }
    const opacity=ease(motion.open,.21,.56)*(1-.67*motion.surge*(1-motion.peal));
    return {...veils.get(key),bias:128*(-26+20*ease(motion.open,.43,.8)),opacity};
  }
  function actor(run,facing,moving,dash,dying){
    const p=run.player;
    const still=settings.reduced;
    const walk=(moving||dash)&&!dying;
    const frame=still||dying?0:walk?Math.floor(p.walkPh*frames/tau)%frames:Math.floor(time*5)%frames;
    const charged=run.knell.charge===GRIM.KNELL.cost;
    if(!still&&!dying&&apart===null&&run.phase==='wave'){
      const motion=gesture.pose({time,p,moving,dash,charged,fired:(run.tick-(p.firedAt??-100))/60,
        hurt:time-lastHurt,bell:time-lastBell,reply:time-lastReply,cut:time-cut});
      const kind=walk?'walk':'idle';
      const zoom=ease(motion.open,.24,1);
      let scale=1.30-.32*zoom;
      const model=fine.get(kind)||body[kind];
      const options=vestment(motion,scale);
      options.frame=frame;
      // Move out of the inspection by interpolating the ten original
      // bases, before any sampling. Taking a step still works on tick one.
      const entry=motion.exposure*(1-motion.pressure);
      const start=entry&&depart?ease(depart.open,.10,1):0;
      if(entry&&depart){
        const printed=galleryPose(depart.id,depart.yaw,depart.open);
        const basis=transforms(false,depart.yaw,depart.open,true);
        const joint=options.joint;
        options.scale=scale+=(printed.scale-scale)*entry;
        options.pitch+=(printed.pitch-options.pitch)*entry;
        options.joint=(i,h)=>{
          const a=joint(i,h),b=basis[i];
          const t=Math.atan2(a.s,a.c)+entry*Math.atan2(a.c*b.s-a.s*b.c,a.c*b.c+a.s*b.s);
          return {s:Math.sin(t),c:Math.cos(t),
            u:a.u+(b.u-a.u)*entry,v:a.v+(b.v-a.v)*entry,w:a.w+(b.w-a.w)*entry};
        };
      }
      if(!motion.exposure)depart=null;
      options.interior=interior(motion,model);
      const sprite=image(kind,model,options,null);
      stage={sprite,time,zoom,motion,scale,model,frame,options,entry,start};
      return stage;
    }
    const direction=dash?Math.atan2(p.dashDy,p.dashDx):Math.atan2(p.vy,p.vx);
    const target=walk?direction/rad-47:facing<0?76:19;
    // Always take the shorter arc, even across the 360 degree seam.
    const arc=((target-heading+180)%360+360)%360-180;
    const delta=Math.max(0,time-(stage?.time??time));
    heading=still?52:stage?heading+Math.sign(arc)*Math.min(Math.abs(arc),delta*580):target;
    const age=time-lastBell,since=time-cut;
    const peal=layerPulse(age,time-lastReply);
    const dodge=ease(since,-.04,.085)*(1-ease(since,.19,.55));
    const step=walk?.035*Math.cos(frame*tau/12):0;
    const rest=(charged?.105:.047)+step*.65+.021*Math.sin(time*2.6);
    const k=dying?0:separation(still?0:Math.max(rest,peal,dodge*.78));
    const yaw=apart!==null?51+turn:still?52:heading+32*Math.sin(age*3.74)*peal+24*dodge*Math.sin(since*7);
    const kind=relic?.id==='knight'||relic?.id==='walk'?relic.id:dying?'knight':walk?'walk':'idle';
    const sprite=print(kind,Math.round(yaw/3)*3,k,frame);
    const zoom=ease(sprite.open,.10,1);
    stage={sprite,time,zoom};
    return stage;
  }
  function bell(t){
    const step=t?.tollAnim||0;
    const peak=layerPulse(time-lastBell,time-lastReply);
    const swing=1-ease(time-lastTower,.08,.8);
    const active=Math.max(step,swing*.72,peak);
    const k=separation(settings.reduced?0:Math.max(.155+.036*Math.sin(time*2.2),.91*active));
    const angle=settings.reduced?102:102+Math.round((8*Math.sin(time*1.4)+active*32+Math.sin(time*5)*active*17)/4)*4;
    return print('bell',angle+(held?turn:0),k);
  }
  function mother(e,p){
    const k=e.volley?ease(1-e.tollCd/e.tollWind,0,.94):0;
    const a=settings.reduced?90:90+Math.round((Math.atan2(e.x-p.x,120+Math.abs(e.y-p.y))*19+7*Math.sin(time))*0.333)*3;
    const rest=(.039+.021*Math.cos(time*2.23))*ease(time-release,.1,.56);
    const open=separation(settings.reduced?0:Math.max(k,rest));
    return print('vesper',a+(held?turn:0),open,0,apart===null);
  }
  function eventPart(id,t=0,k=0,i=0){
    if(id==='bell')return print('bell',102+k*24+t*5,k);
    if(id==='tongue')return print('tongue',104+t*62);
    if(id==='witness')return print('witness',68);
    if(id==='fall')return print('fall'+i,90+t*(i%2?1:-1)*(i>=8?27:104));
  }
  return {actor,bell,mother,eventPart,reset,cue,tick,setHeld,inspect,print,relief,hand,prepare,threads,
    get latest(){return stage},get held(){return held},get subject(){return relic?.id}};
}
