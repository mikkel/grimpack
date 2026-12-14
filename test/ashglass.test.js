"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {gunzipSync} = require("node:zlib");
const {createHash} = require("node:crypto");
const load = file => readFileSync(require.resolve("../assets/ashglass/" + file));
const hash = x => createHash("sha256").update(x).digest("hex");
const sheet = key => gunzipSync(load(key + ".agz"));

test("Ashglass · all 28 poses share the same enamel at both densities", async () => {
  const {readPlates} = await import("../ashglass/relief.mjs");
  const palette = readPlates(sheet("knight")).palette;
  const inks = new Set(Array.from({length:36}, (_,i) => palette.readUIntBE(i*3,3)));
  assert.equal(inks.size,36);
  for (const key of ["knight","bell","vesper","witness","walk","idle"]) {
    for (const factor of [1,2]) {
      const plates = readPlates(sheet(key + (factor === 2 ? "-fine" : "")));
      assert.equal(plates.factor, factor);
      assert.deepEqual(plates.palette, palette);
      const poses = ["idle","walk"].includes(key) ? 12 : 1;
      assert.equal(plates.frames.length, poses);
      assert.equal(new Set(plates.frames.map(hash)).size, poses, key + " poses");
      for (const bytes of plates.frames) {
        let groups=0, invalid=0;
        for (let i=0; i<bytes.length; i+=5) {
          groups |= 1<<bytes[i+4];
          if (bytes[i]>=128*factor || bytes[i+1]>=120*factor || bytes[i+2]>=128*factor ||
              bytes[i+3]>=36 || bytes[i+4]>=20) invalid++;
        }
        assert.equal(invalid,0);
        assert.equal(groups,(1<<(key==="bell" ? 20 : 10))-1);
      }
    }
  }
  assert.throws(() => readPlates(sheet("walk").subarray(0,-1)),/Damaged/);
});

test("Ashglass · closing at the original camera returns to the identical painted pose", async () => {
  const {readPlates,makeRenderer} = await import("../ashglass/relief.mjs");
  const render=makeRenderer(256,2);
  for (const key of ["knight","bell","vesper","walk"]) {
    const model=readPlates(sheet(key));
    const opts={hero:key==="knight" || key==="walk",bell:key==="bell",frame:5,pitch:5,yaw:54};
    const first=hash(render(model,opts));
    assert.notEqual(hash(render(model,{...opts,open:1})),first);
    assert.notEqual(hash(render(model,{...opts,yaw:234})),first);
    assert.equal(hash(render(model,opts)),first);
  }
});

test("Ashglass · the workshop recovers the original 1,440 slices under the moving shell", async () => {
  const {readSections}=await import("../ashglass/sections.mjs");
  const {readPlates}=await import("../ashglass/relief.mjs");
  const walk=readPlates(sheet("walk"));
  const section=readSections(sheet("sections"));
  for (const [frame,bytes] of walk.frames.entries()) {
    let level=-1, pixels;
    for(let i=0; i<bytes.length; i+=5) {
      if(level!==bytes[i+1]) {
        level=bytes[i+1];
        pixels=section.paint(frame, level);
      }
      const p=(bytes[i+2]*128+bytes[i])*4;
      const c=bytes[i+3]*3;
      if(pixels[p]!==walk.palette[c] || pixels[p+1]!==walk.palette[c+1] ||
          pixels[p+2]!==walk.palette[c+2] || pixels[p+3]!==255)
        assert.fail("Section disagrees with shell, pose "+frame+", layer "+level);
    }
  }
  assert.throws(() => readSections(sheet("sections").subarray(0,-1)), /Truncated/);
});

// Record each ordered triangle by its three positions, including repeats.
// The divided GLB has new indices but the exact original world coordinates.
function triangles(name) {
  const file=load(name+".glb");
  const end=20+file.readUInt32LE(12);
  const json=JSON.parse(file.subarray(20,end));
  function bytes(accessor){
    const a=json.accessors[accessor], b=json.bufferViews[a.bufferView];
    const start=end+8+(b.byteOffset || 0)+(a.byteOffset || 0);
    return file.subarray(start,start+b.byteLength);
  }
  const faces=[];
  for(const mesh of json.meshes) {
    const p=mesh.primitives[0],pos=bytes(p.attributes.POSITION),idx=bytes(p.indices);
    const a=json.accessors[p.indices], n=a.componentType===5123 ? 2 : 4;
    assert.ok(a.count>0 && a.count%3===0);
    const vertex=i=>idx.readUIntLE(i*n,n)*12;
    const point=i=>pos.toString("hex",vertex(i),vertex(i)+12);
    for(let i=0;i<a.count;i+=3) faces.push(point(i)+point(i+1)+point(i+2));
  }
  return {names:json.meshes.map(m=>m.name),faces:faces.sort()};
}
test("Ashglass · twenty names, all 29,984 triangles from the intact bell, each once",async()=>{
  const {bellNames}=await import("../tools/ashglass/bell-parts.mjs");
  const source=triangles("bell"),divided=triangles("marked-bell");
  assert.equal(divided.faces.length,29984);
  assert.deepEqual(divided.names,bellNames);
  assert.equal(hash(divided.faces.join("")),hash(source.faces.join("")));
});
