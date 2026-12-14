// The short film and its links use the same controls and cut points.
const ease=(v,a,b)=>{const k=Math.max(0,Math.min(1,(v-a)/(b-a)));return k*k*(3-2*k)};
export const shots=[
  // Pause in the hollow, then return to the frame before the first shove.
  {id:'knight',fight:'knell',yaw:54,count:86,pose:t=>[
    115*ease(t,0,.8)-48*ease(t,.78,.98),ease(t,.17,.53)*(1-ease(t,.82,.98))]},
  {fight:'knell',from:402,to:447},
  {id:'bell',fight:'knell',yaw:104,count:64,pose:t=>[
    -127*ease(t,0,.98),ease(t,.08,.42)*(1-ease(t,.82,.99))]},
  {fight:'knell',from:447,to:505},
  // Start and end on the registered hand, before its living cuts separate.
  {id:'hand',fight:'grasp',count:54,pose:t=>[
    -120*ease(t,0,.62)+120*ease(t,.65,.99),ease(t,.06,.51)*(1-ease(t,.68,.96))]},
  {fight:'grasp',from:337,to:401},
  {id:'vesper',fight:'vesper',yaw:91,count:72,pose:t=>[
    -71+71*ease(t,0,.79),ease(t,.13,.77)]},
  {fight:'vesper',from:2339,to:2376},
  {fight:'fall',from:2376,to:2540}
];

let count=0;
export const turns=[];
for(const shot of shots){
  shot.start=count;
  count+=shot.id?shot.count*2:shot.to-shot.from;
  if(shot.id)turns.push(shot);
}
export const duration=count/60;
export function moment(time) {
  // VP9 timestamps are rounded to milliseconds. Restore the intended
  // boundary before looking up one of the thirty camera poses per second.
  const n=Math.max(0,Math.min(count-1,Math.floor(time*60+.031)));
  const i=shots.findLastIndex(shot=>shot.start<=n);
  const shot=shots[i],subject=turns.findLast(item=>item.start<=n);
  const params=new URLSearchParams({art:'ashglass',fight:shot.fight,impact:1});
  const fight='../?'+params;
  params.set('layers',1);
  if(shot.id){
    const frame=Math.floor((n-shot.start)/2);
    const [angle,k]=shot.pose(frame/(shot.count-1));
    params.set('relic',shot.id);
    if(shot.id==='hand'){
      params.set('turn',3*Math.round(angle/3));
      params.set('split',Math.round(100*k));
    }else{
      // Keep the local camera and the shared turn separate so the other
      // actors in the shot stay at their recorded angles too.
      params.set('yaw',shot.yaw);
      params.set('turn',Math.round(angle));
      params.set('split',Math.round(135*k));
    }
  }else if(subject.id==='bell'){
    params.set('relic','bell');params.set('yaw',subject.yaw);params.set('split',120);
  }
  return {subject:subject.id,scene:shot.fight,pose:!!shot.id,inspect:'../?'+params,fight};
}
