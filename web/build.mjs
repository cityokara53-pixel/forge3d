// Build one self-contained Worker. No npm install or network required.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const modules=['mesh','links','character','worker','realix/runtime','pixels','rays','human','v3','../realix/sequence','actors','worlds','clips','inspect','surfaces','v10'];
const presets=['scout','vase','starter'].map(name=>
  'const '+name+'='+JSON.stringify(JSON.parse(read('../examples/'+name+'.json')))+';');
const lib={pendulum:read('../realix/pendulum.rlx')};
for(const dir of ['../realix/bench/scenes/','./realix/']){
  for(const file of readdirSync(new URL(dir,import.meta.url)))
    if(file.endsWith('.rlx'))lib[file.slice(0,-4)]=read(dir+file);
}
const env=readFileSync(new URL('../realix/bench/assets/studio.hdr',import.meta.url)).toString('base64');
const gpu='const env64="'+env+'";\n'+read('../realix/bench/core.js')+'\n'+read('../realix/bench/webgl.js')+'\n'+read('./gpu.js');
const out=presets.concat(modules.map(name=>read('./'+name+'.mjs')
  .replace(/^import .*;$/gm,'').replace(/^export \{.*$/gm,'')
  .replace(/^export default \{/gm,'const legacyWorker = {')
  .replace(/^export (?=(?:async )?function )/gm,'')),
  'const v10Library='+JSON.stringify(lib)+';export default v10Service(service(legacyWorker,v10Library,'+JSON.stringify(gpu)+'),v10Library,'+JSON.stringify(read('./player/player.min.js'))+');').join('\n');
if(process.argv[2])writeFileSync(process.argv[2],out);
else process.stdout.write(out);
