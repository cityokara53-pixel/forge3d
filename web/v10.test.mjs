import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {sequence,sampleTrack} from '../realix/sequence.mjs';
import {v10Service} from './v10.mjs';
const library={pendulum:readFileSync('realix/pendulum.rlx','utf8'),car:readFileSync('web/realix/car.rlx','utf8'),marble:readFileSync('realix/bench/scenes/marble.rlx','utf8')};
const app=v10Service(null,library,'',async url=>new Response(readFileSync(url.includes('model.')?'examples/amir-hd/'+url.split('/').at(-1):'examples/Amir.glb')));
const request=(path,init)=>new Request('https://example.org/v10/'+path,init);
const call=(path,init)=>app.fetch(request(path,init));
async function bytes(res){assert.equal(res.status,200);return new Uint8Array(await res.arrayBuffer())}
function doc(data){
  const v=new DataView(data.buffer);
  assert.equal(v.getUint32(8,true),data.length);
  return JSON.parse(new TextDecoder().decode(data.subarray(20,20+v.getUint32(12,true))));
}
test('Realix expansion, conditional, recursion and interpolation',()=>{
  const a=sequence('let yes 2 > 1\nwhen $yes\nrepeat k 2\nlet x $k * 3\nval $x\ndone\ndone');
  assert.equal(a.source,'val 0\nval 3');
  assert.equal(sampleTrack([[0,2],[1,4]],.5)[0],3);
  for(const raw of ['let a 0 / 0','let a $notdefined','repeat i 129\ndone','when 1','define x\nuse x\ndone\nuse x','key ball 0 0','shot 0 1 2 0 3 4 5','repeat k 128\nrepeat i 128\ndone\ndone'])assert.throws(()=>sequence(raw));
});
test('Keyframed GLB, native source and static frame',async()=>{
  const d=doc(await bytes(await call('pendulum.glb')));
  assert.equal(d.scenes[0].extras.shots.length,2);
  assert.equal(d.animations[0].channels.length,4);
  const rlx=await (await call('pendulum.rlx')).text();
  const clone=await call('test.glb',{method:'POST',body:rlx});
  assert.deepEqual(doc(await bytes(clone)),d);
  const frame=doc(await bytes(await call('pendulum.glb?time=1')));
  assert.equal(frame.animations,undefined);
  assert.ok(frame.nodes.find(o=>o.name==='Ball0').matrix);
  const sim=doc(await bytes(await call('marble.glb?duration=1')));
  assert.ok(sim.animations[0].channels.length>0);
});
test('Maps, normals, glass, export and asset report',async()=>{
  const d=doc(await bytes(await call('car.glb?pbr=Paint,wet&pbr=Tire,stone')));
  assert.equal(d.images.length,6);
  assert.ok(d.meshes.some(x=>x.primitives[0].attributes.TANGENT!==undefined));
  assert.ok(d.extensionsUsed.includes('KHR_materials_transmission'));
  const report=await (await call('make.json?prompt=red+car')).json();
  assert.equal(report.preset,'car');assert.ok(report.triangles>100);
  assert.equal((await call('make.glb?prompt=unknown')).status,400);
  assert.equal((await call('car.glb?pbr=Paint,none')).status,400);
  for(const fmt of ['obj','stl','usda'])assert.ok((await bytes(await call('car.'+fmt))).length>100);
});
test('Character and public HTML route',async()=>{
  const d=doc(await bytes(await call('make.glb?prompt=man+walking')));
  assert.equal(d.asset.extras.actor.motion,'walk');
  assert.ok(d.animations[0].channels.length>0);
  const html=await (await call('amir.html?motion=talk&export=mp4')).text();
  assert.match(html,/amir.glb/);assert.match(html,/player.js/);
  assert.equal((await call('amir.glb?motion=run&rig=0')).status,400);
});
test('All environments render to animated files, static samples and reports',async()=>{
  for(const key of ['forest','metropolis','mountains','ocean','fire','explosion','rain','snow']){
    const d=doc(await bytes(await call(key+'.glb')));
    assert.ok(d.animations[0].channels.length>0,key);
    const report=await (await call(key+'.json?time=2.5')).json();
    assert.ok(report.ok,key);
  }
});
test('Self-contained Worker retains all routes',async()=>{
  const src=execFileSync(process.execPath,['web/build.mjs'],{maxBuffer:6000000});
  const worker=(await import('data:text/javascript;base64,'+src.toString('base64'))).default;
  for(const url of ['/','/v10/motor.glb','/v10/player.js','/v3/room.json','/v1/scout.glb']){
    const res=await worker.fetch(new Request('https://example.org'+url));
    assert.equal(res.status,200,url);
  }
});
