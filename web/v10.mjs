import {R} from "./realix/runtime.mjs";
import {trace} from './rays.mjs';
import {sequence,sampleTrack} from '../realix/sequence.mjs';
import {clipAsset} from './clips.mjs';
import {compileJob} from './v3.mjs';
import {person} from './human.mjs';
import {animateActor} from './actors.mjs';
import {inspectAsset,convertAsset} from './inspect.mjs';
import {makeWorld} from './worlds.mjs';
import {limited,textured} from './pixels.mjs';
import {surfaceMaps} from './surfaces.mjs';

function selectPreset(prompt,q){
  if(prompt.length>512)throw Error('Prompt limit 512 characters');
  const p=prompt.toLowerCase();
  const set=(key,value)=>{if(!q.has(key))q.set(key,value)};
  for(const sky of ['night','sunset','day'])if(p.includes(sky))set('sky',sky);
  if(/rain|barish/.test(p))set('weather','rain');
  if(/snow|baraf/.test(p))set('weather','snow');
  const preset=[
    [/woman|female|girl|child/,null],
    [/\b(man|human|person|actor|amir|aadmi|insan|insaan|banda)\b/,'amir'],
    [/forest|trees|jungle/,'forest'],[/mountain|pahar|pahad/,'mountains'],
    [/ocean|waves|sea\b|samandar/,'ocean'],[/city|traffic|town|sheh[ae]r|metropolis/,'metropolis'],
    [/explosion|blast/,'explosion'],[/fire|campfire|aag/,'fire'],
    [/bike|bicycle|cycle/,'bike'],[/car\b|gaari|gari|automobile/,'car'],[/motor|engine/,'motor'],
    [/house|ghar/,'house'],[/room|library/,'room'],[/camera/,'rangefinder'],
    [/radio/,'radio'],[/desk/,'desk'],[/tower/,'tower'],[/marble/,'marble'],
    [/snow|baraf/,'snow'],[/rain|barish/,'rain']
  ].find(([re])=>re.test(p))?.[1];
  if(!preset)throw Error('No matching preset. Use a supported subject or pass Realix source.');
  if(preset==='amir'){
    for(const m of ['run','walk','jump','talk','wav','idle'])if(p.includes(m))set('motion',m==='wav'?'wave':m);
    if(/portrait|closeup|close-up/.test(p))set('camera','portrait');
    if(/\bhd\b/.test(p))set('hd','1');
  }
  if(preset==='car'&&!q.has('paint')){
    for(const [name,hex] of Object.entries({red:'bd1524',blue:'1446be',green:'08663d',black:'161719',white:'f1eee6',yellow:'ffbb00'}))
      if(p.includes(name)){set('paint','Paint,'+hex);break}
  }
  return preset;
}
export function v10Service(v3,library,player,load=fetch){
  return {async fetch(request){
    const u=new URL(request.url),q=u.searchParams;
    if(!['/','/v10','/v10/'].includes(u.pathname)&&!u.pathname.startsWith('/v10/'))return v3.fetch(request);
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, HEAD, POST, OPTIONS','access-control-allow-headers':'content-type','x-content-type-options':'nosniff','cache-control':request.method==='POST'?'no-store':'public,max-age=900'};
    const send=(data,type,status=200,extra={})=>new Response(request.method==='HEAD'?null:data,{status,headers:{...headers,'content-type':type,...extra}});
    const json=(data,status)=>send(JSON.stringify(data),'application/json',status);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(!['GET','POST','HEAD'].includes(request.method))return json({error:'Use GET or POST'},405);
    if(request.url.length>8192)return json({error:'URL too long'},414);
    if(u.pathname==='/v10/player.js')return send(player,'application/javascript');
    if(['/','/v10','/v10/'].includes(u.pathname)){
      return json({version:10,engine:'Forge3D + Realix',guide:'https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md',
        use:'Choose a preset or write Realix and return an asset URL. Inspect JSON first when possible. HTML renders in the browser. Never put secrets in URLs.',
        presets:[...Object.keys(library),'amir','forest','metropolis','mountains','ocean','explosion','fire','rain','snow'],
        formats:['glb','json','rlx','png','html','obj','stl','usda'],examples:['amir.glb?motion=wave','metropolis.html?sky=sunset&weather=rain','motor.json','forest.html?export=mp4'].map(x=>u.origin+'/v10/'+x),legacy:'/v3/'});
    }
    const m=/^\/v10\/([\w-]{1,48})\.(glb|json|rlx|png|obj|stl|usda|html)$/.exec(u.pathname);
    if(!m)return json({error:'Unknown V10 route'},404);
    try{
      const name=m[1]==='make'?selectPreset(q.get('prompt')||'',q):m[1],fmt=m[2];
      if(fmt==='html'){
        if(request.method==='POST')throw Error('Use a GET link for HTML');
        const src='/v10/'+name+'.glb'+u.search;
        if(new URL(src,u).href.length>8192)throw Error('Use a shorter link');
        const data=JSON.stringify({src,name}).replaceAll('<','\\u003c');
        return send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forge3D</title><style>body{margin:0;background:#10171f;color:#fff;font:15px system-ui;display:grid;place-items:center;min-height:100dvh}canvas,video{max-width:100%;max-height:100dvh}output{position:fixed;bottom:12px;padding:8px;background:#10171fdd}a{color:#9fead5}</style><canvas></canvas><output>Loading model…</output><script type="application/json" id="job">'+data+'</script><script src="/v10/player.js"></script>','text/html;charset=utf-8');
      }
      let bytes,job,track;
      if(name==='amir'){
        if(fmt==='png')throw Error('Use amir.html?export=png for a WebGL character image');
        if(fmt==='rlx'||request.method==='POST')throw Error('Use GET with character parameters');
        bytes=animateActor(await person(q,load),q);
      }else{
        const raw=request.method==='POST'?new TextDecoder().decode(await limited(request.body,49152)):
          q.has('rlx')?q.get('rlx').replaceAll('~','\n').replaceAll(',',' '):
          Object.hasOwn(library,name)?library[name]:makeWorld(name,q);
        if(!raw)throw Error('Use a preset, rlx or POST a scene');
        track=sequence(raw);
        job=compileJob(track.source,q);
        const duration=Number(q.get('duration')??Math.min(10,job.s.duration));
        if(!(duration>=1&&duration<=10))throw Error('Duration must be 1..10');
        if(fmt==='png'){
          const angle=Number(q.get('angle')??-28),views=q.get('views')==='3'?[-36,0,135]:[angle];
          const n=Number(q.get('size')??(views.length===3?144:240));
          if(!Number.isInteger(n)||n<48||n>384||n*n*views.length>150000||!(Math.abs(angle)<=360))throw Error('Invalid preview size or angle');
          const at={matrix:o=>{
            if(!track.keys.has(o.name))return job.w.matrix(o);
            const v=sampleTrack(track.keys.get(o.name),job.time);
            return R.trs(v.slice(0,3),R.rot(v.slice(3)),o.s);
          }};
          return send(await trace(job.s,job.m,at,n,views),'image/png');
        }
        if(fmt==='rlx'){
          const keys=[...track.keys].flatMap(([n,rows])=>rows.map(v=>'key '+n+' '+v.join(' ')));
          return send([job.report.repairs.length||q.has('edit')||q.has('paint')?R.write(job.s):track.source,...keys,...track.shots.map(v=>'shot '+v.join(' '))].join('\n'),'text/plain;charset=utf-8');
        }
        bytes=clipAsset(job,track,duration,!q.has('time')&&q.get('motion')!=='none');
        if(q.has('texture'))bytes=await textured(bytes,q.get('texture'));
        if(q.has('pbr'))bytes=await surfaceMaps(bytes,q.getAll('pbr'));
      }
      if(fmt==='json'){
        const qa=inspectAsset(bytes);
        return json({...qa,engine:'Forge3D V10',preset:name,repairs:job?.report.repairs||[],warnings:[...qa.warnings,...job?.report.warnings||[]],tracks:track?.keys.size||0,shots:track?.shots.length||0});
      }
      const type={glb:'model/gltf-binary',obj:'text/plain',stl:'model/stl',usda:'text/plain'}[fmt];
      return send(fmt==='glb'?bytes:convertAsset(bytes,fmt),type,200,{'content-disposition':'attachment; filename="'+name+'.'+fmt+'"'});
    }catch(e){return json({ok:false,error:String(e.message).slice(0,240)},400)}
  }};
}
