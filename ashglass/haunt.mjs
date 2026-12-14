// A single skeleton drives the intact body, the winding iron and the return.
// Heights are measured in the 120-cut model, with the soles at zero.
const rad=Math.PI/180,tau=Math.PI*2;
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const ease=(v,a,b)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k)};
const arc=(a,b)=>((b-a+180)%360+360)%360-180;
const envelope=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const wrap=(x,n)=>(x%n+n)%n;

// The turn belongs to the iron. All twelve steps share this clock, even
// when the player changes direction, stops or starts another volley.
export const turnPeriod=4.6;
export function procession(t){
  const phase=t/turnPeriod,a=phase*tau;
  // Accelerate off the face, hesitate just long enough for the profile
  // to register, then bring the far shoulder around. Never park at front.
  return 360*phase + 13*Math.sin(a)+8*Math.sin(2*a);
}

export function createGesture(){
  let torso,neck,previous,twist,course;
  let carry=null,born,entry,from;
  function reset(){
    previous=torso=neck=born=course=undefined;
    twist=1;carry=null;entry=0;
  }
  function release(yaw,open){carry={yaw,open};previous=undefined}
  function pose({time,p,moving,dash,fired,hurt,bell,reply,cut,charged}){
    const walk=moving||dash;
    const dt=clamp(time-(previous??time),0,.1);
    const target=Math.atan2(dash?p.dashDy:p.vy,dash?p.dashDx:p.vx)/rad-47;
    if(previous===undefined){
      born=time;
      from=torso=neck=carry?.yaw??28;
      entry=carry?.open??0;
      course=from;
    }
    previous=time;
    const t=time-born;
    const beat=wrap(t,turnPeriod);
    const direction=from+procession(t);
    // Let the hips follow the step and let the mask track the shot.
    // Steering biases the pose, but can never cancel the ongoing turn.
    const change=arc(course,walk?target:direction);
    if(walk&&Math.abs(change)>20)twist=Math.sign(change);
    course+=clamp(change,-dt*375,dt*375);
    const pull=Math.sin((course-direction)*rad);
    const shot=envelope(fired,0,.045,.092,.275);
    const attention=1-ease(fired,.05,.49);
    const aim=arc(direction,(p.fireAngle||0)/rad-47);
    const stride=walk?Math.sin(p.walkPh):0;
    const targetTorso=direction+pull*11+clamp(aim*.22,-10,10)*attention+stride*4;
    const glance=27*Math.sin((51-direction)*rad);
    const targetHead=direction+glance*(1-attention)+clamp(aim,-60,60)*attention+stride*2;
    torso+=arc(torso,targetTorso)*(1-Math.exp(-dt*13));
    neck+=arc(neck,targetHead)*(1-Math.exp(-dt*18));
    const peal=envelope(bell,-.045,.19,.405,.89);
    const recoil=envelope(reply,-.037,.104,.185,.41);
    // First show the intact back. The opening follows the far shoulder.
    const charge=envelope(beat,2.28,2.85,3.12,3.92);
    const gulp=envelope(beat,.36,.66,.74,1.03);
    const surge=envelope(cut,-.014,.089,.145,.49);
    const sting=envelope(hurt,-.02,.06,.088,.38);
    // The four blows are different. First the shell shears away, then
    // the three replies thread their way down through it, crown to foot.
    const resound=envelope(bell,.28,.64,1.32,1.96);
    const reverse=twist*(1-ease(cut,.4,.87));
    const spin=360*ease(bell,-.016,1.87)+reverse*(97*ease(cut,0,.20)*(1-ease(cut,.20,.59)));
    const torsion=clamp(arc(direction,torso)-pull*32,-48,48);
    const drive=clamp(arc(torso,neck),-56,56);
    const breath=.5-.5*Math.cos(2.5*time);
    const slit=.003+.012*breath+.039*shot+.049*sting;
    const reveal=Math.max(charge*(charged?.62:.53),gulp*.094);
    const carried=carry?1-ease(t,.065,.96):0;
    const pressure=Math.max(peal,resound*.65+recoil*.27,recoil*.51,surge*.134);
    const open=clamp(Math.max(pressure,slit+reveal*(1-surge),entry*carried));
    const angle=torso+spin;
    const lead=46*Math.sin(clamp(bell/1.92)*tau)*resound+24*surge*twist;
    const breathTurn=Math.sin(beat*2.5)*charge;
    const pace=walk?Math.cos(p.walkPh):0;
    const rise=breath*1.21+peal*2.75-shot*1.6;
    const look=drive+lead+breathTurn*11;
    const signed= Math.sign(Math.cos(p.fireAngle||0))||1;
    return {angle,open,spin,look,torso:torsion,pace,stride,rise,breath,shot,sting,charged,beat,
      bell,reply,cut,exposure:carry?1-ease(t,0,.43):0,
      slipX:surge*(p.dashDx||0),slipY:surge*(p.dashDy||0),
      charge,peal,recoil,pressure,lead,surge,twist,sign:signed,phase:time,walking:walk,
      coil:1.7*Math.sin(time*1.23)+spin*rad};
  }
  reset();
  return {pose,release,reset};
}

// Turn in model coordinates before depth testing. Every slice keeps its
// own point of rotation. At rest adjoining slices share an unbroken axis.
export function vestment(motion,scale){
  const {angle,open,torso,look,pace,stride,rise,shot,sting,breath,sign,pressure,
    surge,lead,twist,coil,phase}=motion;
  const lift=ease(open,.06,1);
  const yaw=wrap(angle,360);
  const power=Math.max(.38*motion.charge,pressure);
  const edges=[.08,.30,.56,.88,1,.99,1,.90,.58,.46];
  const orbit=coil+phase*.42;
  const separation=[];
  for(let i=0;i<10;i++){
    const f=i/9,side=i%2?1:-1;
    const wind=(2*f-1)*.91;
    const phaseLag=Math.sin(orbit+wind*2.7);
    const chest=edges[i];
    const peal=motion.bell;
    const wave=ease(peal,.31+.19*wind,1.82+.15*wind);
    // The unstruck shell winds past the shroud in a spiral, crown first.
    // A peal takes over that orbit and carries the pieces much further.
    const unwind=ease(motion.beat,2.06-.18*wind,3.95-.18*wind);
    const spiral=2.48*(2*unwind-1)*motion.charge*(1-pressure);
    const around=tau*wave+spiral;
    const hit=motion.reply-(1-f)*.14;
    const echo=envelope(hit,0,.06,.107,.23);
    const active=clamp((open*(.89+.21*phaseLag)+.10*power*Math.sin(i*.93+phase*5)+.19*echo)*ease(open,0,.18));
    // A glimpse of a second face. Both pieces of the helm slip off the
    // neck together. Only a real toll splits the point from the visor.
    const aside=i>=8?motion.charge*ease(open,.38,.60)*(1-ease(open,.63,.91)):0;
    const k=i<2?active*(.06+.70*power):i>=8?active*ease(open,.63,.91):
      active*(chest+(1-chest)*power);
    const lateral=side*k*(32+17*chest);
    const azimuth=orbit+wind*1.7;
    const pull=Math.sin(f*Math.PI)*(.38+.62*(i%2));
    separation.push({
      turn:k*(side*(17+9*chest)+phaseLag*39+wind*lead+spiral*24)-aside*36,
      x:lateral*(.89+.14*Math.cos(azimuth))*Math.cos(around)+k*(5*phaseLag+4*wind)-pull*motion.slipX*9+aside*21,
      y:k*((i-4.5)*3.8+side*2.6*phaseLag)+(i>=8?lift*8:0)+pull*motion.slipY*4+aside*2,
      z:k*(side*19*Math.sin(azimuth)+wind*11)+lateral*Math.sin(around)-aside*12
    });
  }
  return {yaw,hero:true,open,scale,pitch:5+.89*breath+lift*4,
    // Rebuild 120 or 240 small bases, once per pose rather than per voxel.
    joint(i,h){
      const part=separation[i];
      const upper=ease(h,31,79),head=ease(h,93,111),leg=1-ease(h,10,57);
      const rib=ease(h,44,73)*(1-ease(h,86,106));
      const turn=yaw-torso*leg+look*head+pace*leg*5+part.turn+
        rib*(shot*sign*10+Math.sin(phase*3.15)*3.2)+leg*stride*5;
      const a=rad*turn;
      // The feet push through the water while the torso pitches into the
      // dash. Vertical travel goes into the depth axis of the volume.
      const swing=upper*(-stride*2.3+motion.slipX*31-sign*shot*3.9+sign*sting*6);
      return {s:Math.sin(a),c:Math.cos(a),
        u:swing+part.x,v:part.y+upper*(rise-sting*4-surge*7)+rib*breath,
        w:part.z+upper*(shot*2.35+motion.slipY*32)-head*sting*4};
    },
    iron:{power,flash:shot,surge,glance:Math.cos((yaw-38)*rad),cold:.5+.5*Math.sin(phase*1.45+angle*rad)}};
}

// The glints come from the actual silhouette of each horizontal cut. Keep
// only a narrow band of points around the cut, once per walking frame.
const edgesByFrame=new WeakMap();
function cutEdges(model,frame){
  const pixels=model.frames[frame];
  if(edgesByFrame.has(pixels))return edgesByFrame.get(pixels);
  const points=Array.from({length:10},()=>[]);
  const f=model.factor,mid=f*64-.5;
  for(let j=0;j<pixels.length;j+=5){
    const h=(pixels[j+1]+.5)/f,i=pixels[j+4];
    if(Math.abs(h-i*12-9)>.65)continue;
    points[i].push((pixels[j]-mid)/f,(pixels[j+2]-mid)/f);
  }
  edgesByFrame.set(pixels,points);
  return points;
}
function projectEdges({model,frame,options},x,y,size){
  const theta=options.pitch*rad,scale=options.scale*size/192;
  const chain=[];
  cutEdges(model,frame).forEach((edge,i)=>{
    const h=i*12+9;
    const {s,c,u,v,w}=options.joint(i,h);
    let min=Infinity,max=-Infinity,z0=0,z1=0;
    for(let j=0;j<edge.length;j+=2){
      const a=edge[j],b=edge[j+1],p=a*c-b*s;
      if(p<min){min=p;z0=a*s+b*c}
      if(p>max){max=p;z1=a*s+b*c}
    }
    const anchor=(p,z)=>({
      x:x+scale*(u+p),
      y:y+scale*((w+z)*Math.sin(theta)-((h-60)*1.05+v)*Math.cos(theta))
    });
    if(edge.length){
      chain[i*2]=anchor(min,z0);
      chain[i*2+1]=anchor(max,z1);
    }
  });
  return chain;
}

// Draw in world coordinates so a camera move never creates a streak.
// Only the sheared edges leave a line; the body remains a solid volume.
export function createThreads(){
  const history=[];
  function draw(ctx,pose,x,y,size,glow){
    const {time,motion:m}=pose;
    if(time!==history[0]?.time){
      history.unshift({time,points:projectEdges(pose,x,y,size)});
      while(history.length>14||history.at(-1).time<time-.205)history.pop();
    }
    const stroke=Math.max(m.surge,m.pressure*.76);
    if(stroke<.13||history.length<2)return;
    ctx.save();
    const newest=history[0].points;
    for(let i=2;i<newest.length;i++){
      const pt=newest[i];
      if(!pt||(i%3===1&&m.surge<.28))continue;
      const gold=i%5===2;
      const span=(.105+.035*(i%4))*(.65+.35*stroke);
      let last=pt;
      ctx.beginPath();ctx.moveTo(pt.x,pt.y);
      for(let j=1;j<history.length;j++){
        const then=history[j],old=then.points[i],age=time-then.time;
        if(!old||age>span)break;
        const drop=135*age*age;
        ctx.lineTo(old.x,old.y+drop);
        last=old;
      }
      const travel=Math.hypot(pt.x-last.x,pt.y-last.y);
      const alpha=stroke*ease(travel,6,42);
      if(alpha<.05)continue;
      const light=ctx.createLinearGradient(pt.x,pt.y,last.x,last.y);
      light.addColorStop(0,gold?'#ffdfb3':'#eee6d4');
      light.addColorStop(.25,gold?'#d07445':'#91afbd');
      light.addColorStop(1,gold?'#84252900':'#829da500');
      ctx.globalAlpha=alpha*(gold?.86:.62);
      ctx.lineWidth=gold?1.57:.83;
      ctx.strokeStyle=light;ctx.stroke();
      if(gold)glow(pt.x,pt.y,10,'#e7804fa9');
    }
    ctx.restore();
  }
  return {draw,reset(){history.length=0}};
}
