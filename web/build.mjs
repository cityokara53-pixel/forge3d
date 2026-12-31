// Build a self-contained Worker with no package installation or network access.
import {readFileSync, writeFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const modules=['./mesh.mjs','./links.mjs','./character.mjs','./worker.mjs'];
const presets=['scout','vase','starter'].map(name =>
  'const '+name+'='+JSON.stringify(JSON.parse(read('../examples/'+name+'.json')))+';');
const out=presets.concat(modules.map(path => read(path).replace(/^import .*;$/gm,'').replace(/^export (?=(?:async )?function )/gm,''))).join('\n');
if (process.argv[2]) writeFileSync(process.argv[2],out);
else process.stdout.write(out);
