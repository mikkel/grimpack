// A short, shallow wave over the crossing. Bake the height field and look
// back into the Drowned Nave for specular detail. All depths composite over
// the actual floor in the battle. No runtime shader or per-pixel readback.
import sharp from 'sharp';
const dir=process.argv[2]||'assets/ashglass';
const cols=6,rows=5,size=384,total=size*size, radius=166;
const width=size*cols, height=size*rows;
const out=Buffer.alloc(width*height*4);
const env=await sharp(dir+'/west.webp').removeAlpha().resize(768,432).raw().toBuffer();
const clamp=x=>Math.max(0,Math.min(1,x)),s=x=>{x=clamp(x);return x*x*(3-2*x)};
function noise(x,y){
  const f=x=>x-Math.floor(x);
  const hash=(x,y)=>f(Math.sin(x*32.137+y*89.731)*5711.37);
  const x0=Math.floor(x),y0=Math.floor(y),i=s(f(x)),j=s(f(y));
  return (1-j)*((1-i)*hash(x0,y0)+i*hash(x0+1,y0))+j*((1-i)*hash(x0,y0+1)+i*hash(x0+1,y0+1));
}
const h=new Float32Array(total), ridges=h.slice(), dist=h.slice(), texture=h.slice(), wind=h.slice();
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const X=x-size/2,Y=y-size/2,r=Math.hypot(X,Y),i=y*size+x;
  const a=Math.atan2(Y,X);
  const fine=noise(X/2,Y/2)*.17+noise(X/4,Y/4)*.35+noise(X/9,Y/11)*.48;
  wind[i]=Math.sin(a*11+.4*Math.sin(a*5))*.33+Math.cos(a*6)*.27+Math.cos(a*28)*.19+noise(X/45,Y/28)-.5;
  const u=noise(X/7,Y/3)*.29+noise(X/16,Y/4)*.49+noise(X/30,Y/8)*.22;
  dist[i]=r+(fine-.5)*7+wind[i]*3.2;
  texture[i]=fine;
  ridges[i]=u;
}
for(let frame=0;frame<cols*rows;frame++){
  // Denser samples on the first eight frames while the water accelerates.
  const t=frame<10?frame/60:1/6+(frame-10)/25;
  const center=radius*(1-.81*(1-clamp(t/.214))**3);
  for(let i=0;i<total;i++){
    const d=dist[i]-center, q=texture[i], u=ridges[i];
    const breaking=(.06+2*q*q)*Math.exp(-.029*d*d);
    const wave=Math.sin(d*.45-t*15+wind[i])*Math.exp(-Math.abs(d)*.035);
    const wake=s(-d/18)*Math.sin(1.2*u+dist[i]*.17-t*25)*(.13+u*.35);
    const swell=q*1.4+u+Math.sin(u*11+t*5)*.21;
    h[i]=breaking*6.2+wave*3.8+wake+swell;
  }
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const i=y*size+x, d=dist[i]-center;
    if(d>14)continue;
    const tx=(h[i+1]-h[i-1])*.43,ty=(h[i+size]-h[i-size])*.43;
    const l=1/Math.sqrt(1+tx*tx+ty*ty),nx=-tx*l,ny=-ty*l;
    const u=clamp(.5+(x-192)/490+nx*.45),v=clamp(.56-(y-192)/542-ny*.46);
    const b=(Math.floor(u*767)+768*Math.floor(v*431))*3;
    const cold=Math.max(0,l*.8-ny*.57+nx*.17)**24;
    const glint=Math.max(0,l*.689+ny*.61-nx*.39)**39;
    const face=Math.max(0,env[b]*.22+env[b+1]*.6+env[b+2]*.18-13);
    const aerated=Math.exp(-.017*d*d)*s((texture[i]-.37)*3.25);
    const foam=aerated*(.58+.42*Math.cos(t*5))*(1-clamp((t-.18)/.65));
    const iron=(1-l)**1.5;
    const ripple=.34+1.24*(1-l)+.4*texture[i];
    const exposed=s((13-d)/21);
    const brightness=(35+face*.65)*iron+face*ripple*.71+158*cold+52*glint+foam*154;
    const fall=clamp(.67+.18*wind[i]+(texture[i]-.5)*1.4);
    const opacity=exposed*s((1.03-t+wind[i]*.15)/.88)*clamp(.37+fall*.41+iron*.77+foam*.5);
    const a=((Math.floor(frame/cols)*size+y)*width+frame%cols*size+x)*4;
    out[a]=Math.min(255,6+brightness*.95+glint*81);
    out[a+1]=Math.min(255,11+brightness+glint*36);
    out[a+2]=Math.min(255,18+brightness*1.04);
    out[a+3]=Math.round(255*opacity);
  }
}
await sharp(out,{raw:{width,height,channels:4}}).webp({quality:92,alphaQuality:72,effort:5}).toFile(dir+'/ripple.webp');
