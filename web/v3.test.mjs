import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {service,compileJob} from './v3.mjs';
import {person} from './human.mjs';
import {decodeImage,png} from './pixels.mjs';

const upstream=createRequire(import.meta.url)('../realix/bench/core.js');
const library={};
for(const dir of ['realix/bench/scenes','web/realix'])
  for(const name of readdirSync(dir).filter(n=>n.endsWith('.rlx')))
    library[name.split('.')[0]]=read(dir+'/'+name,'utf8');
const app=service(null,library,'');
const call=(p,init)=>app.fetch(new Request('https://test.example/v3/'+p,init));
function doc(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset);
  assert.equal(view.getUint32(0,true),0x46546c67);
  assert.equal(view.getUint32(8,true),bytes.length);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+view.getUint32(12,true))));
}
test('all hosted templates have parity with merged Realix parser and mesh counts',()=>{
  for(const src of Object.values(library)){
    const {m,s}=compileJob(src,new URLSearchParams());
    const original=upstream.parse(src);
    assert.deepEqual(s,original);assert.equal(m.tris,upstream.bake(original).tris);
  }
});
test('uploaded Realix, compact URL, edits and explicit bevel repair',async()=>{
  const source='material A 22aabb .4 .5\nbox A 0 0 0 1 1 1 .5';
  const raw=await call('art.glb',{method:'POST',body:source});
  assert.equal(raw.status,400);
  const recipe=source.replaceAll(' ',',').replaceAll('\n','~');
  const response=await call('art.json?fix=1&edit=Box_1,move,1,0,0&rlx='+recipe);
  const report=await response.json();
  assert.equal(report.repairs.length,1);assert.ok(report.bounds.lo[0]>.49);
  const paint=doc(new Uint8Array(await (await call('car.glb?paint=Paint,ff0000')).arrayBuffer()));
  assert.deepEqual(paint.materials.find(m=>m.name==='Paint').pbrMetallicRoughness.baseColorFactor,[1,0,0,1]);
});
test('physics samples are deterministic and move bodies',async()=>{
  const build=async t=>new Uint8Array(await (await call('marble.glb?time='+t)).arrayBuffer());
  const first=await build(0),later=await build(.3);
  assert.notDeepEqual(doc(first).nodes,doc(later).nodes);assert.deepEqual(later,await build(.3));
});
test('trace three angles and turn the resulting PNG into a relief',async()=>{
  const res=await call('motor.png?views=3&size=60');
  const bytes=new Uint8Array(await res.arrayBuffer());
  const image=await decodeImage(bytes);
  assert.equal(image.w,180);assert.equal(image.h,60);
  const mesh=await call('carving.glb',{method:'POST',headers:{'content-type':'image/png'},body:bytes});
  assert.equal(doc(new Uint8Array(await mesh.arrayBuffer())).meshes.length,1);
  bytes[25]^=2;
  await assert.rejects(()=>decodeImage(bytes));
  assert.equal((await call('bad.glb?map=13~xyz')).status,400);
});
test('bounded image parsing, source size, time and scene rejection',async()=>{
  const data=await png(2,2,i=>Uint8Array.of(255,255,255,0,0,0));
  assert.ok(Math.abs((await decodeImage(data)).at(0,0)-1)<1e-12);
  for(const bad of ['art.glb?rlx=unknown','city.glb?time=100','art.json?rlx=material,M,ff0000,0,.3~array,360,0,0,0,sphere,M,0,0,0,1,1,1','car.glb?edit=Wrong,scale,1,1,1'])
    assert.equal((await call(bad)).status,400);
  assert.equal((await call('huge.glb',{method:'POST',body:'a'.repeat(50000)})).status,400);
});
test('both Amir topologies bind all visible meshes, preserving embedded textures',async()=>{
  for(const hd of [0,1]){
    const load=async url=>new Response(read(hd?'examples/amir-hd/'+url.split('/').at(-1):'examples/Amir.glb'));
    const model=doc(await person(new URLSearchParams('pose=greet&hd='+hd),load));
    assert.equal(model.skins[0].joints.length,17);
    assert.ok(model.images.length>=10);
    for(const mesh of model.meshes)for(const p of mesh.primitives){
      assert.equal(model.accessors[p.attributes.WEIGHTS_0].count,model.accessors[p.attributes.POSITION].count);
    }
  }
});
