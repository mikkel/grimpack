// Helpers for the single-material, indexed Idol casts used by Ashglass.
// Keep skinning, animation, UVs and buffer alignment intact when changing paint.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { unpackGlb } from '../../node_modules/nanoodle/src/gltf-scene.mjs';

export function cast(filename) {
  const {json, bin} = unpackGlb(readFileSync(filename));
  assert.equal(json.meshes.length, 1, 'Expected one uncut Idol mesh');
  const [primitive] = json.meshes[0].primitives;
  assert.equal(json.meshes[0].primitives.length, 1);
  assert.equal(primitive.mode ?? 4, 4);
  const views = json.bufferViews.map(v => {
    assert.equal(v.buffer, 0);
    const start = v.byteOffset ?? 0;
    return Buffer.from(bin.subarray(start, start + v.byteLength));
  });
  function array(i) {
    const a = json.accessors[i], v = views[a.bufferView];
    assert.ok(!a.sparse && !json.bufferViews[a.bufferView].byteStride);
    const dim = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4}[a.type];
    const T = {5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array}[a.componentType];
    assert.ok(T && dim, 'Unsupported mesh attribute');
    return new T(v.buffer, v.byteOffset + (a.byteOffset ?? 0), a.count * dim);
  }
  const attr = primitive.attributes;
  const base = json.materials[primitive.material].pbrMetallicRoughness.baseColorTexture.index;
  const albedo = json.images[json.textures[base].source];
  function save(path) {
    let size = 0;
    const chunks = [];
    for (const [i, bytes] of views.entries()) {
      const pad = (4 - bytes.length % 4) % 4;
      json.bufferViews[i] = {...json.bufferViews[i], buffer:0, byteOffset:size, byteLength:bytes.length};
      chunks.push(bytes, Buffer.alloc(pad));
      size += bytes.length + pad;
    }
    json.buffers = [{byteLength:size}];
    const meta = Buffer.from(JSON.stringify(json));
    const spaces = Buffer.alloc((4 - meta.length % 4) % 4, 32);
    const header = Buffer.alloc(20), data = Buffer.alloc(8);
    const length = meta.length + spaces.length;
    header.write('glTF'); header.writeUInt32LE(2, 4);
    header.writeUInt32LE(28 + length + size, 8);
    header.writeUInt32LE(length, 12); header.write('JSON',16);
    data.writeUInt32LE(size, 0); data.write('BIN',4);
    writeFileSync(path, Buffer.concat([header,meta,spaces,data,...chunks]));
  }
  return {json, views, albedo, primitive, save, array, positions:array(attr.POSITION),
    normals:array(attr.NORMAL), uv:array(attr.TEXCOORD_0), indices:array(primitive.indices),
    bounds:json.accessors[attr.POSITION]};
}
