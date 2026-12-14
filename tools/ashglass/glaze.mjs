// Project the six Nanoodle edits back to ONE UV texture before sampling motion.
// The painter can move a highlight but cannot move a vertex or the silhouette.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cast } from './model.mjs';

const [source, folder, output] = process.argv.slice(2);
const {json, positions, normals, indices, uv, views, albedo, bounds, save} = cast(source);
const workflow = JSON.parse(readFileSync(new URL('../../graphs/ashglass/15-black-enamel.noodle-graph.json', import.meta.url)));
const cameras = workflow.nodes.filter(n => n.type === 'render3d');
const middle = bounds.min.map((v,i) => (v + bounds.max[i])/2);
const span = Math.max(...bounds.max.map((v,i) => v - bounds.min[i]));
const side = 1024;
const original = await rgb(views[albedo.bufferView], side);
const pigment = Buffer.from(original);
const point = (v,i,j,k,a,b,c) => v[i]*a + v[j]*b + v[k]*c;
const clamp = n => Math.min(255,Math.max(0,Math.round(n)));
const winning = new Float32Array(side * side);
async function rgb(filename, size) {
  return sharp(filename).resize(size,size).removeAlpha().toColourspace('srgb').raw().toBuffer();
}

// A model may change the margin. Measure the opaque mask and the flat grey
// paper separately. Outliers and tiny islands should not move the registration.
function boundsOf(size, inside) {
  const cols = new Uint32Array(size), rows = new Uint32Array(size);
  for (let y=0; y<size; y++) for(let x=0; x<size; x++) {
    if (inside(y*size+x)) { cols[x]++; rows[y]++; }
  }
  const dense = n => n >= 4;
  const x = cols.findIndex(dense), y = rows.findIndex(dense);
  assert.ok(x>=0 && y>=0,'Empty view');
  return [x,y,cols.findLastIndex(dense)-x+1,rows.findLastIndex(dense)-y+1];
}

// Rasterize either a camera depth buffer or an unwound triangle in UV space.
function raster(coords, stride, size, visit) {
  for (let i=0; i<indices.length; i+=3) {
    const p=indices[i], q=indices[i+1], r=indices[i+2];
    const x=coords[p*stride], y=coords[p*stride+1];
    const ex=coords[q*stride]-x, ey=coords[q*stride+1]-y;
    const fx=coords[r*stride]-x, fy=coords[r*stride+1]-y;
    const det=ex*fy-ey*fx;
    if (Math.abs(det)<1e-8) continue;
    const x0=Math.max(0,Math.ceil(x+Math.min(0,ex,fx)-.5));
    const x1=Math.min(size-1,Math.floor(x+Math.max(0,ex,fx)-.5));
    const y0=Math.max(0,Math.ceil(y+Math.min(0,ey,fy)-.5));
    const y1=Math.min(size-1,Math.floor(y+Math.max(0,ey,fy)-.5));
    for(let py=y0;py<=y1;py++) for(let px=x0;px<=x1;px++) {
      const dx=px+.5-x, dy=py+.5-y;
      const b=(dx*fy-dy*fx)/det, c=(ex*dy-ey*dx)/det, a=1-b-c;
      if (Math.min(a,b,c)>=-1e-7) visit(py*size+px,3*p,3*q,3*r,a,b,c);
    }
  }
}
const texCoords = uv.map(v=>v*side);
for (const {fields:f, id} of cameras) {
  const w = +f.width;
  assert.equal(w,+f.height);
  const proof=await sharp(resolve(folder,'step-'+id+'.png')).ensureAlpha().raw().toBuffer();
  const enamel=await rgb(resolve(folder,'Paint'+f.azimuth+'.png'),w);
  const paper = i => {
    const a=i*3, r=enamel[a], g=enamel[a+1], b=enamel[a+2];
    return Math.max(r,g,b)-Math.min(r,g,b)<17 && g>168 && g<237;
  };
  const [ox,oy,ow,oh]=boundsOf(w,i=>proof[i*4+3]>127);
  const [ex,ey,ew,eh]=boundsOf(w,i=>!paper(i));
  const good = Math.abs(ew/ow-1)<.10 && Math.abs(eh/oh-1)<.10;
  if (!good) { console.warn('Check framing of',id,'using the original texture here.'); continue; }

  const az=+f.azimuth*Math.PI/180, el=+f.elevation*Math.PI/180;
  const c=Math.cos(az), s=Math.sin(az), ce=Math.cos(el), se=Math.sin(el);
  // The Render 3D camera has a vertical 40 degree field of view.
  const lens=w/2/Math.tan(20*Math.PI/180), distance=span*+f.distance;
  const screen=new Float32Array(positions.length);
  const incidence=new Float32Array(positions.length);
  for (let i=0;i<positions.length;i+=3) {
    const x=positions[i]-middle[0],y=positions[i+1]-middle[1],z=positions[i+2]-middle[2];
    const front=s*x+c*z, depth=ce*front+se*y, k=lens/(distance-depth);
    screen[i]=w/2+k*(c*x-s*z); screen[i+1]=w/2-k*(ce*y-se*front); screen[i+2]=depth;
    incidence[i]=ce*(s*normals[i]+c*normals[i+2])+se*normals[i+1];
  }
  const depth=new Float32Array(w*w).fill(-Infinity);
  raster(screen,3,w,(at,i,j,k,a,b,c)=>{
    depth[at]=Math.max(depth[at],point(screen,i+2,j+2,k+2,a,b,c));
  });
  let hits=0;
  raster(texCoords,2,side,(at,i,j,k,a,b,c)=>{
    const facing=point(incidence,i,j,k,a,b,c);
    if(facing<=.13 || facing<=winning[at]*.92) return;
    // Interpolate depth linearly in object space and reproject. At steep
    // angles screen-space affine interpolation would make the trim slide.
    const za=a*(distance-screen[i+2]),zb=b*(distance-screen[j+2]),zc=c*(distance-screen[k+2]);
    const d=za+zb+zc;
    const x=point(screen,i,j,k,za,zb,zc)/d;
    const y=point(screen,i+1,j+1,k+1,za,zb,zc)/d;
    const si=(y|0)*w+(x|0);
    if(proof[si*4+3]<200 || depth[si]-(distance-d)>.005*span) return;
    const u=Math.floor(ex+(x-ox)*ew/ow), v=Math.floor(ey+(y-oy)*eh/oh);
    if(u<0||v<0||u>=w||v>=w) return;
    const dst=3*at, pixel=v*w+u, src=3*pixel;
    const oldL=original[dst]*.3+original[dst+1]*.55+original[dst+2]*.15;
    const newL=enamel[src]*.3+enamel[src+1]*.55+enamel[src+2]*.15;
    if(paper(pixel) && oldL<160) return;
    // Prefer a front-on view. Avoid painting a white paper gap over a dark
    // sleeve or a black line over the face when an edit shifts locally.
    const confidence=facing*(1-Math.min(.68,Math.abs(oldL-newL)/245));
    if(confidence<=winning[at]) return;
    const mix=Math.min(.89,confidence*1.35);
    winning[at]=confidence;
    for(let n=0;n<3;n++){
      const color=original[dst+n]*(1-mix)+enamel[src+n]*mix;
      pigment[dst+n]=clamp(color*1.06+3);
    }
    hits++;
  });
  console.log(id, ow+'×'+oh, '→',ew+'×'+eh, hits, 'visible texels updated');
}
assert.ok(winning.some(x=>x>.45),'No usable paint');
views[albedo.bufferView]=await sharp(pigment,{raw:{width:side,height:side,channels:3}}).png().toBuffer();
albedo.mimeType='image/png';
// Slice 3D samples base color. Downsize the optional relief map for the
// downloadable GLB while keeping the actual mesh and bones at full fidelity.
const relief = json.materials[0].normalTexture;
if (relief) {
  const map=json.images[json.textures[relief.index].source];
  views[map.bufferView]=await sharp(views[map.bufferView]).resize(512,512).png().toBuffer();
  map.mimeType='image/png';
}
save(output);
