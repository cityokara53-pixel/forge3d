import {R} from './realix/runtime.mjs';
import {png} from './pixels.mjs';
// Periodic height fields generate matching tangent normals and packed occlusion, roughness, metalness.
export async function surfaceMaps(bytes,choices){
  if(choices.length>4)throw Error('Up to four PBR sets');
  const end=20+new DataView(bytes.buffer).getUint32(12,true);
  const d=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  const parts=[bytes.subarray(end+8)];
  let length=parts[0].length;
  d.images??=[];d.textures??=[];
  async function add(rows){
    const data=await png(256,256,i=>rows.subarray(i*768,(i+1)*768));
    const bufferView=d.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length})-1;
    parts.push(data);length+=(data.length+3)&~3;
    const source=d.images.push({mimeType:'image/png',bufferView})-1;
    return d.textures.push({source})-1;
  }
  for(const choice of choices){
    const [name,finish]=choice.split(','),mat=d.materials.find(m=>m.name===name);
    const options={weave:[.86,0,.8],rust:[.72,.88,1.2],wet:[.16,.06,.28],brushed:[.37,.97,.6],stone:[.85,.03,1.6],wood:[.54,.02,.48]};
    if(!mat||!Object.hasOwn(options,finish))throw Error('Use pbr=material,weave|rust|wet|brushed|stone|wood');
    const [rough,metal,strength]=options[finish],N=256;
    const color=new Uint8ClampedArray(3*N*N),orm=color.slice(),normal=color.slice();
    const height=new Float32Array(N*N),at=(x,y)=>height[(x&255)+(y&255)*256];
    const noise=(x,y)=>((Math.imul(73856093,x)^Math.imul(19349663,y)^Math.imul(x*y,83492791))>>>0)/4294967296;
    for(let i=0;i<N*N;i++){
      const x=i%N,y=i>>8,a=x*Math.PI/128,b=y*Math.PI/128,n=noise(x,y);
      const cloud=.5+.2*Math.sin(3*a+2*Math.cos(4*b))+.15*Math.sin(11*b-4*a)+.08*Math.cos(25*a+21*b)+.14*(n-.5);
      height[i]=finish==='weave'?.5+.37*Math.cos(24*a)*Math.cos(24*b)+.12*n:
        finish==='wood'?.47+.24*Math.sin(15*a+4*Math.sin(2*b)+Math.sin(3*a))+.13*n:
        finish==='brushed'?.56+.22*Math.sin(83*b)+.09*n:finish==='wet'?.2+cloud*.6:cloud;
    }
    for(let i=0;i<N*N;i++){
      const x=i%N,y=i>>8,h=height[i],dx=strength*(at(x-1,y)-at(x+1,y)),dy=strength*(at(x,y+1)-at(x,y-1)),l=127/Math.hypot(dx,dy,1);
      const rust=finish==='rust'?Math.min(1,Math.max(0,(h-.5)*6)):0;
      normal.set([128+dx*l,128+dy*l,128+l],i*3);
      orm.set([204+60*h,255*(rough*(1.18-.38*h)+rust*.18),255*metal*(1-rust)],i*3);
      const v=183+78*h;color.set([v,v*(1-.68*rust),v*(1-.88*rust)],i*3);
    }
    const pbr=mat.pbrMetallicRoughness;
    pbr.metallicFactor=pbr.roughnessFactor=1;
    pbr.baseColorTexture={index:await add(color)};
    pbr.metallicRoughnessTexture={index:await add(orm)};
    mat.occlusionTexture={index:pbr.metallicRoughnessTexture.index};
    mat.normalTexture={index:await add(normal)};
  }
  // Accumulate UV derivatives per shared vertex and orthonormalize against its normal.
  const cache=new Map();
  for(const {primitives} of d.meshes)for(const item of primitives){
    if(!d.materials[item.material].normalTexture)continue;
    const a=item.attributes,base=d.accessors[a.POSITION],n=base.count;
    if(!cache.has(a.POSITION)){
      const bin=parts[0],offset=v=>bin.byteOffset+d.bufferViews[v.bufferView].byteOffset+(v.byteOffset||0);
      const v=new Float32Array(bin.buffer,offset(base),8*n);
      const idx=d.accessors[item.indices],ix=new Uint32Array(bin.buffer,offset(idx),idx.count);
      const t=new Float32Array(n*4),b=new Float32Array(n*3);
      for(let j=0;j<ix.length;j+=3){
        const p=ix[j]*8,r=ix[j+1]*8,s=ix[j+2]*8;
        const u1=v[r+6]-v[p+6],u2=v[s+6]-v[p+6],v1=v[r+7]-v[p+7],v2=v[s+7]-v[p+7],det=u1*v2-u2*v1;
        if(Math.abs(det)<1e-12)continue;
        for(let k=0;k<3;k++){
          const x=v[r+k]-v[p+k],y=v[s+k]-v[p+k];
          for(let z=j;z<j+3;z++){
            t[ix[z]*4+k]+=(x*v2-y*v1)/det;
            b[ix[z]*3+k]+=(y*u1-x*u2)/det;
          }
        }
      }
      for(let j=0;j<n;j++){
        const normal=R.unit(Array.from(v.subarray(8*j+3,8*j+6)));
        const vec=Array.from(t.subarray(4*j,4*j+3));
        let tangent=R.sub(vec,R.mul(normal,R.dot(vec,normal)));
        if(R.len(tangent)<1e-6)tangent=R.cross(normal,Math.abs(normal[0])>.7?R.Y:R.X);
        tangent=R.unit(tangent);
        t.set(tangent,j*4);
        t[j*4+3]=R.dot(R.cross(normal,tangent),b.subarray(j*3,j*3+3))<0?-1:1;
      }
      const bufferView=d.bufferViews.push({buffer:0,byteOffset:length,byteLength:t.byteLength,target:34962})-1;
      parts.push(new Uint8Array(t.buffer));length+=t.byteLength;
      cache.set(a.POSITION,d.accessors.push({bufferView,componentType:5126,count:n,type:'VEC4'})-1);
    }
    a.TANGENT=cache.get(a.POSITION);
  }
  d.buffers[0].byteLength=length;
  const j=new TextEncoder().encode(JSON.stringify(d)),span=(j.length+3)&~3;
  const out=new Uint8Array(28+span+length);
  new Uint32Array(out.buffer,0,5).set([0x46546c67,2,out.length,span,0x4e4f534a]);
  out.fill(32,20,20+span);out.set(j,20);
  new Uint32Array(out.buffer,20+span,2).set([length,0x004e4942]);
  let off=28+span;
  for(const p of parts){out.set(p,off);off+=(p.length+3)&~3}
  return out;
}
