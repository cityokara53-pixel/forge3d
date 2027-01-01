import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld} from './worlds.mjs';
import {compileJob} from './v3.mjs';
import {R,Exchange} from './realix/runtime.mjs';

for(const preset of ['forest','mountains','metropolis','ocean','fire','explosion','rain','snow']){
  test(preset+' produces repeatable, bounded, animated geometry',()=>{
    const base=makeWorld(preset);
    assert.equal(makeWorld(preset),base);
    assert.notEqual(makeWorld(preset,new URLSearchParams('seed=2')),base);
    for(const search of ['','weather=snow&sky=night&seed=4294967295','weather=rain&seed=0&sky=sunset']){
      const q=new URLSearchParams(search);
      const src=makeWorld(preset,q);
      assert.ok(src.length<48000);
      const {s,m,w,report}=compileJob(src.replace(/^key .+$/gm,''),q);
      assert.ok(report.triangles>1000 && m.tris<100000);
      const keys=src.match(/^key .+$/gm);
      assert.ok(keys.length>=2 && keys.length<1024);
      const tracks=new Map();
      for(const line of keys){
        const [,id,time,...values]=line.split(' ');
        assert.ok(s.objects.some(o=>o.name===id));
        assert.equal(values.length,6);
        assert.ok(values.every(x=>Number.isFinite(Number(x))));
        assert.ok(+time>=0 && +time<=s.duration);
        assert.ok(+time>(tracks.get(id)??-1));
        tracks.set(id,+time);
      }
      for(const time of tracks.values())assert.equal(time,s.duration);
      const model=Exchange.glb(s,m,w);
      assert.equal(new DataView(model.buffer).getUint32(0,true),0x46546c67);
      assert.ok(R.write(s).length<48000);
    }
  });
}
test('unrecognized names pass through, invalid world options are rejected',()=>{
  assert.equal(makeWorld('house'),null);
  for(const s of ['seed=4294967296','seed=-1','seed=x','sky=none','weather=hail'])
    assert.throws(()=>makeWorld('ocean',new URLSearchParams(s)));
});
