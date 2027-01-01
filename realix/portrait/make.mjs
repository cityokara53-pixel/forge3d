import {person} from '../../web/human.mjs';
import fs from 'node:fs';
const q=new URLSearchParams('hd=1&width=1.025&age=40&smile=.34&skin=ffebd9&outfit=9eb3bd&haircolor=dbccbd');
const data=await person(q,async url=>new Response(fs.readFileSync('../../examples/amir-hd/'+url.split('/').at(-1))));
fs.writeFileSync('Harun.glb',data);
