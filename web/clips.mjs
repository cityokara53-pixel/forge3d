import {R,Exchange} from './realix/runtime.mjs';
import {sampleTrack} from '../realix/sequence.mjs';

function clipRotation(m,scale,previous){
  const a=(i,j)=>m[j*4+i]/scale[j],d=[a(0,0),a(1,1),a(2,2)],trace=d[0]+d[1]+d[2];
  let q=[0,0,0,0];
  if(trace>0){
    let f=2*Math.sqrt(1+trace);
    q=[(a(2,1)-a(1,2))/f,(a(0,2)-a(2,0))/f,(a(1,0)-a(0,1))/f,f/4];
  }else{
    const i=d.indexOf(Math.max(...d)),j=(i+1)%3,k=(i+2)%3,f=2*Math.sqrt(1+d[i]-d[j]-d[k]);
    q[i]=f/4;q[j]=(a(j,i)+a(i,j))/f;q[k]=(a(k,i)+a(i,k))/f;q[3]=(a(k,j)-a(j,k))/f;
  }
  const n=Math.hypot(...q);
  if(!(n>0))throw Error('Invalid rotation');
  const sign=previous&&q.reduce((s,x,i)=>s+x*previous[i],0)<0?-1:1;
  return q.map(v=>v/n*sign);
}
export function clipAsset(job,track,duration,animate=true){
  const {s,m,w,time}=job;
  const moving=m.groups.filter(g=>!g.o.hidden).map(g=>g.o).filter(o=>track.keys.has(o.name)||o.body?.[0]==='dynamic'||o.spin.some(Boolean));
  for(const name of track.keys.keys()){
    const o=moving.find(o=>o.name===name);
    if(!o||o.body)throw Error('Keys require a visible non-physics object: '+name);
  }
  function at(world,o,t){
    const keys=track.keys.get(o.name);
    if(!keys)return world.matrix(o);
    const v=sampleTrack(keys,t);
    return R.trs(v.slice(0,3),R.rot(v.slice(3)),o.s);
  }
  const active=animate&&moving.length>0;
  if(active&&duration*s.objects.filter(o=>o.body).length**2>2600)throw Error('Reduce duration or physics bodies');
  const world=active?new R.World(s,m):w;
  const base=Exchange.glb(s,m,{matrix:o=>at(world,o,active?0:time)});
  const end=20+new DataView(base.buffer).getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(base.subarray(20,end)));
  const chunks=[base.subarray(end+8)];
  let size=chunks[0].length;
  doc.asset.generator='Forge3D V10 / Realix';
  doc.scenes[0].extras={shots:track.shots,view:s.camera,orbit:s.orbit,light:s.light,duration};
  for(const mat of doc.materials){
    if(s.mats[mat.name]?.finish==='glass'){
      mat.extensions={KHR_materials_transmission:{transmissionFactor:.7},KHR_materials_ior:{ior:1.5}};
      mat.pbrMetallicRoughness.metallicFactor=0;
      doc.extensionsUsed=Object.keys(mat.extensions);
    }
  }
  function accessor(values,width,attrs={}){
    const data=new Uint8Array(new Float32Array(values).buffer);
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length})-1;
    chunks.push(data);size+=data.length;
    return doc.accessors.push({bufferView,componentType:5126,count:values.length/width,type:width===1?'SCALAR':'VEC'+width,...attrs})-1;
  }
  if(active){
    const steps=Math.ceil(duration*30),times=Array.from({length:steps+1},(_,i)=>duration*i/steps);
    if(moving.length*steps>42000)throw Error('Animation sample budget exceeded');
    const frames=moving.map(o=>({o,p:[],r:[]}));
    for(const t of times){
      world.advance(t);
      for(const f of frames){
        const a=at(world,f.o,t);
        if(!a.every(Number.isFinite))throw Error('Unstable motion');
        f.p.push(...a.slice(12,15));
        f.prev=clipRotation(a,f.o.s,f.prev);
        f.r.push(...f.prev);
      }
    }
    const input=accessor(times,1,{min:[0],max:[Math.fround(duration)]});
    const clip={name:s.title,samplers:[],channels:[]};
    for(const {o,p,r} of frames){
      const node=doc.scenes[0].nodes.find(i=>doc.nodes[i].name===o.name),obj=doc.nodes[node];
      delete obj.matrix;obj.scale=o.s;obj.translation=p.slice(0,3);obj.rotation=r.slice(0,4);
      for(const [path,data,width] of [['translation',p,3],['rotation',r,4]]){
        const sampler=clip.samplers.push({input,output:accessor(data,width),interpolation:'LINEAR'})-1;
        clip.channels.push({sampler,target:{node,path}});
      }
    }
    doc.animations=[clip];
  }
  doc.buffers[0].byteLength=size;
  const json=new TextEncoder().encode(JSON.stringify(doc)),h=(json.length+3)&~3;
  const out=new Uint8Array(28+h+size);
  new Uint32Array(out.buffer,0,5).set([0x46546c67,2,out.length,h,0x4e4f534a]);
  out.fill(32,20,20+h);out.set(json,20);new Uint32Array(out.buffer,20+h,2).set([size,0x004e4942]);
  let offset=28+h;
  for(const c of chunks){out.set(c,offset);offset+=c.length}
  return out;
}
