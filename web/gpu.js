// Headless WebGL 2 render target. The browser supplies the graphics context.
(async()=>{
  const canvas=document.querySelector('canvas');
  try {
    const job=JSON.parse(document.getElementById('job').textContent);
    const s=R.parse(job.source),m=R.bake(s),w=new R.World(s,m);
    w.advance(job.time);
    const renderer=Renderer.create(canvas,atob(env64));
    renderer.load(s,m);
    const b=R.bounds(m);
    const cam=s.camera||[-28,18,b.size*2.85,...b.center];
    if(job.angle!==null)cam[0]=job.angle;
    const width=job.width;
    renderer.render(cam,w,width,width*9/16);
    document.title='Forge3D · Render complete';
    canvas.dataset.ready='true';
    if(job.save)canvas.toBlob(blob=>{
      const a=document.createElement('a');a.download='Forge3D.png';a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    });
  }catch(e){document.body.textContent=e.message;document.title='Render failed'}
})();
