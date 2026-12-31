import { R,Exchange } from './realix/runtime.mjs';
import { png } from './pixels.mjs';

// Orthographic ray tracing for agent inspection. One mirror bounce, one shadow ray.
export function trace(s,m,w,width,angles){
  const {add,sub,mul,cross,dot,unit}=R;
  if(m.tris>100000)throw Error('Ray preview limit is 100000 triangles. Use .html for larger scenes');
  const buf=Exchange.binary(s,m,w), f=new Float32Array(buf),u=new Uint32Array(buf);
  const offset=3+u[1]*6, faces=u[2],order=Uint32Array.from({length:faces},(_,i)=>i);
  const vertex=(i,k)=>3+u[offset+11*i+k]*6;
  const coords=(i)=>[f[i],f[i+1],f[i+2]];
  const bounds=new Float32Array(faces*6);
  for(let i=0;i<faces;i++)for(let d=0;d<3;d++){
    const a=f[vertex(i,0)+d],b=f[vertex(i,1)+d],c=f[vertex(i,2)+d];
    bounds[6*i+d]=Math.min(a,b,c);bounds[6*i+d+3]=Math.max(a,b,c);
  }
  function build(l,r){
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
    for(let k=l;k<r;k++)for(let d=0;d<3;d++){
      lo[d]=Math.min(lo[d],bounds[order[k]*6+d]);hi[d]=Math.max(hi[d],bounds[order[k]*6+d+3]);
    }
    const node={lo,hi,l,r};
    if(r-l>10){
      const dims=sub(hi,lo),axis=dims.indexOf(Math.max(...dims)),mid=(r+l)>>1;
      const centroid=i=>bounds[i*6+axis]+bounds[i*6+axis+3];
      order.subarray(l,r).sort((a,b)=>centroid(a)-centroid(b));
      node.a=build(l,mid);node.b=build(mid,r);
    }
    return node;
  }
  const root=build(0,faces),center=mul(add(root.lo,root.hi),.5),extent=R.len(sub(root.hi,root.lo)),eps=extent*0.00003;
  const light=unit([-.55,.86,.64]);
  let remaining=24000000;
  function cast(p,d,shadow=false){
    const inv=d.map(v=>1/(v||1e-18));
    let near=Infinity,result=null;
    function visit(node){
      if(--remaining<0)throw Error('Ray budget exceeded. Reduce size or scene complexity');
      let start=eps,end=near;
      for(let j=0;j<3;j++){
        const l=(node.lo[j]-p[j])*inv[j],h=(node.hi[j]-p[j])*inv[j];
        start=Math.max(start,Math.min(l,h));end=Math.min(end,Math.max(l,h));
        if(start>end)return;
      }
      if(node.a){visit(node.a);if(!shadow||!result)visit(node.b);return}
      for(let k=node.l;k<node.r;k++){
        const i=order[k],a=vertex(i,0),b=vertex(i,1),c=vertex(i,2);
        const x=f[b]-f[a],y=f[b+1]-f[a+1],z=f[b+2]-f[a+2];
        const X=f[c]-f[a],Y=f[c+1]-f[a+1],Z=f[c+2]-f[a+2];
        const h=d[1]*Z-d[2]*Y,g=d[2]*X-d[0]*Z,j=d[0]*Y-d[1]*X,det=x*h+y*g+z*j;
        if(Math.abs(det)<1e-14)continue;
        const A=p[0]-f[a],B=p[1]-f[a+1],C=p[2]-f[a+2];
        const v=(A*h+B*g+C*j)/det;if(v<0||v>1)continue;
        const l=B*z-C*y,q=C*x-A*z,t=A*y-B*x;
        const r=(l*d[0]+q*d[1]+t*d[2])/det;if(r<0||v+r>1)continue;
        const distance=(X*l+Y*q+Z*t)/det;
        if(distance<=eps||distance>=near)continue;
        if(shadow){result=true;return}
        near=distance;
        result={i,a,b,c,v,r,distance};
      }
    }
    visit(root);return result;
  }
  function shade(p,d,bounce){
    const hit=cast(p,d);
    if(!hit){
      const sky=.35+.48*d[1]+1.3*Math.max(0,dot(light,d))**14;
      return bounce?[.85*sky,.96*sky,1.12*sky]:[.048,.068,.092];
    }
    const {i,a,b,c,v,r,distance}=hit,base=offset+11*i+3;
    let n=unit([3,4,5].map(j=>(1-v-r)*f[a+j]+v*f[b+j]+r*f[c+j]));
    if(dot(n,d)>0)n=mul(n,-1);
    const point=add(add(p,mul(d,distance)),mul(n,eps*2)),metal=f[base+3],rough=f[base+4];
    const diffuse=Math.max(0,dot(n,light)),lit=diffuse>0&&!cast(point,light,true);
    const reflected=sub(d,mul(n,2*dot(n,d)));
    const spec=lit?Math.max(0,dot(reflected,light))**(5+110*(1-rough)**3):0;
    const mirror=!bounce&&metal>.15?shade(point,reflected,true):[0,0,0];
    return coords(base).map((albedo,j)=>albedo*(.27+.16*n[1]+(lit?diffuse*1.03:0)+metal*mirror[j]*(1-rough))+.36*spec+f[base+5+j]);
  }
  const cameras=angles.map(angle=>{
    const a=angle*Math.PI/180,eye=unit([Math.sin(a),.31,Math.cos(a)]),right=unit(cross([0,1,0],eye));
    return {d:mul(eye,-1),right,up:cross(eye,right),pos:add(center,mul(eye,extent))};
  });
  const rows=[];
  for(let y=0;y<width;y++){
    const row=new Uint8ClampedArray(width*3*angles.length);let k=0;
    for(const {d,right,up,pos} of cameras)for(let x=0;x<width;x++){
      const p=add(pos,mul(add(mul(right,x+.5-width/2),mul(up,width/2-y-.5)),extent*1.04/width));
      for(const c of shade(p,d,false))row[k++]=255*Math.max(0,c/(1+.38*c))**.4545;
    }
    rows.push(row);
  }
  return png(width*angles.length,width,i=>rows[i]);
}
