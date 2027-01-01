import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Muxer,ArrayBufferTarget} from 'mp4-muxer';
import {sampleTrack} from '../../realix/sequence.mjs';

const canvas=document.querySelector('canvas'),status=document.querySelector('output');
const {name,src}=JSON.parse(document.querySelector('#job').textContent);
const q=new URL(src,location.href).searchParams;

const msg=text=>{status.hidden=!text;status.textContent=text};
function download(blob,ext){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name+'.'+ext;
  a.textContent='Save '+a.download;
  msg('');status.hidden=false;status.append(a);
  a.click();
  if(ext==='mp4'){
    const video=document.createElement('video');
    video.controls=true;video.loop=true;video.muted=true;video.src=a.href;
    canvas.replaceWith(video);video.play().catch(()=>{});
  }
}
async function encode(draw,w,h,seconds){
  if(!globalThis.VideoEncoder)throw Error('MP4 needs WebCodecs. Open the preview without export=mp4 or try Chrome.');
  const fps=Number(q.get('fps')||24);
  if(![24,30,60].includes(fps))throw Error('Use fps=24, 30 or 60');
  const level=Math.max(w,h)>1920?(fps>30?'34':'33'):(fps>30?'2a':'28');
  const config={codec:'avc1.6400'+level,width:w,height:h,framerate:fps,latencyMode:'realtime',
    bitrate:Math.min(65000000,Math.round(w*h*fps*.17)),avc:{format:'avc'}};
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('H.264 unavailable at this resolution. Try quality=720.');
  const target=new ArrayBufferTarget(),mux=new Muxer({target,video:{codec:'avc',width:w,height:h,frameRate:fps},fastStart:'in-memory'});
  let failure;
  const encoder=new VideoEncoder({output:(chunk,metadata)=>mux.addVideoChunk(chunk,metadata),error:e=>{failure=e}});
  encoder.configure(config);
  const n=Math.round(fps*seconds),stamp=i=>Math.round(1e6*i/fps);
  try{
    for(let i=0;i<n;i++){
      while(encoder.encodeQueueSize>3&&!failure)await new Promise(r=>setTimeout(r,12));
      if(failure)throw failure;
      draw(i/fps);
      const frame=new VideoFrame(canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)});
      try{encoder.encode(frame,{keyFrame:i%(2*fps)===0})}finally{frame.close()}
      if(i%4===0){msg('Rendering '+(i+1)+' / '+n);await new Promise(r=>setTimeout(r,0))}
    }
    await encoder.flush();if(failure)throw failure;
    mux.finalize();download(new Blob([target.buffer],{type:'video/mp4'}),'mp4');
  }finally{if(encoder.state!=='closed')encoder.close()}
}
async function start(){
  if(!['angle','frame','orbit'].every(k=>!q.has(k)||Number.isFinite(Number(q.get(k)))))throw Error('Invalid camera number');
  const low=q.get('low')==='1',actor=name==='amir',portrait=actor&&q.get('camera')==='portrait',night=q.get('sky')==='night'||['fire','explosion'].includes(name);
  const [w,h]=((s)=>q.get('aspect')==='square'?[s,s]:q.get('aspect')==='vertical'?[s*9/16,s]:[s,s*9/16])(q.get('quality')==='4k'?3840:q.get('quality')==='1080'?1920:q.get('quality')==='360'?640:1280);
  const renderer=new T.WebGLRenderer({canvas,antialias:!low,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setSize(w,h,false);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=night?.83:1.04;
  const res=await fetch(src);
  if(!res.ok)throw Error((await res.json()).error||'Model fetch failed');
  const model=await new GLTFLoader().parseAsync(await res.arrayBuffer(),'');
  const scene=new T.Scene(),root=model.scene,meta=root.userData;
  scene.add(root);
  const mixer=new T.AnimationMixer(root);
  for(const clip of model.animations)mixer.clipAction(clip).play();
  const seconds=Number(q.get('duration')||model.animations[0]?.duration||meta.duration||6);
  if(!(seconds>=1&&seconds<=10.001))throw Error('Duration must be 1 to 10 seconds');
  const sky=night?0x10182c:q.get('sky')==='sunset'?0xf1b98b:actor?0x1b2d38:0xbfd7e9;
  if(q.get('alpha')!=='1')scene.background=new T.Color(sky);
  const env=new T.PMREMGenerator(renderer),studio=new RoomEnvironment();
  scene.environment=env.fromScene(studio,.04).texture;
  scene.environmentIntensity=night?.25:actor?.42:.62;studio.dispose();env.dispose();
  const box=new T.Box3().setFromObject(root),center=box.getCenter(new T.Vector3()),dims=box.getSize(new T.Vector3());
  const radius=Math.max(.01,dims.length()/2);
  const height=Number(q.get('height')||1.792)/1.792;
  const aim=portrait?new T.Vector3(.012,1.61*height,.08):center;
  const camera=new T.PerspectiveCamera(32,w/h,radius*.001,radius*180);
  if(q.get('fog')==='1'||night)scene.fog=new T.FogExp2(sky,.12/radius);
  const key=new T.DirectionalLight(q.get('sky')==='sunset'?0xffb779:0xffe3c7,night?1:2.5);
  const [az,el,power]=meta.light||[-52,26,1];
  const polar=(a,e,d)=>new T.Vector3().setFromSphericalCoords(d,(90-e)*Math.PI/180,a*Math.PI/180);
  key.position.copy(center).add(polar(az,el,radius*3));
  key.intensity*=power;key.target.position.copy(center);scene.add(key,key.target);
  const rim=new T.DirectionalLight(0x98cffa,night?1.6:1.95);
  rim.position.set(1.2,.7,-1.3);scene.add(rim);
  renderer.shadowMap.enabled=q.get('low')!=='1';
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  const r=radius*1.12;
  Object.assign(key.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:radius*.01,far:radius*6});
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=radius*.0015;key.shadow.bias=-.0001;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const m=mesh.material;
    if(low && m.transmission){m.transmission=0;m.transparent=true;m.opacity=.58}
    mesh.castShadow=!m.transparent;mesh.receiveShadow=true;
    if(m.map)m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    if(m.name==='Skin'){
      m.roughness=.68;
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
          'float edgeGlow=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0); outgoingLight+=diffuseColor.rgb*vec3(.18,.055,.03)*edgeGlow;\n#include <opaque_fragment>');
      };
    }
    if(m.name==='Eyes')m.roughness=.15;
  });
  if(q.get('alpha')!=='1'&&q.get('floor')!=='0'){
    const floor=new T.Mesh(new T.PlaneGeometry(radius*32,radius*32),new T.ShadowMaterial({opacity:.32}));
    floor.rotation.x=-Math.PI/2;floor.position.set(center.x,Math.min(0,box.min.y)-.0001,center.z);
    floor.receiveShadow=true;scene.add(floor);
  }
  const distance=portrait?.91*height:actor?4.25*height:radius*3.85;
  const safeAspect=Math.min(1,w/h);
  const base=meta.view||[actor?14:-28,actor?3:19,distance,...aim.toArray()];
  const sweep=Number(q.get('orbit')??meta.orbit?.[1]??(actor?-28:55));
  if(!Number.isFinite(sweep))throw Error('Invalid orbit');
  const draw=t=>{
    mixer.setTime(t);
    const scripted=meta.shots?.length>0;
    const [yaw,pitch,d,...pos]=scripted?sampleTrack(meta.shots,t,true):base;
    const f=t/seconds;
    const a=Number(q.get('angle')??yaw)+(scripted?0:sweep*f);
    const z=d*(q.get('push')==='1'?1-.21*f:1)/(actor&&!portrait?1:safeAspect);
    camera.position.copy(polar(a,pitch,z)).add(new T.Vector3(...pos));camera.lookAt(...pos);
    renderer.render(scene,camera);
  };
  draw(0);canvas.dataset.ready='true';msg('');
  if(q.get('export')==='mp4')return encode(draw,w,h,seconds);
  if(q.get('export')==='png'){
    draw(Number(q.get('frame')||0));
    canvas.toBlob(b=>b&&download(b,'png'));return;
  }
  const start=performance.now();
  function tick(now){draw(((now-start)/1000)%seconds);requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
}
start().catch(e=>{msg(e.message);document.title='Forge3D render error';console.error(e)});
