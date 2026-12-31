// Portable, Y-up, metre-scale GLB 2.0 writer. No dependencies or dynamic code evaluation.
const { PI, cos, sin, hypot, min, max } = Math;
const zero = [0, 0, 0];
const encoder = new TextEncoder();
function check(ok, message) {
  if (!ok) throw new RangeError(message);
}
function number(v, low = -1e4, high = 1e4) {
  check(Number.isFinite(v) && v >= low && v <= high, 'Expected a finite number in [' + low + ', ' + high + ']');
  return v;
}
function vec(v, low, high) {
  check(Array.isArray(v) && v.length === 3, 'Expected [x,y,z]');
  return v.map(x => number(x, low, high));
}
function unit(v) {
  const n = hypot(...v);
  check(n > 1e-12, 'Degenerate profile');
  return v.map(x => x / n);
}
function rgb(hex) {
  check(typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex), 'Use #RRGGBB colors');
  return [1,3,5].map(i => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
}
function quaternion(angles) {
  const a = angles.map(v => v * PI / 360);
  const [x,y,z] = a.map(sin), [i,j,k] = a.map(cos);
  return [x*j*k - i*y*z, i*y*k + x*j*z, i*j*z - x*y*k, i*j*k + x*y*z];
}

function surface() {
  return { position: [], normal: [], uv: [], index: [] };
}
// Build a face grid on the six sides of a rounded cuboid. Straight spans
// have no interior subdivisions. Border points project onto a rolling ball.
function box(size, bevel, n) {
  const half = vec(size, .0001).map(x => x / 2);
  const b = number(bevel, 0, min(...half));
  const g = surface();
  const k = max(2, Math.ceil(n / 10));
  function steps(h) {
    if (!b) return [-h, h];
    const edge = Array.from({length:k+1}, (_,i) => h - b + b*i/k);
    return edge.slice().reverse().map(x => -x).concat(edge.slice(b === h ? 1 : 0));
  }
  for (let d=0; d<3; d++) for (const sign of [-1,1]) {
    const u=(d+1)%3, v=(d+2)%3;
    const xs=steps(half[u]), ys=steps(half[v]), w=xs.length;
    for (let j=0; j<ys.length; j++) for (let i=0; i<w; i++) {
      const p=[0,0,0], norm=[0,0,0];
      p[d]=half[d]*sign; p[u]=xs[i]*sign; p[v]=ys[j];
      norm[d]=sign;
      if (b) {
        const q=p.map((x,a) => max(b-half[a], min(half[a]-b,x)));
        const normal=unit(p.map((x,a) => x-q[a]));
        g.normal.push(...normal);
        g.position.push(...q.map((x,a) => x+b*normal[a]));
      } else {
        g.normal.push(...norm); g.position.push(...p);
      }
      g.uv.push((1+xs[i]/half[u])/2,(1+ys[j]/half[v])/2);
      const t=g.position.length/3-1;
      if (i && j) g.index.push(t-w-1,t-w,t, t-w-1,t,t-1);
    }
  }
  return g;
}

// Rows are [radius, height, radial normal, vertical normal], in contour order.
function turn(rows,n) {
  const g=surface(), stride=n+1;
  const arc=[0];
  for (let j=1; j<rows.length; j++)
    arc.push(arc[j-1]+hypot(rows[j][0]-rows[j-1][0], rows[j][1]-rows[j-1][1]));
  for (let j=0; j<rows.length; j++) {
    const [r,y,nr,ny]=rows[j];
    for (let i=0; i<=n; i++) {
      const a=2*PI*(i%n)/n, c=cos(a), s=-sin(a);
      g.position.push(r*c,y,r*s); g.normal.push(nr*c,ny,nr*s);
      g.uv.push(i/n,arc[j]/arc.at(-1));
      if (!j || !i || arc[j]===arc[j-1]) continue;
      const t=j*stride+i;
      if (rows[j-1][0]) g.index.push(t-stride-1,t-stride,t);
      if (r) g.index.push(t-stride-1,t,t-1);
    }
  }
  check(g.index.length, 'Empty surface');
  return g;
}
function geometry(o,n) {
  const {type}=o;
  if (type==='box') return box(o.size ?? [1,1,1],o.bevel ?? 0,n);
  const rows=[], r=number(o.radius ?? .5,.0001);
  const k=max(2,Math.floor(n/4));
  if (type==='sphere' || type==='capsule') {
    const h=type==='sphere' ? 0 : number(o.height ?? (2*r+1),2*r,3e4)/2-r;
    for (let i=-k; i<=k; i++) {
      const a=PI*i/(2*k), c=Math.abs(i)===k ? 0 : cos(a);
      rows.push([r*c,r*sin(a)+(i<=0 ? -h : h),c,sin(a)]);
      if (!i && h) rows.push([r,h,1,0]);
    }
  } else if (type==='torus') {
    const tube=number(o.tube ?? r/4,.00001,r*.99999);
    for (let i=0; i<=2*k; i++) {
      const a=PI*(i%(2*k))/k;
      rows.push([r+tube*cos(a),tube*sin(a),cos(a),sin(a)]);
    }
  } else if (type==='cylinder' || type==='cone') {
    const h=number(o.height ?? 1,.0001)/2;
    const t=number(o.top ?? (type==='cone' ? 0 : r),0);
    const b=number(o.bevel ?? 0,0,min(r,h,t));
    rows.push([0,-h,0,-1]);
    if (b) {
      check(t===r,'Cylinder bevel needs equal radii');
      const m=max(2,Math.ceil(k/2));
      for (const sign of [-1,1]) for (let i=0; i<=m; i++) {
        const a=(i/m-(sign<0 ? 1 : 0))*PI/2, c=Math.abs(a)===PI/2 ? 0 : cos(a);
        rows.push([r-b+b*c,sign*(h-b)+b*sin(a),c,sin(a)]);
      }
    } else {
      const a=Math.atan2(r-t,2*h);
      rows.push([r,-h,0,-1],[r,-h,cos(a),sin(a)],[t,h,cos(a),sin(a)]);
      if (t) rows.push([t,h,0,1]);
    }
    if (t) rows.push([0,h,0,1]);
  } else if (type==='lathe') {
    check(Array.isArray(o.profile) && o.profile.length>=2 && o.profile.length<=80,'Expected 2 to 80 [radius,y] points');
    const profile=o.profile.map(p => {
      check(Array.isArray(p) && p.length===2,'Expected [radius,y]');
      return [number(p[0],0),number(p[1])];
    });
    const slopes=profile.slice(1).map(([r,y],i) => unit([y-profile[i][1],profile[i][0]-r]));
    for (let i=0; i<profile.length; i++) {
      const a=slopes[i-1], b=slopes[i], p=profile[i];
      if (!a || !b) rows.push([...p,...(a ?? b)]);
      else if (o.smooth) rows.push([...p,...unit([a[0]+b[0],a[1]+b[1]])]);
      else rows.push([...p,...a],[...p,...b]);
    }
  } else throw new RangeError('Unknown shape. Use box, sphere, cylinder, cone, capsule, torus or lathe');
  return turn(rows,n);
}

export function generate(scene) {
  check(scene && Array.isArray(scene.objects) && scene.objects.length,'Provide a nonempty objects array');
  const quality=scene.quality ?? 'high';
  const segments=quality==='high' ? 48 : quality==='standard' ? 32 : quality==='draft' ? 16 : 0;
  check(segments,'Expected high, standard or draft quality');
  const doc={asset:{version:'2.0',generator:'Forge3D Web'},scene:0,
    scenes:[{name:String(scene.name ?? 'Model').slice(0,64),nodes:[]}],
    nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[]};
  let length=0, vertices=0, rendered=0;
  const buffers=[], geometries=new Map(), surfaces=new Map(), materials=new Map();
  function accessor(values,width,type,target) {
    const array=target===34963 ? new Uint16Array(values) : new Float32Array(values);
    const bytes=new Uint8Array(array.buffer);
    const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target})-1;
    buffers.push([length,bytes]); length=(length+bytes.length+3)&~3;
    const a={bufferView:view,componentType:target===34963 ? 5123 : 5126,
      type:width===1 ? 'SCALAR' : 'VEC'+width,count:values.length/width};
    if (type==='POSITION') {
      a.min=[Infinity,Infinity,Infinity]; a.max=a.min.map(v=>-v);
      for (let i=0; i<array.length; i++) {
        const j=i%3;
        a.min[j]=min(a.min[j],array[i]); a.max[j]=max(a.max[j],array[i]);
      }
    }
    return doc.accessors.push(a)-1;
  }
  function material(key='#aabbcc') {
    check(typeof key==='string' && key.length<=64, 'Expected a material name or a hex color');
    if (!materials.has(key)) {
      const m=key[0]==='#' ? {color:key} : (Object.hasOwn(scene.materials ?? {},key) && scene.materials[key]);
      check(m && typeof m==='object','Missing material definition');
      const def={name:key,pbrMetallicRoughness:{baseColorFactor:[...rgb(m.color),1],
        metallicFactor:number(m.metallic ?? 0,0,1),roughnessFactor:number(m.roughness ?? .38,0,1)}};
      if (m.emission) def.emissiveFactor=rgb(m.emission);
      materials.set(key,doc.materials.push(def)-1);
    }
    return materials.get(key);
  }
  function mesh(o) {
    const n=number(o.segments ?? segments,3,80);
    check(Number.isInteger(n),'Segments must be an integer');
    const key=JSON.stringify([o.type,n,o.size,o.bevel,o.radius,o.height,o.top,o.tube,o.profile,o.smooth]);
    if (!geometries.has(key)) {
      const g=geometry(o,n);
      vertices+=g.position.length/3;
      check(vertices<=155000,'Too much geometry. Lower quality or reuse dimensions');
      const attributes={POSITION:accessor(g.position,3,'POSITION',34962),NORMAL:accessor(g.normal,3,'NORMAL',34962),
        TEXCOORD_0:accessor(g.uv,2,'TEXCOORD_0',34962)};
      geometries.set(key,{attributes,indices:accessor(g.index,1,'indices',34963)});
    }
    const data=geometries.get(key), m=material(o.material), id=key+'/'+m;
    rendered+=doc.accessors[data.indices].count/3;
    check(rendered<=750000,'Too many rendered triangles. Reduce copies or segments');
    if (!surfaces.has(id)) surfaces.set(id,doc.meshes.push({primitives:[{...data,material:m}]})-1);
    return surfaces.get(id);
  }
  function place(o,parent,depth) {
    check(depth<12 && o && typeof o.type==='string','Invalid object or group nesting');
    const rep=o.repeat ?? {}, count=number(rep.count ?? 1,1,100);
    check(Number.isInteger(count),'Expected an integer repeat count');
    const pos=vec(o.position ?? zero), rot=quaternion(vec(o.rotation ?? zero));
    const scale=vec(typeof o.scale==='number' ? Array(3).fill(o.scale) : o.scale ?? [1,1,1],.00001,100);
    const step=vec(rep.offset ?? zero), spin=vec(rep.rotation ?? zero);
    for (let i=0; i<count; i++) {
      check(doc.nodes.length<398,'Too many nodes');
      let list=parent;
      if (i && spin.some(v=>v!==0)) {
        const pivot={translation:step.map(x=>x*i),rotation:quaternion(spin.map(x=>x*i)),children:[]};
        parent.push(doc.nodes.push(pivot)-1); list=pivot.children;
      }
      const node={name:String(o.name ?? o.type).slice(0,64),scale,rotation:rot,
        translation:list===parent ? pos.map((x,j)=>x+i*step[j]) : pos};
      list.push(doc.nodes.push(node)-1);
      if (o.type==='group') {
        check(Array.isArray(o.children) && o.children.length,'Group needs children');
        node.children=[]; for (const child of o.children) place(child,node.children,depth+1);
      } else node.mesh=mesh(o);
    }
  }
  for (const o of scene.objects) place(o,doc.scenes[0].nodes,0);
  doc.buffers.push({byteLength:length});
  const json=encoder.encode(JSON.stringify(doc)), span=(json.length+3)&~3;
  const out=new Uint8Array(28+span+length), dv=new DataView(out.buffer);
  const write=(i,x)=>dv.setUint32(i,x,true);
  write(0,0x46546c67); write(4,2); write(8,out.length); write(12,span); write(16,0x4e4f534a);
  out.fill(32,20,20+span); out.set(json,20);
  write(20+span,length); write(24+span,0x004e4942);
  for (const [offset,bytes] of buffers) out.set(bytes,28+span+offset);
  return out;
}
