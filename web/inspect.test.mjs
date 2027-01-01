import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {person} from './human.mjs';
import {compileJob} from './v3.mjs';
import {Exchange} from './realix/runtime.mjs';
import {inspectAsset, convertAsset} from './inspect.mjs';

function fixture(indices=[0,1,2]) {
  const xyz=new Float32Array([0,0,0, 1,0,0, 0,1,0, 9,0,0]);
  const doc={
    asset:{version:'2.0'}, scenes:[{nodes:[0]}],
    nodes:[{children:[1],translation:[2,3,0]},{
      scale:[-2,1,1],rotation:[0,0,Math.SQRT1_2,Math.SQRT1_2],mesh:0
    }],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
    accessors:[{type:'VEC3',componentType:5126,bufferView:0,count:4},
      {type:'SCALAR',componentType:5121,bufferView:1,count:indices.length}],
    bufferViews:[{buffer:0,byteLength:xyz.byteLength},
      {buffer:0,byteOffset:xyz.byteLength,byteLength:indices.length}],
    buffers:[{byteLength:xyz.byteLength+indices.length}]
  };
  const json=JSON.stringify(doc),header=json.padEnd(Math.ceil(json.length/4)*4);
  const size=xyz.byteLength+Math.ceil(indices.length/4)*4,out=Buffer.alloc(28+header.length+size);
  out.write('glTF');out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(header.length,12);out.write('JSON'+header,16);
  out.writeUInt32LE(size,20+header.length);out.write('BIN',24+header.length);
  out.set(new Uint8Array(xyz.buffer),28+header.length);
  out.set(indices,28+header.length+xyz.byteLength);
  return out;
}
const text=(data,ext)=>new TextDecoder().decode(convertAsset(data,ext));

test('interleaved Realix geometry preserves nested matrices and instance counts',()=>{
  const {s,m,w,report}=compileJob('material A 22bb44 .1 .3\nobject Pair 3 2 0\narray 2 3 0 0 box A 0 0 0 1 1 1 .04\nend',new URLSearchParams());
  const bytes=Exchange.glb(s,m,w),r=inspectAsset(bytes);
  assert.equal(r.triangles,report.triangles);
  assert.equal(r.triangles,r.uniqueTriangles*2);
  assert.equal(r.parts,2);
  assert.equal(r.topology.openEdges,0);
  assert.equal(r.topology.nonManifoldEdges,0);
  assert.equal(r.topology.windingConflicts,0);
  assert.deepEqual(r.dimensionsMetres,[4,1,1]);
  assert.ok(r.warnings.some(w=>w.includes('Y=0')));
  const obj=text(bytes,'obj');
  assert.equal(obj.match(/^v /gm).length,r.vertices);
  assert.equal(obj.match(/^f /gm).length,r.triangles);
  const offset=obj.split(/^o /m)[2].match(/^f (.*)$/m)[1].split(' ').map(Number);
  assert.ok(offset.every(x=>x>r.uniqueVertices));
  assert.equal(convertAsset(bytes,'stl').length,84+50*r.triangles);
  assert.equal(text(bytes,'usda').match(/def Mesh /g).length,2);
});

test('TRS, negative winding and metric units survive static conversions',()=>{
  const bytes=fixture(), r=inspectAsset(bytes);
  assert.equal(r.topology.openEdges,3);
  assert.equal(r.topology.unreferencedVertices,1);
  assert.ok(Math.abs(r.surfaceAreaM2-1)<1e-12);
  assert.ok(Math.abs(r.bounds.lo[1]-1)<1e-12);
  assert.match(text(bytes,'obj'),/v 2 3 0\nv 2 1 0\nv 1 3 0\n.*\nf 1 3 2/);
  const usd=text(bytes,'usda');
  assert.match(usd,/^#usda 1.0/);
  assert.ok(usd.includes('faceVertexIndices = [0,2,1]'));
  assert.ok(usd.includes('metersPerUnit = 1'));
  const stl=new DataView(convertAsset(bytes,'stl').buffer);
  assert.equal(stl.getUint32(80,true),1);
  assert.equal(stl.getFloat32(92,true),1);
  assert.equal(stl.getFloat32(96,true),2);
  assert.equal(stl.getFloat32(100,true),3);
});
test('edge incidence, winding, invalid index and unsupported formats',()=>{
  assert.equal(inspectAsset(fixture([0,1,2, 0,1,2])).topology.windingConflicts,3);
  const r=inspectAsset(fixture([0,1,2, 0,1,2, 2,1,0, 0,0,0]));
  assert.equal(r.topology.nonManifoldEdges,3);
  assert.equal(r.topology.degenerateTriangles,1);
  assert.throws(()=>inspectAsset(fixture([0,1,4])),/index/);
  assert.throws(()=>convertAsset(fixture(),'fbx'),/Unknown/);
});
test('Amir HD can skip edge analysis without losing bind pose metrics',async()=>{
  const bytes=await person(new URLSearchParams('hd=1'),async url=>
    new Response(readFileSync(new URL('../examples/amir-hd/'+url.split('/').at(-1),import.meta.url))));
  const report=inspectAsset(bytes);
  assert.equal(report.joints,17);
  assert.ok(report.textures>=10);
  assert.equal(report.topology.checked,false);
  assert.equal(report.topology.openEdges,null);
  assert.ok(report.dimensionsMetres[1]>1.7);
});
