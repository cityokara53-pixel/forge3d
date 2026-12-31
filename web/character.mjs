// Load only this versioned, self-contained character. No client-supplied URLs.
const amirSource='https://raw.githubusercontent.com/cityokara53-pixel/forge3d/9888f640d75ac3aba6dc67dbc2b76d2b4f10ed87/examples/Amir.glb';
const amirSize=6867364;

export async function character(params, load=fetch) {
  for (const key of params.keys()) {
    if (!['height','outfit'].includes(key) || params.getAll(key).length!==1)
      throw new RangeError('Use height in metres and/or outfit as six hex digits');
  }
  const height=params.has('height') ? Number(params.get('height')) : null;
  if (height!==null && !(height>=1.4 && height<=2.2)) throw new RangeError('Height must be 1.4 to 2.2 metres');
  const tint=params.get('outfit');
  if (tint!==null && !/^[a-fA-F0-9]{6}$/.test(tint)) throw new RangeError('Use six hex digits for outfit tint');
  const src=await load(amirSource,{redirect:'error'});
  if (!src.ok) throw new Error('Character unavailable');
  const input=new Uint8Array(await src.arrayBuffer()), dv=new DataView(input.buffer);
  if (input.length!==amirSize || dv.getUint32(0,true)!==0x46546c67) throw new Error('Incomplete character');
  if (!params.size) return input;
  const end=20+dv.getUint32(12,true);
  const data=JSON.parse(new TextDecoder().decode(input.subarray(20,end)));
  if (height!==null) {
    const positions=data.meshes.map(m=>data.accessors[m.primitives[0].attributes.POSITION]);
    const size=Math.max(...positions.map(p=>p.max[1]))-Math.min(...positions.map(p=>p.min[1]));
    const factor=height/size;
    for (const i of data.scenes[0].nodes) data.nodes[i].scale=[factor,factor,factor];
  }
  if (tint!==null) {
    const linear=[0,2,4].map(i=>{
      const v=parseInt(tint.slice(i,i+2),16)/255;
      return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
    });
    data.materials.find(m=>m.name==='Outfit').pbrMetallicRoughness.baseColorFactor=[...linear,1];
  }
  // Repack only the JSON chunk. Keep binary data, UVs and texture encodings intact.
  const json=new TextEncoder().encode(JSON.stringify(data));
  const span=(json.length+3)&~3, out=new Uint8Array(20+span+input.length-end);
  out.set(input.subarray(0,20));
  const header=new DataView(out.buffer);
  header.setUint32(8,out.length,true); header.setUint32(12,span,true);
  out.fill(32,20,20+span); out.set(json,20); out.set(input.subarray(end),20+span);
  return out;
}
