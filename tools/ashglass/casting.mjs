// Recover only the sculpted object from a neutral studio field. Estimate the
// backdrop from the left and right edge of each row. Keep enclosed light paint
// on bone, but admit larger openings (the gap under a rib, between two legs).
import sharp from 'sharp';
import assert from 'node:assert/strict';

export {order} from '../../ashglass/rig.mjs';
const selects={brute:'more/porter',barricade:'more/rails',frost:'more/needle',brazier:'pages/watchfire'};
export async function silhouette(from,id){
  const file=from+'/'+(selects[id]||'pages/'+id)+'.png';
  const n=512, area=n*n;
  const data=await sharp(file).resize(n,n).ensureAlpha().raw().toBuffer();
  const label=new Uint8Array(area);
  const queue=new Int32Array(area);
  let x0=n,y0=n,x1=0,y1=0;
  function edge(x,y) {
    const sum=[0,0,0];
    for(let i=y-5;i<=y+5;i++)for(let j=x;j<x+4;j++){
      const p=(Math.min(n-1,Math.max(0,i))*n+j)*4;
      for(let c=0;c<3;c++)sum[c]+=data[p+c]/44;
    }
    return sum;
  }
  for(let y=0;y<n;y++){
    const a=edge(0,y),b=edge(n-4,y);
    for(let x=0;x<n;x++){
      const k=x+n*y;
      const u=x/(n-1);
      let hi=-Infinity,lo=Infinity;
      for(let c=0;c<3;c++){
        const d=data[k*4+c]-(a[c]*(1-u)+u*b[c]);
        hi=Math.max(hi,d);lo=Math.min(lo,d);
      }
      // Paint is locally more chromatic than the plaster.
      label[k]=+(Math.max(Math.abs(lo),Math.abs(hi))>17 || hi-lo>10);
    }
  }
  function components(who,min) {
    const marked=new Uint8Array(area);
    for(let s=0;s<area;s++){
      if(marked[s]||label[s]!==who)continue;
      queue[0]=s;marked[s]=1;
      let tail=1;
      for(let i=0;i<tail;i++){
        const p=queue[i];
        for(const k of [p-1,p+1,p-n,p+n]){
          if(label[k]!==who||marked[k]||(p%n===0&&k===p-1)||(p%n===n-1&&k===p+1))continue;
          queue[tail++]=k;marked[k]=1;
        }
      }
      if(tail<min)for(let j=0;j<tail;j++)label[queue[j]]=1-who;
    }
  }
  components(1,38);
  components(0,85);
  for(let k=0;k<area;k++){
    const x=k%n,y=k/n|0,p=k*4;
    if(!label[k]){data.fill(0,p,p+4);continue}
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    // Give subpixel edges back their dark rim after removing the backdrop.
    if(!label[k-n]||!label[k+n]||!label[k-1]||!label[k+1]){
      for(let c=0;c<3;c++)data[p+c]*=.58;
    }
  }
  const bounds=[x0,y0,x1,y1];
  assert(x0>0&&y0>0&&x1<n-1&&y1<n-1,'Cut touches studio edge '+id+' '+bounds);
  return {data,width:n,height:n,channels:4,bounds};
}
