// Offline V10 jobs for Node 22+, with no package installation.
import {readFileSync,mkdirSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {v10Service} from '../web/v10.mjs';
const read=(file,encoding)=>readFileSync(new URL('../'+file,import.meta.url),encoding);
const library={pendulum:read('realix/pendulum.rlx','utf8')};
for(const dir of ['web/realix/','realix/bench/scenes/']){
  for(const f of readdirSync(new URL('../'+dir,import.meta.url)))
    if(f.endsWith('.rlx'))library[f.slice(0,-4)]=read(dir+f,'utf8');
}
const app=v10Service(null,library,'',async url=>new Response(read(url.includes('model.')?'examples/amir-hd/'+basename(url):'examples/Amir.glb')));
const [out,...inputs]=process.argv.slice(2);
if(!out||!inputs.length)throw Error('Use node scripts/agent.mjs OUTPUT_FOLDER preset?options scene.rlx ...');
mkdirSync(out,{recursive:true});
for(const [i,input] of inputs.entries()){
  const [base,query='']=input.split('?');
  const post=base.endsWith('.rlx'),id=post?'custom':base;
  if(!/^[\w-]{1,48}$/.test(id))throw Error('Expected a preset name or local .rlx filename');
  const options=post?{method:'POST',body:readFileSync(base,'utf8')}:undefined;
  const q=new URLSearchParams(query);
  const formats=(q.get('formats')||'glb,json').split(',');
  if(formats.some(x=>!['glb','json','obj','stl','usda','png','rlx'].includes(x)))throw Error('Invalid format');
  q.delete('formats');
  const prefix=String(i+1).padStart(3,'0')+'-'+id;
  for(const fmt of formats){
    const dest=resolve(out,prefix+'.'+fmt);
    if(existsSync(dest))throw Error('Refusing to overwrite '+dest);
    const r=await app.fetch(new Request('https://offline.invalid/v10/'+id+'.'+fmt+'?'+q,options));
    if(!r.ok)throw Error(await r.text());
    const data=new Uint8Array(await r.arrayBuffer());
    writeFileSync(dest,data,{flag:'wx'});
    console.log(JSON.stringify({dest,bytes:data.length}));
  }
}
