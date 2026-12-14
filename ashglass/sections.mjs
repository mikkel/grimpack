// A series of runs from each of the 128 rows of the original layer. Color
// indices point at the same 36 inks as the three-dimensional stage.
export function readSections(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0)!==0x4147020c) throw Error('Unknown section sheet');
  const frames=[], rgba=new Uint8ClampedArray(128*128*4);
  let at=112;
  for(let i=0;i<12*120;i++){
    const size=view.getUint16(at,true);
    at+=2;
    frames.push(bytes.subarray(at,at+size));
    at+=size;
  }
  if(at!==bytes.length)throw Error('Truncated sections');
  function paint(frame,layer) {
    const data=frames[frame*120+layer];
    rgba.fill(0);
    for(let i=0;i<data.length;){
      let p=4*(data[i]+256*data[i+1]);
      const n=data[i+2];
      i+=3;
      for(let j=0;j<n;j++){
        const c=4+3*data[i++];
        rgba[p++]=bytes[c];rgba[p++]=bytes[c+1];rgba[p++]=bytes[c+2];rgba[p++]=255;
      }
    }
    return rgba;
  }
  return {paint};
}
