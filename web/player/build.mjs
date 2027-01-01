import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const notices=['THREE-LICENSE','MUXER-LICENSE'].map(x=>readFileSync(dir+x,'utf8')).join('\n');
await build({absWorkingDir:dir,entryPoints:['main.js'],outfile:'player.min.js',minify:true,bundle:true,format:'iife',target:'es2022',banner:{js:'/*!\n'+notices+'\n*/'}});
