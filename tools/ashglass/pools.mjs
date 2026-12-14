// Diegetic lighting for the arena. Project the nave into each water plate,
// then break the image with one common field of short, crossing undulations.
// Keep broad shadows in front of the watchfires and beneath the player.
import sharp from 'sharp';
const [from='runs/ashglass/company',to='assets/ashglass']=process.argv.slice(2);
const W=1152,H=768, width=W*3,height=H*2;
const out=Buffer.alloc(width*height*3);
const names=['leadlight','fen','kiln','graves','choirglass'];
const source=await Promise.all(names.map(n=>sharp(from+'/pools/'+n+'.png').resize(W,H,{fit:'fill'}).removeAlpha().raw().toBuffer()));
const choir=await sharp(to+'/choir.webp').resize(W,H,{fit:'fill'}).removeAlpha().raw().toBuffer();
const hall=await sharp(to+'/west.webp').resize(W,H,{fit:'fill'}).removeAlpha().raw().toBuffer();
const clamp=n=>Math.max(0,Math.min(1,n));
const blend=(a,b,u)=>a*(1-u)+b*u;
const ease=(a,b,x)=>{const f=clamp((x-a)/(b-a));return f*f*(3-2*f)};
const tint=[[.85,.99,1.13],[.82,1.07,.97],[1.15,.96,.89],[.88,.98,1.13],[1.09,.98,.93],[.84,1.01,1.17]];
const squash=[.68,.86,.83,.83,.76,.94];
const at=(x,y)=>(Math.round(clamp(x)*(W-1))+Math.round(clamp(y)*(H-1))*W)*3;
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const a=x/W,b=y/H;
  const p=3*(x+y*W);
  const k=Math.sin(y*.32+x*.017)+Math.cos(y*.467-x*.03+b*6)+Math.cos(y*.088+x*.012);
  const h=Math.sin(y*.789+x*.076+Math.sin(x*.05)*.9+Math.sin(y*.013)*3);
  const q=(.5+.5*Math.cos(2.31*x+.73*y))*2-1;
  const j=Math.cos(.095*x-.008*y);
  const r=Math.hypot((a-.5)*1.4,b-.46);
  const ripple=(k+.9*h+q*.24)*(.74+.36*j);
  const under=at(a+ripple*.002,b+(h+k*.65)*.0013);
  const reflection=at(a+ripple*.004,1-b*.64+.003*k+.005*h);
  const bank=1-ease(.102,.24,Math.min(a,1-a));
  const choirLevel=bank*ease(.02,.22,b)*(1-ease(.69,.99,b));
  const mask=at(a+ripple*.0011,clamp((b-.179)*1.15+.005*h));
  for(let i=0;i<6;i++){
    const dest=3*((Math.floor(i/3)*H+y)*width+(i%3)*W+x);
    const img=source[i%5];
    const main=i===4?under:p;
    const relief=source[3];
    const faces=choirLevel*[.93,.68,.49,.32,.78,.96][i];
    for(let c=0;c<3;c++){
      let v=img[main+c];
      if(i===0)v=blend(v,relief[under+c],.1+.29*ease(.47,.95,b));
      if(i===5)v=blend(relief[under+c],hall[reflection+c]*1.35,.49);
      // A little of the same nave is visible in every district.
      v+=Math.max(0,hall[reflection+c]-30)*(.022+.068*ease(.16,.63,r));
      v=blend(v,choir[mask+c]*1.11,faces);
      const specular=Math.max(0,h+.34*k+.35*q-1.2)**2*3;
      v=(6+v*(.92-.21*ease(.29,.81,r))+specular);
      // A window can throw light onto a tell. Compress just its top stop.
      const exposure=squash[i]*(.93+.12*ease(.025,.29,r));
      v=178*(1-Math.exp(-v*exposure/158));
      out[dest+c]=Math.round(v*tint[i][c]);
    }
  }
}
await sharp(out,{raw:{width,height,channels:3}}).webp({quality:92,effort:6}).toFile(to+'/pools.webp');
