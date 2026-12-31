// A URL an assistant can write literally. Parse data only, never expressions.
const shapes = { b:'box', s:'sphere', c:'cylinder', k:'cone', t:'torus', p:'capsule' };
function requirePart(ok, index, msg) {
  if (!ok) throw new RangeError('Part ' + (index+1) + ' — ' + msg);
}
function color(value) {
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new RangeError('Expected six hex digits for color');
  return '#' + value;
}
export function recipe(name, parts) {
  if (typeof parts!=='string' || !parts.length || parts.length>7800) throw new RangeError('Provide 1 to 7800 characters in p');
  const source=parts.split('~'), materials={}, objects=[];
  if (source.length>96) throw new RangeError('Use up to 96 parts');
  for (const [i,record] of source.entries()) {
    const [code,paint,...fields]=record.split(',');
    const type=Object.hasOwn(shapes,code) ? shapes[code] : null;
    requirePart(type,i,'Use b, s, c, k, t or p');
    requirePart([6,7,10,12].includes(fields.length),i,'Use shape,hex,X,Y,Z,W,H,D[,detail[,RX,RY,RZ[,metal,rough]]]');
    requirePart(fields.every(v => /^-?(?:\d+\.?\d*|\.\d+)$/.test(v)),i,'Expected decimal numbers');
    const [x,y,z,w,h,d,detail,rx=0,ry=0,rz=0,metallic=0,roughness=.36]=fields.map(Number);
    requirePart([w,h,d].every(v=>v>=.001 && v<=100),i,'Each dimension must be 0.001 to 100 m');
    const material=paint+'-'+metallic+'-'+roughness;
    materials[material]={color:color(paint),metallic,roughness};
    const obj={name:type+' '+(i+1),type,position:[x,y,z],rotation:[rx,ry,rz],material};
    const radius=Math.min(w,d)/2;
    if (code==='b') {
      obj.size=[w,h,d];
      obj.bevel=detail ?? Math.min(w,h,d)*.09;
    } else if (code==='s') {
      obj.radius=.5; obj.scale=[w,h,d];
    } else if (code==='t') {
      requirePart(h<radius,i,'Torus height must be less than half its smaller outer diameter');
      obj.radius=radius-h/2; obj.tube=h/2; obj.scale=[w/(2*radius),1,d/(2*radius)];
    } else {
      obj.height=h; obj.radius=radius; obj.scale=[w/(2*radius),1,d/(2*radius)];
      if (code==='c') obj.bevel=detail ?? Math.min(radius,h/2)*.1;
      if (code==='k') {
        requirePart((detail ?? 0)>=0 && (detail ?? 0)<=4,i,'Top diameter ratio must be 0 to 4');
        obj.top=radius*(detail ?? 0);
      }
    }
    objects.push(obj);
  }
  return {name,materials,objects,quality:'high'};
}
export function fromLink(url, templates) {
  const match=/^\/v1\/([a-zA-Z0-9_-]{1,48})\.glb$/.exec(url.pathname);
  if (!match) throw new RangeError('Expected /v1/NAME.glb');
  const name=match[1], q=url.searchParams;
  let scene;
  if (q.has('p')) {
    scene=recipe(name,q.get('p'));
  } else {
    if (!Object.hasOwn(templates,name)) throw new RangeError('Missing p. Available examples are scout, vase and starter');
    scene=JSON.parse(JSON.stringify(templates[name]));
    scene.quality='high';
  }
  const keys=Object.keys(scene.materials);
  for (const [key,value] of q) {
    if (q.getAll(key).length!==1) throw new RangeError('Do not repeat URL parameters');
    if (key==='paint' && !q.has('p')) scene.materials[keys[0]].color=color(value);
    else if (key==='quality') scene.quality=value;
    else if (key!=='p') throw new RangeError('Unknown parameter. Use p, quality or preset paint');
  }
  return scene;
}
