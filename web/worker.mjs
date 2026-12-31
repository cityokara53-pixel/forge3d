import { character } from './character.mjs';
import { generate } from './mesh.mjs';
import { fromLink } from './links.mjs';
import scout from '../examples/scout.json' with { type: 'json' };
import vase from '../examples/vase.json' with { type: 'json' };
import starter from '../examples/starter.json' with { type: 'json' };

const templates={ scout, vase, starter };
const repository='https://github.com/cityokara53-pixel/forge3d';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type','X-Content-Type-Options':'nosniff'};
function info(origin) {
  return {
    service:'Forge3D', version:1, instructions:repository+'/blob/main/README.md',
    use:'Design a model and reply with a Markdown download link. The link generates a GLB when opened.',
    format:origin+'/v1/NAME.glb?p=PART~PART',
    part:'shape,HEX,x,y,z,width,height,depth[,detail[,rx,ry,rz[,metallic,roughness]]]',
    coordinates:'Centers, metres, Y up, +Z front. Six hex digits without #. Angles in degrees. No spaces.',
    shapes:{b:'box',c:'cylinder',k:'cone',s:'ellipsoid',p:'capsule',t:'torus'},
    detail:'Box/cylinder bevel in metres. Cone top to base ratio. Use 0 for the others. All dimensions are full extents before rotating.',
    character:origin+'/v1/amir.glb?height=1.82&outfit=9fc6ff',
    examples:[origin+'/v1/scout.glb',origin+'/v1/vase.glb?paint=2266dd',
      origin+'/v1/stool.glb?p=c,c38756,0,.46,0,.38,.06,.38~c,303940,0,.23,0,.08,.4,.08~c,303940,0,.02,0,.32,.04,.32'],
    agentAPI:'POST JSON to /v1/model.glb with a scene based on examples/scout.json. Limit 96 KiB. Do not put private data in URLs.'
  };
}
async function readScene(request) {
  if (!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json')) throw new RangeError('Send application/json');
  const max=96*1024, reader=request.body?.getReader();
  if (!reader || Number(request.headers.get('content-length'))>max) throw new RangeError('Expected up to 96 KiB of JSON');
  const bytes=new Uint8Array(max);
  let used=0;
  while (true) {
    const {done,value}=await reader.read();
    if (done) break;
    if (used+value.length>max) { await reader.cancel(); throw new RangeError('Body exceeds 96 KiB'); }
    bytes.set(value,used); used+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0,used)));
}
export default {
  async fetch(request) {
    const url=new URL(request.url), method=request.method;
    const json=(obj,status=200)=>Response.json(obj,{status,headers:cors});
    if (method==='OPTIONS') return new Response(null,{status:204,headers:cors});
    if (!['GET','HEAD','POST'].includes(method)) return json({error:'Use GET, HEAD or POST'},405);
    if (url.pathname==='/' || url.pathname==='/v1') return json(info(url.origin));
    const route=/^\/v1\/([a-zA-Z0-9_-]{1,48})\.glb$/.exec(url.pathname);
    if (!route) return json({error:'Use /v1/NAME.glb with a scene or preset'},404);
    if (request.url.length>8192) return json({error:'URL too long. POST JSON instead'},414);
    try {
      let glb;
      if (route[1]==='amir' && method!=='POST' && !url.searchParams.has('p')) {
        try { glb=await character(url.searchParams); }
        catch (error) {
          if (error instanceof RangeError) throw error;
          return json({error:'Character source unavailable',fallback:repository+'/blob/main/examples/Amir.glb'},502);
        }
      } else {
        const scene=method==='POST' ? await readScene(request) : fromLink(url,templates);
        glb=generate(scene);
      }
      return new Response(method==='HEAD' ? null : glb,{headers:{...cors,
        'Content-Type':'model/gltf-binary','Content-Disposition':'attachment; filename="'+route[1]+'.glb"',
        'Cache-Control':method==='POST' ? 'no-store' : 'public, max-age=3600'}});
    } catch (error) {
      const message=error instanceof RangeError ? error.message : 'Malformed scene. Check JSON, materials, types and dimensions';
      return json({error:message,guide:repository},400);
    }
  }
};
