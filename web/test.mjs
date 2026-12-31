import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import app from './worker.mjs';
import { generate } from './mesh.mjs';
import { recipe } from './links.mjs';

const call=(path,init)=>app.fetch(new Request('https://example.org'+path,init));
function decode(bytes) {
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u=i=>d.getUint32(i,true);
  assert.equal(u(0),0x46546c67);
  assert.equal(u(4),2);
  assert.equal(u(8),bytes.length);
  assert.equal(u(16),0x4e4f534a);
  const end=20+u(12);
  const json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  assert.equal(u(end+4),0x004e4942);
  assert.equal(u(end),json.buffers[0].byteLength);
  assert.equal(end+8+u(end),bytes.length);
  const array=i=>{
    const a=json.accessors[i],view=json.bufferViews[a.bufferView];
    const type=a.componentType===5126 ? Float32Array : Uint16Array;
    return new type(bytes.buffer,bytes.byteOffset+end+8+view.byteOffset,view.byteLength/type.BYTES_PER_ELEMENT);
  };
  for (const m of json.meshes) {
    const {attributes,indices}=m.primitives[0];
    const xyz=array(attributes.POSITION), normals=array(attributes.NORMAL), idx=array(indices);
    assert.equal(xyz.length,normals.length);
    assert.equal(idx.length%3,0);
    assert.ok(idx.every(n=>3*n<xyz.length));
    assert.ok(xyz.every(Number.isFinite));
    for (let j=0;j<normals.length;j+=3)
      assert.ok(Math.abs(Math.hypot(normals[j],normals[j+1],normals[j+2])-1)<1e-5);
  }
  return json;
}
test('default downloads are deterministic, reusable GLBs',async()=>{
  for (const name of ['vase','starter','scout']) {
    const route='/v1/'+name+'.glb';
    const r=await call(route);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('content-type'),'model/gltf-binary');
    assert.match(r.headers.get('content-disposition'),/attachment/);
    const payload=new Uint8Array(await r.arrayBuffer()), doc=decode(payload);
    if (name==='scout') {
      assert.equal(doc.nodes.filter(n=>n.mesh!=null).length,95);
      assert.ok(doc.meshes.length<95);
    }
    assert.deepEqual(payload,new Uint8Array(await (await call(route)).arrayBuffer()));
  }
});
test('a link produces distinct editable parts, transforms and PBR colors',async()=>{
  const pieces=['b,ff0000,0,.5,0,.9,1,1,.1,0,90,0,.7,.22','s,ffffff,1,2,3,.2,.4,.8',
    'k,009f90,0,1,0,.6,.4,.6,.25','c,333333,1,0,0,1,.2,1','t,aa7700,1,0,0,1,.08,1','p,122233,2,2,0,1,2,1'];
  const bytes=new Uint8Array(await (await call('/v1/Props.glb?p='+pieces.join('~'))).arrayBuffer());
  const d=decode(bytes);
  assert.equal(d.nodes.length,6);
  assert.deepEqual(d.nodes[1].translation,[1,2,3]);
  assert.equal(d.materials[0].pbrMetallicRoughness.roughnessFactor,.22);
  assert.deepEqual(d.materials[0].pbrMetallicRoughness.baseColorFactor,[1,0,0,1]);
  assert.ok(Math.abs(d.nodes[0].rotation[1]-Math.SQRT1_2)<1e-6);
  assert.deepEqual(bytes,generate(recipe('Props',pieces.join('~'))));
});
test('custom preset paints do not mutate subsequent requests',async()=>{
  const get=async suffix=>decode(new Uint8Array(await (await call('/v1/vase.glb'+suffix)).arrayBuffer()));
  const changed=await get('?paint=0000ff'), original=await get('');
  assert.notDeepEqual(original.materials,changed.materials);
  assert.deepEqual(changed.materials[0].pbrMetallicRoughness.baseColorFactor,[0,0,1,1]);
});
test('POST accepts a complete JSON scene and enforces limits',async()=>{
  const post=body=>call('/v1/Example.glb',{method:'POST',body,headers:{'content-type':'application/json'}});
  const text=readFileSync(new URL('../examples/vase.json',import.meta.url),'utf8');
  assert.equal(decode(new Uint8Array(await (await post(text)).arrayBuffer())).nodes.length,5);
  for (const invalid of ['{','{}',' '.repeat(99000),'{"objects":[{"type":"box","repeat":{"count":1024}}]}'])
    assert.equal((await post(invalid)).status,400);
});
test('bad geometry, strings, paths and duplicate inputs fail explicitly',async()=>{
  for (const path of ['?p=','?p=b,zzzzzz,0,0,0,1,1,1','?p=t,112233,0,0,0,1,2,1','?p=b,222222,1,0,0,1,1,1,1',
    '?p=constructor,112233,0,0,0,1,2,1','?p=s,111111,0,0,0,1,1,-1','?quality=max','?paint=ff00ff&paint=112233']) {
    const r=await call('/v1/scout.glb'+path);
    assert.equal(r.status,400);assert.ok((await r.json()).error);
  }
  assert.equal((await call('/v1/x%0D.glb')).status,404);
  assert.equal((await call('/v1/scout.glb?'+'.'.repeat(9000))).status,414);
  assert.equal((await call('/v1/scout.glb',{method:'DELETE'})).status,405);
});
test('character changes preserve binary geometry, embedded textures and face material', async()=>{
  const {character}=await import('./character.mjs');
  const original=readFileSync(new URL('../examples/Amir.glb',import.meta.url));
  const load=async()=>new Response(original);
  const config=new URLSearchParams('height=1.85&outfit=ffc688');
  const bytes=await character(config,load);
  const chunk=b=>20+new DataView(b.buffer,b.byteOffset).getUint32(12,true);
  const doc=b=>JSON.parse(new TextDecoder().decode(b.subarray(20,chunk(b))));
  const before=doc(original), after=doc(bytes);
  assert.deepEqual(bytes.subarray(chunk(bytes)),new Uint8Array(original.subarray(chunk(original))));
  assert.deepEqual(before.materials[0],after.materials[0]);
  assert.equal(after.materials.find(m=>m.name==='Outfit').pbrMetallicRoughness.baseColorFactor[0],1);
  assert.ok(after.nodes.every(n=>n.scale[1]>1));
  for (const opt of ['url=http://example.org','height=0','outfit=qqqqqq'])
    await assert.rejects(()=>character(new URLSearchParams(opt),load),RangeError);
});
