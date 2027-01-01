// Bounded, data-only Realix sequence expansion.
export function sequence(source){
  if(source.length>48000) throw Error('Source exceeds 48000 characters');
  const lines=source.split(/\r?\n/).map(s=>s.replace(/\/\/.*/, '').trim()).filter(Boolean);
  const defs=new Map(),keys=new Map(),shots=[],output=[];
  let work=0,size=0,count=0;
  const fail=(i,msg)=>{throw Error('Statement '+(i+1)+': '+msg)};
  const id=/^[A-Za-z_]\w{0,31}$/;
  const ops=new Map([['+',(a,b)=>a+b],['-',(a,b)=>a-b],['*',(a,b)=>a*b],['/',(a,b)=>a/b],['%',(a,b)=>a%b],['min',Math.min],['max',Math.max],['<',(a,b)=>+(a<b)],['>',(a,b)=>+(a>b)],['==',(a,b)=>+(a===b)]]);
  const blocks=new Set(['repeat','define','when']),match=new Map(),stack=[];
  for(const [i,line] of lines.entries()){
    const cmd=line.split(/\s+/)[0];
    if(blocks.has(cmd))stack.push(i);
    if(cmd==='done'){
      if(!stack.length)fail(i,'Unexpected done');
      match.set(stack.pop(),i);
    }
  }
  if(stack.length)fail(stack.pop(),'Missing done');
  function run(start,end,env,depth){
    if(depth>12)throw Error('Sequence nesting limit');
    for(let i=start;i<end;i++){
      if(++work>6000)fail(i,'Expansion limit');
      let [cmd,...args]=lines[i].split(/\s+/);
      const val=x=>x.replace(/\$([a-zA-Z_]\w*)/g,(_,key)=>{
        if(!env.has(key))fail(i,'Unknown variable '+key);
        return String(env.get(key));
      });
      const number=x=>{
        const n=Number(val(x));
        if(!Number.isFinite(n)||Math.abs(n)>1e6)fail(i,'Numeric range');
        return n;
      };
      if(blocks.has(cmd)){
        const [name,...rest]=args,stop=match.get(i);
        if(cmd==='when'){
          if(args.length!==1)fail(i,'Expected when value');
          if(number(name))run(i+1,stop,new Map(env),depth+1);
        }else{
          if(!id.test(name||''))fail(i,'Invalid identifier');
          if(cmd==='define'){
            if(rest.some(k=>!id.test(k))||defs.has(name))fail(i,'Invalid definition');
            defs.set(name,{start:i+1,stop,params:rest});
          }else{
            if(rest.length!==1)fail(i,'Expected repeat name count');
            const n=number(rest[0]);
            if(!Number.isInteger(n)||n<0||n>128)fail(i,'Repeat limit 128');
            for(let j=0;j<n;j++){
              if(++work>6000)fail(i,'Expansion limit');
              run(i+1,stop,new Map(env).set(name,j),depth+1);
            }
          }
        }
        i=stop;continue;
      }
      if(cmd==='let'){
        const [name,a,op,b]=args;
        if(!id.test(name||'')||!(args.length===2||args.length===4&&ops.has(op)))fail(i,'Expected let name value [operator value]');
        const v=op?ops.get(op)(number(a),number(b)):number(a);
        env.set(name,number(String(v)));continue;
      }
      if(cmd==='use'){
        const d=defs.get(args.shift());
        if(!d||args.length!==d.params.length)fail(i,'Unknown definition or incorrect arguments');
        const child=new Map(env);
        d.params.forEach((k,j)=>child.set(k,number(args[j])));
        run(d.start,d.stop,child,depth+1);continue;
      }
      if(cmd==='key'||cmd==='shot'){
        const name=cmd==='key'?val(args.shift()||''):null, values=args.map(number);
        if(++count>1024||values.length!==7||values[0]<0||values[0]>60)fail(i,'Expected time and six coordinates');
        if(cmd==='shot'){
          if(values[3]<=0)fail(i,'Camera distance must be positive');
          shots.push(values);
        }else{
          if(!keys.has(name))keys.set(name,[]);
          keys.get(name).push(values);
        }
        continue;
      }
      const line=val(lines[i]);
      size+=line.length+1;if(size>48000)fail(i,'Expanded scene limit');
      output.push(line);
    }
  }
  run(0,lines.length,new Map(),0);
  for(const track of [...keys.values(),shots]){
    track.sort((a,b)=>a[0]-b[0]);
    if(track.some((p,i)=>i&&p[0]===track[i-1][0]))throw Error('Duplicate key time');
  }
  return {source:output.join('\n'),keys,shots};
}
export function sampleTrack(track,t,smooth=false){
  const i=track.findIndex(k=>k[0]>=t);
  if(i<=0)return track[i<0?track.length-1:0].slice(1);
  const a=track[i-1],b=track[i];
  let f=(t-a[0])/(b[0]-a[0]);
  if(smooth)f=f*f*(3-2*f);
  return a.slice(1).map((v,j)=>v+(b[j+1]-v)*f);
}
