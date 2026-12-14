// Grave Bell A from The Penitents. Positions are in the original cast's
// coordinate frame. Use the exact same partitions on both sides of a cut.
export const bellNames = [
  'Footing','Tongue','Bowl','Yoke','Collar','Crown','West rib','East rib',
  ...['Pier','Capital','Pinnacle'].flatMap(name=>[1,2,3,4].map(i=>name+'-'+i))
];
export function bellPart(x,y,z){
  if(y<-.421)return 0;
  const a=Math.abs(z), b=Math.abs(x);
  if(Math.min(a,b)>.109 && Math.hypot(a,b)>(y<.19?.198:.180)){
    const side=(z>0?2:0)+((x<0)!==(z>0)?1:0);
    return 8+side+(y>.357?8:y>.135?4:0);
  }
  if(y<-.145&&Math.hypot(x,z)<.077)return 1;
  if(y<.184)return 2;
  if(y>.48)return 5;
  if(Math.hypot(x,z)>.096)return z>0?7:6;
  return y>.324?4:3;
}
export function bellVoxel(x,y,z,res=128,layers=120){
  const unit=1.133/(res-2);
  return bellPart((x+.5-res/2)*unit-.0035,1.133*(y+.5)/layers-.559,(z+.5-res/2)*unit-.0015);
}
