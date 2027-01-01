import {R} from './realix/runtime.mjs';

// For internally generated GLBs only. Read the active scene in bind pose.
// Sharing the traversal keeps the diagnostics and export coordinates identical.
function assetGeometry(bytes) {
  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.getUint32(0,true)!==0x46546c67 || data.getUint32(4,true)!==2 ||
      data.getUint32(8,true)!==bytes.length) throw Error('Invalid GLB');
  const end = 20 + data.getUint32(12,true), start = end + 8;
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  function accessor(index, type) {
    const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    const size = {5121:1,5123:2,5125:4,5126:4}[a.componentType];
    const width = {VEC3:3,SCALAR:1}[type] * size;
    const step = v.byteStride ?? width;
    const offset = (v.byteOffset||0) + (a.byteOffset||0) + start;
    if (a.type!==type || !size || a.sparse || (type==='VEC3')!==(a.componentType===5126) ||
        a.count<1 || step<width || offset+(a.count-1)*step+width>bytes.length)
      throw Error('Unsupported generated mesh layout');
    return {count:a.count,offset,step,size};
  }
  function transform(n) {
    if (n.matrix) return n.matrix;
    const [x,y,z,w] = n.rotation || [0,0,0,1];
    return R.trs(n.translation||[0,0,0],[
      1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y), 0,
      2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x), 0,
      2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y), 0,
      0,0,0,1
    ], n.scale||[1,1,1]);
  }
  const parts=[], seen=new Set();
  let triangles=0,vertices=0;
  function walk(id,parent,label,depth) {
    if (depth>64 || seen.has(id)) throw Error('Invalid asset hierarchy');
    seen.add(id);
    const n=doc.nodes[id], matrix=R.mm(parent,transform(n));
    const name=n.name || label;
    const reverse=R.dot(matrix.slice(0,3),R.cross(matrix.slice(4,7),matrix.slice(8,11)))<0;
    if (n.mesh!==undefined) for (const p of doc.meshes[n.mesh].primitives) {
      const pos=accessor(p.attributes.POSITION,'VEC3'), idx=accessor(p.indices,'SCALAR');
      if (idx.count%3 || (p.mode??4)!==4) throw Error('Expected triangles');
      triangles+=idx.count/3;
      vertices+=pos.count;
      if (triangles>620000 || vertices>1800000 || parts.length>=5000)
        throw Error('Expanded mesh budget exceeded');
      parts.push({p,pos,idx,matrix,reverse,name});
    }
    for(const child of n.children||[]) walk(child,matrix,name,depth+1);
  }
  for (const id of doc.scenes[doc.scene??0].nodes) walk(id,R.I(),'Asset',0);
  if (!parts.length) throw Error('No visible geometry');
  function points({pos,matrix:m},fn) {
    for (let i=0,k=pos.offset;i<pos.count;i++,k+=pos.step) {
      const x=data.getFloat32(k,true),y=data.getFloat32(k+4,true),z=data.getFloat32(k+8,true);
      const a=x*m[0]+y*m[4]+z*m[8]+m[12], b=x*m[1]+y*m[5]+z*m[9]+m[13], c=x*m[2]+y*m[6]+z*m[10]+m[14];
      if (!Number.isFinite(a+b+c)) throw Error('Non-finite vertex');
      fn(i,a,b,c);
    }
  }
  function faces({pos,idx,reverse},fn) {
    const get=k=>idx.size===4?data.getUint32(k,true):idx.size===2?data.getUint16(k,true):data.getUint8(k);
    for (let i=0,k=idx.offset;i<idx.count;i+=3,k+=3*idx.step) {
      const a=get(k),b=get(k+idx.step),c=get(k+2*idx.step);
      if (Math.max(a,b,c)>=pos.count) throw Error('Invalid vertex index');
      fn(a,reverse?c:b,reverse?b:c,i/3);
    }
  }
  return {doc,parts,triangles,vertices,points,faces};
}

export function inspectAsset(bytes) {
  const {doc,parts,triangles,vertices,points,faces}=assetGeometry(bytes);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  const warnings=[], unique=new Map();
  let withoutUV=0,withoutNormals=0,unreferencedVertices=0,degenerateTriangles=0,area=0;
  for (const part of parts) {
    const {p}=part;
    unique.set(p.attributes.POSITION+'/'+p.indices,part);
    if (p.attributes.TEXCOORD_0===undefined) withoutUV++;
    if (p.attributes.NORMAL===undefined) withoutNormals++;
    const xyz=new Float64Array(part.pos.count*3),used=new Uint8Array(part.pos.count);
    points(part,(i,x,y,z)=>{
      xyz[i*3]=x;xyz[i*3+1]=y;xyz[i*3+2]=z;
    });
    faces(part,(i,j,k)=>{
      used[i]=used[j]=used[k]=1;
      i*=3;j*=3;k*=3;
      const x=xyz[j]-xyz[i],y=xyz[j+1]-xyz[i+1],z=xyz[j+2]-xyz[i+2];
      const a=xyz[k]-xyz[i],b=xyz[k+1]-xyz[i+1],c=xyz[k+2]-xyz[i+2];
      const twice=Math.sqrt((y*c-z*b)**2+(z*a-x*c)**2+(x*b-y*a)**2);
      if (twice<=1e-16) degenerateTriangles++;
      area+=twice/2;
    });
    for (let i=0;i<used.length;i++) {
      if (!used[i]) {unreferencedVertices++;continue;}
      for (let d=0;d<3;d++) {
        const v=xyz[i*3+d];
        lo[d]=Math.min(lo[d],v); hi[d]=Math.max(hi[d],v);
      }
    }
  }
  const uniqueTriangles=[...unique.values()].reduce((s,t)=>s+t.idx.count/3,0);
  const uniqueVertices=[...unique.values()].reduce((s,t)=>s+t.pos.count,0);
  const checked=uniqueTriangles<=60000 && uniqueVertices<=80000;
  const topology={checked,scope:'unique primitives, local positions rounded to 1 micrometre',
    openEdges:null,nonManifoldEdges:null,windingConflicts:null,degenerateTriangles,unreferencedVertices};
  if (checked) {
    let open=0,nonManifold=0,conflicts=0;
    for (const part of unique.values()) {
      // Merge split normals and UV seams only for incidence counting.
      const weld=new Map(), ids=new Uint32Array(part.pos.count), edges=new Map();
      points({...part,matrix:R.I()},(i,x,y,z)=>{
        const key=Math.round(x*1e6)+','+Math.round(y*1e6)+','+Math.round(z*1e6);
        if (!weld.has(key)) weld.set(key,weld.size);
        ids[i]=weld.get(key);
      });
      function add(a,b) {
        const edge=Math.min(a,b)*part.pos.count+Math.max(a,b);
        // Preserve orientation of the first two incident faces.
        const prev=edges.get(edge), dir=a<b?1:-1;
        edges.set(edge,prev===undefined?dir:Math.abs(prev)>1?4:prev===dir?3:2);
      }
      faces(part,(i,j,k)=>{
        const a=ids[i],b=ids[j],c=ids[k];
        if(a!==b && a!==c && b!==c) { add(a,b);add(b,c);add(c,a); }
      });
      for(const incidence of edges.values()) {
        if(Math.abs(incidence)===1) open++;
        if(incidence===3) conflicts++;
        if(incidence===4) nonManifold++;
      }
    }
    Object.assign(topology,{openEdges:open,nonManifoldEdges:nonManifold,windingConflicts:conflicts});
    if (open) warnings.push('Open boundaries detected. Intentional sheets and cutouts may be open.');
    if (nonManifold) warnings.push('More than two faces meet at some edges.');
    if (conflicts) warnings.push('Adjacent faces wind in the same direction along shared edges.');
  } else warnings.push('Edge analysis skipped above 60,000 unique triangles or 80,000 unique vertices.');
  if (withoutUV) warnings.push('Missing UVs on some primitives.');
  if (withoutNormals) warnings.push('Missing normals on some primitives.');
  if (degenerateTriangles) warnings.push('Zero or near-zero area triangles detected.');
  if (unreferencedVertices) warnings.push('Unused vertices found.');
  if (lo[1]>.001) warnings.push('Entire asset is above the Y=0 plane. Check ground contact if intended.');
  const animations=(doc.animations||[]).map(a=>({
    name:a.name||'', channels:a.channels.length,
    endSeconds:Math.max(...a.samplers.map(s=>doc.accessors[s.input].max?.[0]??0))
  }));
  return {ok:true,bytes:bytes.byteLength,parts:parts.length,triangles,vertices,uniqueTriangles,uniqueVertices,
    bounds:{lo,hi},dimensionsMetres:hi.map((v,i)=>v-lo[i]),surfaceAreaM2:area,
    materials:doc.materials?.length||0,textures:doc.textures?.length||0,images:doc.images?.length||0,
    joints:(doc.skins||[]).reduce((n,s)=>n+s.joints.length,0),animations,
    withoutNormals,withoutUV,topology,warnings,
    scope:'Active scene in bind pose. Structural checks do not certify printability or visual quality.'};
}

// Static exchange formats in metres. Material and motion fidelity require GLB.
export function convertAsset(bytes,format) {
  if (!['obj','stl','usda'].includes(format)) throw Error('Unknown static format');
  const {doc,parts,points,faces,triangles}=assetGeometry(bytes);
  const encoder=new TextEncoder();
  if (format==='stl') {
    const out=new Uint8Array(84+triangles*50), data=new DataView(out.buffer);
    out.set(encoder.encode('Forge3D | metres | Y up | bind pose'));
    data.setUint32(80,triangles,true);
    let ptr=84;
    function write(x) { data.setFloat32(ptr,x,true);ptr+=4; }
    for(const part of parts) {
      const xyz=new Float32Array(part.pos.count*3);
      points(part,(i,x,y,z)=>{xyz[i*3]=x;xyz[i*3+1]=y;xyz[i*3+2]=z;});
      faces(part,(i,j,k)=>{
        i*=3;j*=3;k*=3;
        const x=xyz[j]-xyz[i],y=xyz[j+1]-xyz[i+1],z=xyz[j+2]-xyz[i+2];
        const a=xyz[k]-xyz[i],b=xyz[k+1]-xyz[i+1],c=xyz[k+2]-xyz[i+2];
        const nx=y*c-z*b,ny=z*a-x*c,nz=x*b-y*a,r=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
        write(nx/r);write(ny/r);write(nz/r);
        for (const base of [i,j,k]) {write(xyz[base]);write(xyz[base+1]);write(xyz[base+2]);}
        ptr+=2;
      });
    }
    return out;
  }
  let buf='',length=0,base=1;
  const chunks=[];
  function emit(s) {
    buf+=s;
    if(buf.length>=32768 || s==='') {
      const chunk=encoder.encode(buf);
      length+=chunk.length;
      if(length>20*1024*1024) throw Error('Text export exceeds 20 MiB. Reduce instances or use GLB.');
      chunks.push(chunk);
      buf='';
    }
  }
  const fmt=v=>Number(v.toPrecision(8));
  const obj=format==='obj';
  emit(obj?'# Forge3D | metres | Y up | bind pose\n':'#usda 1.0\n(\n    defaultPrim = "Asset"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\ndef Xform "Asset"\n{\n');
  for (const [id,part] of parts.entries()) {
    const name='Part_'+id+'_'+part.name.replace(/[^a-zA-Z0-9_]/g,'_').slice(0,50);
    if (obj) {
      emit('o '+name+'\n');
      points(part,(i,x,y,z)=>emit('v '+fmt(x)+' '+fmt(y)+' '+fmt(z)+'\n'));
      faces(part,(a,b,c)=>emit('f '+(base+a)+' '+(base+b)+' '+(base+c)+'\n'));
      base+=part.pos.count;
    } else {
      const color=doc.materials?.[part.p.material]?.pbrMetallicRoughness?.baseColorFactor||[1,1,1];
      emit('    def Mesh "'+name+'"\n    {\n        uniform token subdivisionScheme = "none"\n');
      emit('        color3f[] primvars:displayColor = [('+color.slice(0,3).map(fmt).join(', ')+')]\n');
      emit('        point3f[] points = [');
      points(part,(i,x,y,z)=>emit((i?', ':'')+'('+fmt(x)+', '+fmt(y)+', '+fmt(z)+')'));
      emit(']\n        int[] faceVertexCounts = ['+'3,'.repeat(part.idx.count/3-1)+'3]\n        int[] faceVertexIndices = [');
      faces(part,(a,b,c,i)=>emit((i?',':'')+a+','+b+','+c));
      emit(']\n    }\n');
    }
  }
  if (!obj) emit('}\n');
  emit('');
  const out=new Uint8Array(length);
  let at=0;
  for(const c of chunks) {out.set(c,at);at+=c.length;}
  return out;
}
