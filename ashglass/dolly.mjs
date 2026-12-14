// The screen is measured in the same 960 x 640 units at every backing
// resolution. This camera is a view of the run. It never writes to it.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const response=(rate,dt)=>1-Math.exp(-rate*dt);

export function createDolly(W,H){
  let position,previous,projection;
  function reset(){
    position=previous=null;
    projection={z:1,x:0,y:0};
  }
  reset();
  function remember(matrix,density){
    projection={z:matrix.a/density,x:matrix.e/density,y:matrix.f/density};
  }
  function acquire(matrix,density,clock){
    remember(matrix,density);
    const {x,y,z}=projection;
    position={x:(W/2-x)/z,y:(H/2-y)/z,z};
    previous=clock;
  }
  function world(x,y){
    return {x:(x-projection.x)/projection.z,y:(y-projection.y)/projection.z};
  }
  function follow(s,clock){
    const p=s.player,dt=clamp(clock-(previous??clock),0,.15);
    previous=clock;
    // Let the first approach read at portrait scale. See the whole lane
    // during the Grasp, and leave room for Vesper's fan of projectiles.
    let near=0,boss=null;
    for(const e of s.enemies)if(!e.dead){
      if(e.hiddenNow||e.phaseT>0)continue;
      if(e.boss)boss=e;
      if(Math.hypot(e.x-p.x,e.y-p.y)<229)near++;
    }
    const busy=clamp((near-2)/6+s.ebolts.length*.035,0,1);
    const opening=clamp(1-(s.tick-25)/118,0,1);
    const goal=boss?1.27:s.hands.length?1.31:s.thief?1.41:1.94+opening*.52-busy*.44;
    const z=position?mix(position.z,goal,response(goal>position.z?2.45:5.1,dt)):goal;
    const halfW=W/2/z,halfH=H/2/z;
    const xRange=[halfW,W-halfW],yRange=[halfH+Math.min(0,p.y-114),H-halfH];
    let x=p.x+clamp(p.vx*.12,-33,33),y=p.y-30+clamp(p.vy*.11,-28,28);
    if(boss){
      x+=clamp((boss.x-p.x)*.35,-103,103);
      y+=clamp((boss.y-p.y)*.35,-65,65);
    }
    if(position){
      const t=response(p.dashT>0?9:6.8,dt);
      x=mix(position.x,x,t);y=mix(position.y,y,t);
    }
    // No empty border along the sides or bottom. A little black above
    // the lintel is preferable to clipping off a head at the north wall.
    x=clamp(clamp(x,p.x-halfW+72,p.x+halfW-72),...xRange);
    y=clamp(clamp(y,p.y-halfH+46,p.y+halfH-112),...yRange);
    position={x,y,z};
    return position;
  }
  function drawBearings(ctx,s,glow){
    const {x,y,z}=projection;
    if(z<1.04)return;
    const margin=19,cx=W/2,cy=H/2;
    const marked=[];
    function bearing(point,flame,urgent){
      const dx=point.x*z+x-cx,dy=point.y*z+y-cy;
      const k=Math.max(Math.abs(dx)/(cx-margin),Math.abs(dy)/(cy-margin));
      if(k<1)return;
      const a=cx+dx/k,b=cy+dy/k;
      if(marked.some(q=>Math.hypot(q[0]-a,q[1]-b)<27))return;
      marked.push([a,b]);
      const ink=urgent?'#ffc16f':flame?'#eaa45f':'#ff8874';
      ctx.save();
      ctx.globalAlpha=urgent?1:.79;
      ctx.translate(a,b);
      glow(0,0,urgent?31:18,urgent?'#bf3214c4':'#000206ee');
      ctx.rotate(Math.atan2(dy,dx));
      ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-2,6);ctx.lineTo(1,0);ctx.lineTo(-2,-6);ctx.closePath();
      ctx.lineWidth=2;ctx.strokeStyle='#130803';ctx.stroke();
      ctx.fillStyle=ink;ctx.fill();
      if(urgent||flame){
        ctx.rotate(-Math.atan2(dy,dx));
        ctx.beginPath();ctx.moveTo(-4,-3);ctx.quadraticCurveTo(2,-7,-1,-13);
        ctx.quadraticCurveTo(6,-7,3,-3);ctx.quadraticCurveTo(0,1,-4,-3);ctx.fill();
      }
      ctx.restore();
    }
    if(s.beacon)bearing(s.beacon,true,true);
    const watch=s.forecast?.watch;
    if(watch && s.lights[watch.id] && !s.protected && (s.thief||s.tick>=watch.from))bearing(watch,true,true);
    if(s.thief)bearing(s.thief,false,true);
    for(const e of s.enemies)if(!e.dead&&!e.hiddenNow&&!(e.phaseT>0)&&(e.boss||e.windT>0))bearing(e,false,false);
    s.map.fires.forEach((p,i)=>{if(s.lights[i])bearing(p,true,s.enemies.some(e=>!e.dead&&!e.hiddenNow&&Math.hypot(p.x-e.x,p.y-e.y)<48))});
  }
  return {reset,acquire,remember,world,follow,drawBearings};
}
