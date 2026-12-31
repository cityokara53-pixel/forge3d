// Lossless RGB encoder and bounded 8-bit, non-interlaced PNG relief importer.
function joinBytes(parts) {
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let k=0; for(const p of parts){out.set(p,k);k+=p.length} return out;
}
const signature=[137,80,78,71,13,10,26,10];
function word(v){return Uint8Array.of(v>>>24,v>>>16,v>>>8,v)}
const crcTable=Uint32Array.from({length:256},(_,c)=>{
  for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);
  return c>>>0;
});
function checksum(data) {
  let c=0xffffffff;
  for(const b of data)c=(c>>>8)^crcTable[(c^b)&255];
  return (c^0xffffffff)>>>0;
}
function chunk(tag,payload) {
  const data=joinBytes([new TextEncoder().encode(tag),payload]);
  return joinBytes([word(payload.length),data,word(checksum(data))]);
}
export async function png(width,height,row) {
  const stream=new CompressionStream('deflate'), sink=stream.writable.getWriter();
  const bytes=new Response(stream.readable).arrayBuffer();
  for(let y=0;y<height;y+=32){
    const batch=new Uint8Array((3*width+1)*Math.min(32,height-y));
    for(let i=0;i<32&&y+i<height;i++)batch.set(row(y+i),i*(3*width+1)+1);
    await sink.write(batch);
  }
  await sink.close();
  return joinBytes([Uint8Array.from(signature),chunk('IHDR',joinBytes([word(width),word(height),Uint8Array.of(8,2,0,0,0)])),chunk('IDAT',new Uint8Array(await bytes)),chunk('IEND',new Uint8Array())]);
}
export async function limited(stream,limit) {
  if(!stream)throw Error('Missing body');
  const reader=stream.getReader(), chunks=[];let n=0;
  while(true){
    const {value,done}=await reader.read(); if(done)break;
    if((n+=value.length)>limit){reader.cancel().catch(()=>{});throw Error('Input exceeds size limit')}
    chunks.push(value);
  }
  return joinBytes(chunks);
}
export async function decodeImage(bytes) {
  if(!signature.every((v,i)=>bytes[i]===v))throw Error('Expected PNG image');
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  let w,h,c,end=false;const data=[];
  for(let i=8;i+12<=bytes.length;){
    const n=dv.getUint32(i),type=String.fromCharCode(...bytes.subarray(i+4,i+8)),p=i+8;
    if(n+p+4>bytes.length||checksum(bytes.subarray(i+4,p+n))!==dv.getUint32(p+n))throw Error('Invalid PNG chunk');
    if(type==='IHDR'){
      w=dv.getUint32(p);h=dv.getUint32(p+4);c=({0:1,2:3,4:2,6:4})[bytes[p+9]];
      if(i!==8||n!==13||!c||bytes[p+8]!==8||bytes[p+10]||bytes[p+11]||bytes[p+12]||Math.min(w,h)<2||Math.max(w,h)>2048)throw Error('Use 2–2048px non-interlaced 8-bit grayscale, RGB or RGBA PNG');
    } else if(type==='IDAT')data.push(bytes.slice(p,p+n));
    else if(type==='IEND'){end=true;break}
    i+=n+12;
  }
  if(!end||!w||!data.length)throw Error('Incomplete PNG');
  const stride=w*c+1;
  const scan=await limited(new Response(joinBytes(data)).body.pipeThrough(new DecompressionStream('deflate')),stride*h);
  if(scan.length!==stride*h)throw Error('Incorrect PNG data length');
  for(let y=0;y<h;y++){
    const f=scan[y*stride];if(f>4)throw Error('Invalid PNG filter');
    if(!f)continue;
    for(let x=0;x<w*c;x++){
      const i=y*stride+1+x,a=x>=c?scan[i-c]:0,b=y?scan[i-stride]:0,d=y&&x>=c?scan[i-stride-c]:0;
      const pa=Math.abs(b-d),pb=Math.abs(a-d),pc=Math.abs(a+b-2*d);
      scan[i]+=f===1?a:f===2?b:f===3?(a+b)>>1:pa<=pb&&pa<=pc?a:pb<=pc?b:d;
    }
  }
  return {w,h,at(x,y){
    const i=y*stride+1+x*c;
    const light=c<=2?scan[i]:.2126*scan[i]+.7152*scan[i+1]+.0722*scan[i+2];
    return light/255*(c%2===0?scan[i+c-1]/255:1);
  }};
}
export function relief(image,depth){
  const {w,h,at}=image, scale=Math.max(w,h), nx=Math.max(2,Math.round(w/scale*160)),ny=Math.max(2,Math.round(h/scale*160));
  const v=[],idx=[],dx=2*w/scale/(nx-1),dy=2*h/scale/(ny-1);
  const z=(i,j)=>depth*at(Math.round(Math.min(nx-1,Math.max(i,0))*(w-1)/(nx-1)),Math.round(Math.min(ny-1,Math.max(j,0))*(h-1)/(ny-1)));
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=(z(i-1,j)-z(i+1,j))/(2*dx),y=(z(i,j+1)-z(i,j-1))/(2*dy),len=Math.hypot(x,y,1);
    v.push(i*dx-w/scale,h/scale-j*dy,z(i,j),x/len,y/len,1/len,i/(nx-1),1-j/(ny-1));
    const t=j*nx+i;
    if(i&&j)idx.push(t-nx-1,t-1,t,t-nx-1,t,t-nx);
  }
  return {v:new Float32Array(v),i:new Uint32Array(idx)};
}
export function texture(kind) {
  const rows=Array.from({length:256},(_,y)=>{
    const line=new Uint8Array(4096*3);
    for(let x=0;x<256;x++){
      const grain=((x*17+y*37+x*y*13)%23)-11;
      const a=kind==='wood'?213+25*Math.sin(.27*x+3*Math.sin(.074*y)+Math.sin(.049*x))+grain:
        kind==='fabric'?206+17*Math.cos(Math.PI*x/4)*Math.cos(Math.PI*y/4)+grain:
        211+22*Math.sin(y*3.76)+grain*.6;
      line.set([a,a,a],3*x);
    }
    for(let k=768;k<line.length;k*=2)line.copyWithin(k,0,k);
    return line;
  });
  return png(4096,4096,y=>rows[y%256]);
}

// Attach a neutral procedural albedo detail map to one named PBR material.
export async function textured(bytes,choice){
  const [key,kind]=choice.split(',');
  const view=new DataView(bytes.buffer,bytes.byteOffset),end=20+view.getUint32(12,true);
  const data=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  const mat=data.materials.find(m=>m.name===key);
  if(!mat||!['fabric','wood','brushed'].includes(kind))throw Error('Expected texture=material,wood|fabric|brushed');
  const pixels=await texture(kind);
  const bin=bytes.subarray(end+8);
  const bufferView=data.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:pixels.length})-1;
  data.images=[{bufferView,mimeType:'image/png'}];data.textures=[{source:0}];
  mat.pbrMetallicRoughness.baseColorTexture={index:0};
  const length=data.buffers[0].byteLength=(bin.length+pixels.length+3)&~3;
  const json=new TextEncoder().encode(JSON.stringify(data)),span=(json.length+3)&~3;
  const out=new Uint8Array(28+span+length),dv=new DataView(out.buffer);
  out.set(bytes.subarray(0,20));dv.setUint32(8,out.length,true);dv.setUint32(12,span,true);
  out.fill(32,20,20+span);out.set(json,20);dv.setUint32(20+span,length,true);dv.setUint32(24+span,0x004e4942,true);
  out.set(bin,28+span);out.set(pixels,28+span+bin.length);
  return out;
}
