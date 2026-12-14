// Split by triangle centroid. Each triangle occurs exactly once. No rig is needed.
import assert from 'node:assert/strict';
import { cast } from './model.mjs';
import { bellNames, bellPart } from './bell-parts.mjs';
const [source, destination] = process.argv.slice(2);
const {json, views, positions, indices, primitive, array, save} = cast(source);
assert.ok(!json.skins && !json.animations);
const groups = bellNames.map(() => []);
for (let i = 0; i < indices.length; i+=3) {
  const [a,b,c] = indices.subarray(i,i+3);
  const avg = d => (positions[3*a+d] + positions[3*b+d] + positions[3*c+d]) / 3;
  groups[bellPart(avg(0),avg(1),avg(2))].push(a,b,c);
}
assert.equal(groups.flat().length, indices.length);
const types = [1,'SCALAR','VEC2','VEC3','VEC4'];
function attribute(data, size, bounds = false) {
  const a = {componentType: data instanceof Float32Array ? 5126 : 5123, type: types[size],
    count: data.length/size, bufferView: views.length};
  if (bounds) {
    a.min = Array(size).fill(Infinity);
    a.max = Array(size).fill(-Infinity);
    data.forEach((x,i) => {
      a.min[i%size] = Math.min(a.min[i%size],x);
      a.max[i%size] = Math.max(a.max[i%size],x);
    });
  }
  views.push(Buffer.from(data.buffer));
  return json.accessors.push(a) - 1;
}
const original = json.accessors.length;
json.nodes = [];
json.meshes = [];
for (const [i, group] of groups.entries()) {
  const name = bellNames[i], ids = [...new Set(group)];
  assert.ok(ids.length > 0 && ids.length < 65536, 'Recheck cut ' + name);
  const remap = new Map(ids.map((v,j) => [v,j]));
  const attributes = {};
  for (const [key, index] of Object.entries(primitive.attributes)) {
    const original = array(index), size = original.length / (positions.length/3);
    const data = new Float32Array(ids.length*size);
    ids.forEach((v,k) => data.set(original.subarray(v*size,(v+1)*size), k*size));
    attributes[key] = attribute(data, size, key === 'POSITION');
  }
  const triangles = attribute(Uint16Array.from(group,v => remap.get(v)), 1);
  json.meshes.push({name, primitives:[{attributes, indices:triangles, material:primitive.material, mode:4}]});
  json.nodes.push({name, mesh:i});
}
json.scenes = [{nodes:groups.map((_,i) => i)}];
json.scene = 0;
// Drop the old full-mesh buffers now the 20 pieces own those triangles.
json.accessors.splice(0,original);
for (const mesh of json.meshes) {
  const p = mesh.primitives[0];
  p.indices -= original;
  for (const key in p.attributes) p.attributes[key] -= original;
}
const kept = [...json.images, ...json.accessors];
const pieces = kept.map(r => views[r.bufferView]);
json.bufferViews = kept.map(r => json.bufferViews[r.bufferView]);
kept.forEach((r,i) => { r.bufferView = i; });
views.splice(0,views.length,...pieces);
save(destination);
console.log(bellNames.length, 'pieces,', indices.length/3, 'triangles');
