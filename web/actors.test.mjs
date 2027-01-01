import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {animateActor} from './actors.mjs';
import {person} from './human.mjs';

function input(q) {
  return person(q,async url=>{
    const file=q.get('hd')==='1'?'amir-hd/'+url.split('/').at(-1):'Amir.glb';
    return new Response(readFileSync(new URL('../examples/'+file,import.meta.url)));
  });
}

function decode(b) {
  const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
  assert.equal(view.getUint32(8,true),b.byteLength);
  const end=20+view.getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(b.subarray(20,end)));
  assert.equal(doc.buffers[0].byteLength,b.byteLength-end-8);
  for (const v of doc.bufferViews) {
    assert.equal((v.byteOffset||0)%4,0);
    assert.ok((v.byteOffset||0)+v.byteLength<=doc.buffers[0].byteLength);
  }
  const floats=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    return new Float32Array(b.buffer,b.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC3:3,VEC4:4}[a.type]));
  };
  return {doc,floats};
}

test('Amir clips preserve the source, bind skeleton and finite normalized animation data',async()=>{
  const base=await input(new URLSearchParams());
  const original=base.slice();
  for (const motion of ['idle','walk','run','wave','jump','talk']) {
    const q=new URLSearchParams({motion,duration:2,face:'angular'});
    const {doc,floats}=decode(animateActor(base,q));
    assert.equal(doc.skins[0].joints.length,17);
    assert.equal(doc.images.length,decode(original).doc.images.length);
    const clip=doc.animations[0];
    assert.equal(clip.name,motion);
    assert.equal(clip.channels.filter(c=>c.target.path==='rotation').length,17);
    const data=new Map();
    for (const {sampler,target} of clip.channels) {
      const {input,output}=clip.samplers[sampler];
      const time=floats(input),track=floats(output);
      const node=doc.nodes[target.node];
      data.set(node.name+' '+target.path,track);
      assert.equal(time[0],0);assert.equal(time.at(-1),2);
      assert.ok(time.every((t,i)=>!i||t>time[i-1]));
      assert.ok(track.every(Number.isFinite));
      if(target.path==='rotation'){
        assert.equal(track.length,4*time.length);
        for(let j=0;j<track.length;j+=4)
          assert.ok(Math.abs(Math.hypot(...track.subarray(j,j+4))-1)<1e-6);
      }
      if(target.path==='weights'){
        const mesh=doc.meshes[node.mesh];
        assert.equal(track.length,time.length*mesh.weights.length);
        for(const p of mesh.primitives) {
          assert.equal(p.targets.length,mesh.weights.length);
          for(const target of p.targets)assert.equal(doc.accessors[target.POSITION].count,
            doc.accessors[p.attributes.POSITION].count);
        }
      }
    }
    assert.ok(Math.max(...data.get('Skin weights'))>.95);
    if(motion==='jump') assert.ok(Math.max(...data.get('Pelvis translation'))>1.2);
    if(motion==='wave') assert.ok(Math.max(...data.get('Hand.L rotation').filter((v,i)=>i%4===2))>.12);
    if(['walk','run'].includes(motion)) assert.ok(Math.max(...data.get('Shin.L rotation').filter((v,i)=>i%4===0))>.22);
  }
  assert.deepEqual(base,original);
});

test('HD talk supports explicit sampled jaw motion and aligned stubble targets',async()=>{
  const q=new URLSearchParams('hd=1&motion=talk&duration=1&mouth=090&face=broad&width=1.2&height=1.8');
  const base=await input(q);
  const {doc,floats}=decode(animateActor(base,q));
  const clip=doc.animations[0];
  for(const name of ['Skin','Teeth','Stubble']) {
    const c=clip.channels.find(c=>c.target.path==='weights'&&doc.nodes[c.target.node].name===name);
    const mesh=doc.meshes[doc.nodes[c.target.node].mesh], labels=mesh.extras.targetNames;
    const jaw=labels.indexOf('JawOpen');
    assert.ok(jaw>=0);
    const w=floats(clip.samplers[c.sampler].output);
    assert.equal(w[jaw],0);assert.equal(w[15*labels.length+jaw],1);assert.equal(w[30*labels.length+jaw],0);
  }
});

test('reject invalid actor requests and allow static faces without skeletons',async()=>{
  const q=new URLSearchParams('rig=0');
  const base=await input(q);
  assert.equal(animateActor(base,new URLSearchParams('motion=none')),base);
  const updated=decode(animateActor(base,new URLSearchParams('motion=none&face=round')));
  assert.ok(!updated.doc.animations && !updated.doc.skins);
  assert.notDeepEqual(updated.floats(0),decode(base).floats(0));
  for (const invalid of ['motion=wave','motion=climb','duration=11','duration=0','duration=nan','mouth=123','motion=talk&mouth=invalid','face=invalid'])
    assert.throws(()=>animateActor(base,new URLSearchParams(invalid)));
});
