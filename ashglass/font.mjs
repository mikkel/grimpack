// Looking down through the buff circle reveals the flooded gallery. Keep
// its iron rim at the exact gameplay radius, even as the bell contracts.
const tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const size=800, R=360;
export function createFont(ctx,surface,west,glow){
  const well=surface(size),rim=surface(size);
  const glass=well.getContext('2d'),g=rim.getContext('2d');
  glass.translate(size/2,size/2);
  glass.drawImage(west,-557,-416,1114,776);
  const mask=glass.createRadialGradient(0,0,R*.44,0,0,R);
  mask.addColorStop(0,'#000');mask.addColorStop(.80,'#000e');mask.addColorStop(1,'#0000');
  glass.globalCompositeOperation='destination-in';
  glass.fillStyle=mask;glass.fillRect(-400,-400,size,size);
  g.translate(size/2,size/2);
  function circle(r,w,tint,a=0,b=tau){
    g.beginPath();g.arc(0,0,r,a,b);g.strokeStyle=tint;g.lineWidth=w;g.stroke();
  }
  function line(y,h,x,w,tint){
    g.beginPath();g.moveTo(x,y);g.lineTo(x,y+h);
    g.strokeStyle=tint;g.lineWidth=w;g.stroke();
  }
  function stud(w,h,y,ink,edge){
    g.beginPath();g.moveTo(0,y-h);g.lineTo(w,y);g.lineTo(0,y+h);g.lineTo(-w,y);
    g.closePath();g.fillStyle=ink;g.fill();
    g.lineWidth=1.25;g.strokeStyle=edge;g.stroke();
  }
  circle(R-3,10,'#070a0de0');
  circle(R-8,1.5,'#8c786baf');
  circle(R,2.6,'#aa9d84');
  circle(R-3,.9,'#8c776089');
  for(let i=0;i<12;i++){
    const arch=i%3===0;
    for(let k=1;k<12;k++){
      g.rotate(tau/144);
      line(-R+1,k%3?2:4,0,k%3?1:2,k%3?'#605049ae':'#957c5d');
    }
    g.rotate(tau/144);
    if(arch){
      circle(R-12,1.25,'#c8b18da3',-Math.PI/2-.174,-Math.PI/2+.174);
      for(const sign of [-1,1]){
        g.save();g.scale(sign,1);g.translate(0,-R);
        g.beginPath();g.moveTo(8,-9);g.lineTo(8,5);g.quadraticCurveTo(9,12,25,13);
        g.quadraticCurveTo(6,16,0,29);g.quadraticCurveTo(3,21,1,9);
        g.closePath();g.fillStyle='#0e0e0e';g.fill();g.lineWidth=1.3;g.strokeStyle='#ccb18c';g.stroke();
        g.restore();
      }
      line(-R-23,47,0,4,'#160e0b');
      line(-R-23,47,0,1,'#c2a789');
    }
    stud(arch?7:3.8,arch?16:9,-R,'#120f0e','#d0ab72');
    stud(arch?3.1:1.4,arch?7.8:3.8,-R,'#b19470','#f0dcb9');
  }
  return function font(x,y,radius,lit,beat,accent,ring,subdued){
    const side=size*radius/R;
    ctx.save();ctx.translate(x,y);
    if(!subdued){
      ctx.globalAlpha=(lit?.73:.40)+.13*clamp(ring);
      ctx.drawImage(well,-side/2,-side/2,side,side);
    }
    ctx.globalAlpha=lit?.93:.65;
    ctx.drawImage(rim,-side/2,-side/2,side,side);
    if(accent>.01){
      ctx.rotate(beat*tau/12);
      for(let i=0;i<3;i++){
        ctx.globalAlpha=accent;
        glow(0,-radius,14,'#e6b779bf');
        ctx.fillStyle='#faefda';ctx.fillRect(-.48,-radius-5.5,.96,11);
        ctx.rotate(tau/3);
      }
    }
    ctx.restore();
  };
}
