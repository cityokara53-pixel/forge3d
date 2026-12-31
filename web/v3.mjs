import {R,Exchange} from './realix/runtime.mjs';
import {texture,textured,limited,decodeImage,relief} from './pixels.mjs';
import {trace} from './rays.mjs';
import {person} from './human.mjs';

export function compileJob(source,q){
  const repairs=[],warnings=[];
  if(source.length>48000)throw Error('48,000 character scene limit');
  if(q.get('fix')==='1'){
    source=source.split('\n').map((line,i)=>{
      const a=line.trim().split(/\s+/);
      if(a[0]==='box'&&a.length===9){
        const limit=Math.min(...a.slice(5,8).map(Number))*.499;
        if(limit>0&&(+a[8]<=0||+a[8]>limit)){
          a[8]=String(+a[8]<=0?Math.min(limit,.002):limit);
          repairs.push('Line '+(i+1)+' bevel adjusted');return a.join(' ');
        }
      }
      return line;
    }).join('\n');
  }
  const s=R.parse(source);
  if(!s.objects.some(o=>!o.hidden))throw Error('No visible objects');
  const number=(k,f,l,h)=>{
    const v=q.has(k)?Number(q.get(k)):f;
    if(!(v>=l&&v<=h))throw Error('Invalid '+k);
    return v;
  };
  for(const change of q.getAll('paint')){
    const [key,hex]=change.split(',');
    if(!Object.hasOwn(s.mats,key)||!/^[0-9a-f]{6}$/i.test(hex))throw Error('Expected material,HEX');
    s.mats[key].color='#'+hex;
  }
  for(const change of q.getAll('edit')){
    const [name,op,...values]=change.split(','),o=s.objects.find(o=>o.name===name);
    if(!o||!['move','rotate','scale'].includes(op)||values.length!==3||!values.every(x=>x&&Math.abs(+x)<=100&&(op!=='scale'||+x>0)))throw Error('Expected object,move|rotate|scale,x,y,z');
    const field={move:'p',rotate:'r',scale:'s'}[op];
    o[field]=values.map((v,i)=>op==='move'?o.p[i]+Number(v):Number(v));
  }
  const time=number('time',0,0,Math.min(10,s.duration));
  const count=s.objects.filter(o=>o.body).length;
  if(count>40||time*count*count>2600||s.joints.length>100)throw Error('Physics budget exceeded');
  const m=R.bake(s),w=new R.World(s,m);
  w.advance(time);
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
  let triangles=0,parts=0;
  const seen=new Set();
  for(const group of m.groups){
    if(group.o.hidden)continue;
    const matrix=w.matrix(group.o);
    if(!matrix.every(Number.isFinite))throw Error('Unstable simulation');
    group.batches=group.batches.filter(b=>{
      if(!b.mesh.label)return true;
      warnings.push('GLB omits label '+b.mesh.label);return false;
    });
    for(const {mesh,instances} of group.batches){
      if(!seen.has(mesh)){
        seen.add(mesh);
        if(!mesh.v.every(Number.isFinite))throw Error('Non-finite geometry');
        const trimmed=[];
        for(let i=0;i<mesh.i.length;i+=3){
          const a=mesh.i[i]*8,b=mesh.i[i+1]*8,c=mesh.i[i+2]*8,v=mesh.v;
          const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2],X=v[c]-v[a],Y=v[c+1]-v[a+1],Z=v[c+2]-v[a+2];
          if((y*Z-z*Y)**2+(z*X-x*Z)**2+(x*Y-y*X)**2>1e-32)trimmed.push(a/8,b/8,c/8);
        }
        if(!trimmed.length)throw Error('Empty mesh');
        if(trimmed.length!==mesh.i.length){
          repairs.push('Removed '+(mesh.i.length-trimmed.length)/3+' zero-area triangles');
          mesh.i=new Uint32Array(trimmed);
        }
      }
      triangles+=mesh.i.length/3*instances.length;parts+=instances.length;
      for(const local of instances)for(const corner of mesh.box){
        const v=R.tx(matrix,R.tx(local,corner));
        for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j])}
      }
    }
  }
  m.groups=m.groups.filter(g=>g.batches.length);
  if(!triangles)throw Error('No exportable geometry');
  const report={ok:true,engine:'Forge3D 3 / Realix 0.3',time,triangles,parts,objects:m.groups.filter(g=>!g.o.hidden).map(g=>g.o.name),materials:Object.keys(s.mats),bounds:{lo,hi},warnings:[...new Set(warnings)],repairs};
  return {report,s,m,w,time};
}
export function service(legacy,library,gpu){
  return {async fetch(request){
    const u=new URL(request.url),q=u.searchParams;
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, HEAD, POST, OPTIONS','access-control-allow-headers':'content-type','x-content-type-options':'nosniff'};
    const json=(obj,status=200)=>Response.json(obj,{status,headers});
    if(u.pathname==='/'||u.pathname==='/v3'||u.pathname==='/v3/'){
      const root=u.origin+'/v3/';
      return json({version:3,engine:'Realix 0.3',guide:'https://github.com/cityokara53-pixel/forge3d',use:'Return a Markdown link. Replace .glb with .json to inspect, .png to trace or .html to render on WebGL2.',examples:[root+'car.glb',root+'amir.glb?pose=greet',root+'art.glb?rlx=material,m,1188bb,.3,.4~sphere,m,0,1,0,1,1,1'],presets:Object.keys(library),legacy:u.origin+'/v1'});
    }
    if(!u.pathname.startsWith('/v3/'))return legacy.fetch(request);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(!['POST','GET','HEAD'].includes(request.method))return json({error:'Use GET or POST'},405);
    if(request.url.length>8192)return json({error:'URL too long'},414);
    const route=/^\/v3\/([\w-]{1,48})\.(glb|json|rlx|png|html)$/.exec(u.pathname);
    if(!route)return json({error:'Unknown route'},404);
    const [,name,fmt]=route;
    function send(bytes,mime,download=false){
      const extra={'content-type':mime,'cache-control':request.method==='POST'?'no-store':'public,max-age=900'};
      if(download)extra['content-disposition']='attachment; filename="'+name+'.'+fmt+'"';
      return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,...extra}});
    }
    try{
      if(name==='amir'){
        if(!['json','glb'].includes(fmt))throw Error('Amir supports GLB and JSON');
        const data=await person(q);
        if(fmt==='glb')return send(data,'model/gltf-binary',true);
        const end=20+new DataView(data.buffer).getUint32(12,true);
        const doc=JSON.parse(new TextDecoder().decode(data.subarray(20,end)));
        const active=doc.scenes[0].nodes.map(id=>doc.nodes[id]).filter(n=>n.mesh!==undefined);
        const tris=active.flatMap(n=>doc.meshes[n.mesh].primitives).reduce((t,p)=>t+doc.accessors[p.indices].count/3,0);
        return json({ok:true,triangles:tris,bytes:data.length,joints:doc.skins?.[0].joints.length||0,parts:active.map(n=>n.name)});
      }
      if(fmt==='png'&&['wood','fabric','brushed'].includes(name))return send(await texture(name),'image/png');
      let input=Object.hasOwn(library,name)?library[name]:null,img;
      if(request.method==='POST'){
        if(request.headers.get('content-type')?.split(';')[0]==='image/png'){
          img=await decodeImage(await limited(request.body,4194304));
          input='material Clay b68954 .28 .46\nbox Clay 0 0 0 1 1 1 .01';
        }else input=new TextDecoder().decode(await limited(request.body,49152));
      }else if(q.has('map')){
        const rows=q.get('map').split('~');
        if(rows.length<2||rows.length>128||rows[0].length<2||rows[0].length>128||rows.some(r=>r.length!==rows[0].length||!/^[0-9a-f]+$/i.test(r)))throw Error('Use equal rows of 2–128 hex heights');
        img={w:rows[0].length,h:rows.length,at:(x,y)=>parseInt(rows[y][x],16)/15};
        input='material Clay b68954 .28 .46\nbox Clay 0 0 0 1 1 1 .01';
      }else if(q.has('rlx'))input=q.get('rlx').replaceAll('~','\n').replaceAll(',',' ');
      if(!input)throw Error('Unknown preset. Supply rlx or POST Realix source');
      const {report,s,m,w,time}=compileJob(input,q);
      if(img){
        if(!['glb','json','png'].includes(fmt))throw Error('Use .glb, .png or .json for PNG input');
        const depth=Number(q.get('depth')||.25);
        if(!(depth>0&&depth<=2))throw Error('Depth must be in (0,2]');
        const mesh=relief(img,depth);
        m.groups[0].batches[0].mesh=mesh;
        report.triangles=m.tris=mesh.i.length/3;
        report.bounds={lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};
        for(let i=0;i<mesh.v.length;i+=8)for(let d=0;d<3;d++){
          report.bounds.lo[d]=Math.min(report.bounds.lo[d],mesh.v[i+d]);report.bounds.hi[d]=Math.max(report.bounds.hi[d],mesh.v[i+d]);
        }
        report.warnings.push('Open relief surface from luminance, no hidden-side reconstruction');
      }
      if(fmt==='json')return json(report);
      if(fmt==='rlx')return send(R.write(s),'text/plain;charset=utf-8');
      const angle=q.has('angle')?Number(q.get('angle')):null;
      if(angle!==null&&!(Math.abs(angle)<=360))throw Error('Invalid angle');
      if(fmt==='png'){
        const views=q.get('views')==='3'?[-36,0,135]:[angle??-28];
        const size=Number(q.get('size')|| (views.length===3?144:240));
        if(!Number.isInteger(size)||size<48||size>384||size*size*views.length>150000)throw Error('Invalid ray preview size');
        return send(await trace(s,m,w,size,views),'image/png');
      }
      if(fmt==='html'){
        const job=JSON.stringify({source:R.write(s),time,angle,width:q.get('quality')==='4k'?3840:1280,save:q.get('save')==='1'}).replaceAll('<','\\u003c');
        return send('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Forge3D · Rendering</title><style>body{margin:0;background:#192028;color:white;display:grid;place-items:center;min-height:100vh}canvas{width:min(100vw,177.77vh)}</style><canvas></canvas><script type=application/json id=job>'+job+'</script><script>'+gpu+'</script>','text/html;charset=utf-8');
      }
      const data=Exchange.glb(s,m,w);
      return send(q.has('texture')?await textured(data,q.get('texture')):data,'model/gltf-binary',true);
    }catch(e){return json({ok:false,error:String(e.message).slice(0,240)},400)}
  }};
}
