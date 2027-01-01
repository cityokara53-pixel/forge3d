// Build the standalone browser edition entirely from local files.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const asset=p=>readFileSync(new URL('../examples/'+p,import.meta.url)).toString('base64');
const files={'Amir.glb':asset('Amir.glb')};
for(const suffix of ['aa','ab','ac','ad'])files['model.'+suffix]=asset('amir-hd/model.'+suffix);
const worker=execFileSync(process.execPath,[fileURLToPath(new URL('./build.mjs',import.meta.url))],{maxBuffer:6000000,encoding:'utf8'})
  .replace('export default v10Service(', 'const offlineApp=v10Service(');
const code=`
const assets=${JSON.stringify(files)};
async function fetch(url){
  const path=String(url);
  if(path.startsWith("blob:")||path.startsWith("data:"))return globalThis.fetch(url);
  if(path.startsWith('/v10/'))return offlineApp.fetch(new Request('https://local.invalid'+path));
  const key=path.split('/').at(-1);
  if(!Object.hasOwn(assets,key))throw Error('Offline asset missing');
  return new Response(Uint8Array.from(atob(assets[key]),c=>c.charCodeAt(0)));
}
${worker}
const endpoint=location.hash.slice(1).replace(/^\\//,'')||'motor.html';
const url=new URL('/v10/'+endpoint,'https://local.invalid');
if(!/^\\/v10\\/[\\w-]+\\.(?:html|glb|png|obj|stl|usda|rlx|json)$/.test(url.pathname))throw Error('Use #name.glb or #name.html');
const response=await offlineApp.fetch(new Request(url));
if(!response.ok)throw Error((await response.json()).error);
if(url.pathname.endsWith('.html')){
  const parsed=new DOMParser().parseFromString(await response.text(),'text/html');
  document.querySelector('#job').textContent=parsed.querySelector('#job').textContent;
  ${readFileSync(new URL('./player/player.min.js',import.meta.url),'utf8')}
}else{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(await response.blob());
  link.download=url.pathname.split('/').at(-1);
  link.textContent='Save '+link.download;
  document.querySelector('output').replaceChildren(link);link.click();
}
`;
writeFileSync(process.argv[2]||'Forge3D.html',`<!doctype html><meta charset="utf-8"><title>Forge3D Offline</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;color:white;background:#10171f;font:16px system-ui}a{color:#bcf}canvas,video{max-width:100%;max-height:100vh}output{position:fixed;bottom:12px}</style>
<canvas></canvas><output>Loading…</output><script type="application/json" id="job"></script>
<script>window.addEventListener('hashchange',()=>location.reload());(async()=>{${code.replace(/<\/script/gi,'<\\/script')}})().catch(e=>{document.querySelector('output').textContent=e.message;console.error(e)})</script>`);
