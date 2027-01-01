// GLB postprocessor for the two local Amir topologies, in Y-up metres.
// Only call with a fresh buffer from person(). No arbitrary GLB input.
export function animateActor(bytes, q = new URLSearchParams()) {
  const motion = q.get('motion') ?? 'idle', face = q.get('face') ?? 'classic';
  const duration = Number(q.get('duration') ?? 4), mouth = q.get('mouth');
  if (!['none','idle','walk','run','jump','wave','talk'].includes(motion))
    throw Error('motion must be none, idle, walk, run, jump, wave or talk');
  if (!['classic','round','angular','broad'].includes(face))
    throw Error('face must be classic, round, angular or broad');
  if (!(duration >= 1 && duration <= 10)) throw Error('duration must be 1 to 10 seconds');
  if (mouth !== null && (motion !== 'talk' || !/^[0-9]{2,240}$/.test(mouth)))
    throw Error('mouth needs motion=talk and 2 to 240 jaw samples from 0 to 9');
  if (motion === 'none' && face === 'classic') return bytes;
  const dv = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const end = 20 + dv.getUint32(12,true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  if (motion !== 'none' && !doc.skins?.length) throw Error('Clips need rig=1');
  const bin = bytes.subarray(end+8), chunks = [bin], edits = [];
  let size = bin.length;
  // glTF streams are aligned to four-byte boundaries, including sparse indices.
  function view(array) {
    const n = doc.bufferViews.push({buffer:0, byteOffset:size, byteLength:array.byteLength})-1;
    chunks.push(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
    size += array.byteLength;
    const pad = (4-size%4)%4;
    if (pad) {chunks.push(new Uint8Array(pad));size += pad}
    return n;
  }
  function dense(values,type,count,extra={}) {
    const data = new Float32Array(values);
    return doc.accessors.push({bufferView:view(data),componentType:5126,count,type,...extra})-1;
  }
  function bounds(values,includeZero) {
    const min = Array(3).fill(includeZero?0:Infinity),max = min.map(x=>-x);
    for (let i=0;i<values.length;i++) {
      const d=i%3; min[d]=Math.min(min[d],values[i]);max[d]=Math.max(max[d],values[i]);
    }
    return {min,max};
  }
  function delta(values) {
    const count=values.length/3, indices=[], xyz=[];
    for (let i=0;i<count;i++) {
      const j=i*3;
      if (Math.max(Math.abs(values[j]),Math.abs(values[j+1]),Math.abs(values[j+2]))<1e-6) continue;
      indices.push(i);xyz.push(values[j],values[j+1],values[j+2]);
    }
    // Large deltas are cheaper dense, tiny expressions remain sparse.
    if (!indices.length || indices.length>count*.82) {
      const id=dense(values,'VEC3',count,bounds(values,false));
      doc.bufferViews[doc.accessors[id].bufferView].target=34962;
      return id;
    }
    const short=count<=65536;
    const sparse={count:indices.length,
      indices:{bufferView:view(short?new Uint16Array(indices):new Uint32Array(indices)),componentType:short?5123:5125},
      values:{bufferView:view(new Float32Array(xyz))}};
    return doc.accessors.push({componentType:5126,count,type:'VEC3',sparse,...bounds(xyz,true)})-1;
  }

  const height=Number(q.get('height')??1.792)/1.792,width=Number(q.get('width')??1);
  const sx=height*width, sy=height, sz=height*Math.sqrt(width);
  const sat=t=>Math.max(0,Math.min(1,t));
  function smooth(t) {t=sat(t);return t*t*(3-2*t)}
  const bell=x=>Math.exp(-x*x);
  const faces=[];
  // Calibrated in millimetres on the rest mesh. Deform facial hair and
  // eyelashes with their skin patches to avoid detached floating strands.
  for (const id of doc.scenes[doc.scene??0].nodes) {
    const node=doc.nodes[id], name=node.name;
    if (!['Skin','Lashes','Eyes','Stubble','Teeth','Brows'].includes(name)) continue;
    const mesh=doc.meshes[node.mesh], labels=[];
    if (motion!=='none') {
      if (['Skin','Lashes','Eyes'].includes(name)) labels.push('Blink');
      if (['Skin','Brows'].includes(name)) labels.push('BrowUp');
      if (['Skin','Stubble'].includes(name)) labels.push('Smile');
      if (motion==='talk' && ['Skin','Stubble','Teeth'].includes(name)) labels.push('JawOpen');
    }
    const reshape=face!=='classic' && ['Skin','Stubble'].includes(name);
    if (!reshape && !labels.length) continue;
    if (labels.length) {
      mesh.extras={...mesh.extras,targetNames:labels};
      mesh.weights=labels.map(()=>0);
      faces.push({id,labels});
    }
    for (const part of mesh.primitives) {
      const acc=doc.accessors[part.attributes.POSITION];
      const offset=(doc.bufferViews[acc.bufferView].byteOffset||0)+(acc.byteOffset||0);
      const input=new Float32Array(bin.buffer,bin.byteOffset+offset,acc.count*3);
      const base=reshape?input.slice():input;
      const morph=Object.fromEntries(labels.map(label=>[label,new Float32Array(base.length)]));
      for (let j=0;j<input.length;j+=3) {
        const x=input[j]*1000/sx, y=input[j+1]*1000/sy, z=input[j+2]*1000/sz;
        if (y<1520 || y>1708 || z<60) continue;
        const axis=16+.12*(z-150), side=x-axis, ax=Math.abs(side);
        if (reshape) {
          const gate=smooth((z-72)/42)*smooth((y-1520)/40)*smooth((1660-y)/24);
          const jaw=bell((y-1575)/36),cheek=bell((y-1623)/24),nose=bell((y-1627)/17)*bell(side/11);
          const form=face==='angular'?-.1*cheek-.04*jaw:face==='round' ? .12*cheek+.055*jaw:.15*jaw+.04*cheek;
          base[j]+=sx*.001*gate*side*form;
          base[j+1]+=sy*.001*gate*bell((y-1550)/19)*(face==='round'?4:face==='angular'?-4:0);
          base[j+2]+=sz*.001*gate*((face==='angular'?5:-2)*nose+(face==='round'?4:face==='angular'?-2:1)*cheek*bell((ax-43)/18));
        }
        if (morph.Blink) {
          const left=x>17,u=x-(left?46.79:-12.62),v=y-(left?1665.55:1667.6)+2.55+.045*u;
          const a=smooth((17.5-Math.abs(u))/6.5)*smooth((12.4-Math.abs(v))/7.5)*smooth((z-(left?128.6:137.2)-.5)/8);
          if (name==='Eyes') morph.Blink[j+2]=-.0007*sz;
          else {
            morph.Blink[j+1]=(v>-.08?-.0071:.00134)*a*sy;
            morph.Blink[j+2]=.00074*a*sz;
          }
        }
        if (morph.BrowUp) {
          const amplitude=bell((ax-31)/22)*bell((y-1679)/8)*smooth((z-105)/26);
          morph.BrowUp[j+1]=.0034*sy*amplitude;
        }
        if (morph.Smile) {
          const a=bell((ax-30)/16)*bell((y-1593)/14)*smooth((z-115)/28);
          morph.Smile[j]=.002*sx*a*Math.sign(side);
          morph.Smile[j+1]=.0038*sy*a;
        }
        if (morph.JawOpen) {
          const a=smooth((1594-y)/3)*smooth((z-82)/57)*smooth((y-1520)/27)*smooth((49-ax)/24);
          morph.JawOpen[j+1]=-.008*sy*a;
          morph.JawOpen[j+2]=-.0013*sz*a;
        }
      }
      if (reshape) {
        Object.assign(acc,bounds(base,false));
        edits.push({offset,data:new Uint8Array(base.buffer)});
      }
      if (labels.length) part.targets=labels.map(label=>({POSITION:delta(morph[label])}));
    }
  }
  if (motion!=='none') {
    const clip={name:motion,samplers:[],channels:[]};
    const count=Math.ceil(duration*30)+1;
    const times=Array.from({length:count},(_,i)=>duration*i/(count-1));
    const input=dense(times,'SCALAR',count,{min:[0],max:[Math.fround(duration)]});
    function channel(node,path,values) {
      const type=path==='weights'?'SCALAR':path==='rotation'?'VEC4':'VEC3';
      const output=dense(values,type,path==='weights'?values.length:count);
      const sampler=clip.samplers.push({input,output,interpolation:'LINEAR'})-1;
      clip.channels.push({sampler,target:{node,path}});
    }
    const joint=Object.fromEntries(doc.skins[0].joints.map(i=>[doc.nodes[i].name,i]));
    const tracks=new Map(), pelvis=[], expression=[];
    const rad=Math.PI/360, tau=2*Math.PI;
    const walk=motion==='walk', run=motion==='run', talk=motion==='talk';
    for (const t of times) {
      // XYZ Euler input, output unit quaternions. Integer cycles yield seamless gait loops.
      function rotate(bone,x=0,y=0,z=0) {
        const a=Math.sin(x*rad),b=Math.sin(y*rad),c=Math.sin(z*rad);
        const A=Math.cos(x*rad),B=Math.cos(y*rad),C=Math.cos(z*rad);
        if (!tracks.has(bone)) tracks.set(bone,[]);
        tracks.get(bone).push(a*B*C+A*b*c,A*b*C-a*B*c,A*B*c+a*b*C,A*B*C-a*b*c);
      }
      const f=t/duration, phase=tau*f, breath=Math.sin(phase*Math.max(1,Math.round(duration/3.8)));
      const gait=phase*Math.max(1,Math.round(duration*(run?1.45:.92)));
      const stride=walk||run?Math.sin(gait):0;
      // Hold still on both sides of a single ballistic jump.
      const jt=motion==='jump'?(t-duration/2)/Math.min(.26,duration*.23):4;
      const air=Math.max(0,1-jt*jt);
      const squat=Math.abs(jt)>1?bell((Math.abs(jt)-1.37)/.38)*smooth((Math.abs(jt)-1)*4):0;
      const wave=motion==='wave'?smooth(f*5)*smooth((1-f)*5):0;
      const greeting=wave*Math.sin(phase*Math.max(1,Math.round(duration*1.65)));
      const nod=talk?Math.sin(phase*Math.round(duration*1.25)):0;
      const drop=run ? .065 : walk ? .039 : 0;
      const lift=4.905*Math.min(.26,duration*.23)**2*air;
      pelvis.push(((walk||run) ? .021*Math.cos(gait):.004*breath)*sx,
        (.92+.002*breath-drop*stride*stride+lift-.096*squat)*sy,0);
      rotate('Pelvis',0,5*stride,walk||run?2*Math.cos(gait):0);
      rotate('Spine',(run?9:1)+9*squat-.65*breath,-6*stride,-1.3*breath);
      rotate('Chest',-1.5*breath,-5*stride,breath);
      rotate('Neck',-1.2*breath,2*stride,0);
      rotate('Head',1.35*breath+3*nod-(run?7:0),Number(q.get('turn')??0)+4*Math.sin(phase)+3*stride,2*breath-3*wave);
      for (const side of [-1,1]) {
        const tag=side>0?'.L':'.R', swing=side*stride;
        const arm=side>0?wave:0, hand=side>0?greeting:0;
        const recovery=walk||run?Math.max(0,side*Math.cos(gait)):0;
        const thigh=-(run?34:21)*swing-(run?21:11)*recovery-28*squat-14*air;
        const shin=(run?82:38)*recovery+56*squat+34*air;
        rotate('Thigh'+tag,thigh);
        rotate('Shin'+tag,shin);
        rotate('Foot'+tag,-thigh-shin+(run?35:17)*recovery+12*air);
        rotate('UpperArm'+tag,(run?34:18)*swing-33*arm+19*squat-95*air,0,side*(3+breath+45*arm+19*air));
        rotate('Forearm'+tag,-(run?70:walk?14:5)-91*arm+9*hand-17*air,0,15*arm);
        rotate('Hand'+tag,-5*arm+15*hand,0,21*hand);
      }
      let blink=0;
      const flashes=Math.max(1,Math.round(duration/2.7));
      for (let i=0;i<flashes;i++) {
        const dt=t-duration*(.44+i)/flashes;
        blink=Math.max(blink,smooth((dt+.102)/.086)*smooth((.166-dt)/.146));
      }
      let open=0;
      if (mouth) {
        const sample=f*(mouth.length-1),lo=Math.floor(sample),part=sample-lo;
        open=((1-part)*Number(mouth[lo])+part*Number(mouth[Math.min(lo+1,mouth.length-1)]))/9;
      } else if (talk) open=smooth(f*10)*smooth((1-f)*10)*(.53+.33*Math.sin(t*22)+.14*Math.sin(t*41));
      expression.push({Blink:blink,BrowUp:.19+.16*breath+.32*wave+.12*nod,
        Smile:.24*(1-Math.cos(phase))+.38*wave,JawOpen:open});
    }
    channel(joint.Pelvis,'translation',pelvis);
    for (const [bone,values] of tracks) channel(joint[bone],'rotation',values);
    for (const {id,labels} of faces)
      channel(id,'weights',expression.flatMap(sample=>labels.map(label=>sample[label])));
    doc.animations=[clip];
  }
  doc.buffers[0].byteLength=size;
  doc.asset.extras={...doc.asset.extras,actor:{face,motion,duration:motion==='none'?0:duration}};
  const json=new TextEncoder().encode(JSON.stringify(doc)),span=(json.length+3)&~3;
  const out=new Uint8Array(28+span+size),header=new DataView(out.buffer);
  out.set(bytes.subarray(0,20));header.setUint32(8,out.length,true);header.setUint32(12,span,true);
  out.fill(32,20,20+span);out.set(json,20);header.setUint32(20+span,size,true);header.setUint32(24+span,0x004e4942,true);
  let pos=28+span;
  for (const chunk of chunks) {out.set(chunk,pos);pos+=chunk.length}
  for (const {offset,data} of edits) out.set(data,28+span+offset);
  return out;
}
