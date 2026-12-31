const Renderer = (() => {
  const {
    X,
    Y,
    Z,
    O,
    I,
    rad,
    axes,
    mm,
    axis,
    vector,
    tx,
    unit,
    sub,
    dot,
    mul,
    add,
    cross,
    len,
    view,
    project,
    clamp,
  } = R;
  const vs = `#version 300 es
 layout(location=0) in vec3 a;
 layout(location=1) in vec3 b;
 layout(location=2) in vec2 st;
 layout(location=3) in mat4 instance;
 uniform mat4 vp,model,nmat;
 out vec3 P,N,localP; out vec2 uv;
 void main(){
 vec4 p=instance*vec4(a,1.);
 localP=p.xyz;P=(model*p).xyz;
 N=mat3(nmat)*mat3(instance)*b;uv=st;
 gl_Position=vp*vec4(P,1.);
 }`;
  const fs = `#version 300 es
 precision highp float;
 in vec3 P,N,localP;
 in vec2 uv;
 uniform vec3 eye,key,base;
 uniform float metal,rough,strength,size;
 uniform mat4 lamp;
 uniform sampler2D env,ink;
 uniform highp sampler2DShadow sun;
 uniform int kind;
 uniform bool label;
 out vec4 color;
 const float pi=3.14159265;
 float sq(float x){return x*x;}
 float hash(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 x){
 vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 vec3 d=vec3(0,1,0);
 return mix(mix(mix(hash(p),hash(p+d.yxx),f.x),mix(hash(p+d.xyx),hash(p+d.yyx),f.x),f.y),mix(mix(hash(p+d.xxy),hash(p+d.yxy),f.x),mix(hash(p+d.xyy),hash(p+1.),f.x),f.y),f.z);}
 vec3 environment(vec3 d,float mip){
 vec2 q=vec2(atan(d.x,d.z)*.159155+.52,acos(clamp(d.y,-1.,1.))*.31831);
 vec3 c=textureLod(env,q,mip).rgb;return c*c*c*24.;
 }
 float shadow(vec3 n){
 vec3 p=(lamp*vec4(P+n*.00036*size,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(p-.5),vec3(.499))))return 1.;
 float s=0.;float w=kind<0?.0027:.00083;
 for(int i=0;i<16;i++){
 float a=float(i)*2.4;
 s+=texture(sun,vec3(p.xy+vec2(cos(a),sin(a))*sqrt((float((i*5+2)%16)+.5)/16.)*w,p.z-.00029));
 if(i==4 && (s<=.00001 || s>=4.99999))return s*.2;
 }
 return s*.0625;
 }
 vec3 fres(vec3 f,float x){return f+(1.-f)*pow(clamp(1.-x,0.,1.),5.);}
 vec3 direct(vec3 l,vec3 n,vec3 v,float r,vec3 diffuse,vec3 f0){
 vec3 h=normalize(l+v);float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),nh=max(dot(n,h),0.);
 float alpha=sq(max(.035,r)),a2=sq(alpha),k=sq(r+1.)*.125;
 float spec=a2/(max(.000001,sq(1.+nh*nh*(a2-1.)))*4.*mix(nl,1.,k)*mix(nv,1.,k));
 return (diffuse+fres(f0,dot(v,h))*min(spec,25.))*nl;
 }
 void main(){
 vec3 n=normalize(N),v=normalize(eye-P); if(dot(n,v)<0.)n=-n;
 float oc=kind<0 && length(P.xz)>size*2.5 ? 1.:shadow(n);
 if(kind<0){
 float glow=exp(-.33*dot(P.xz,P.xz)/(size*size));
 vec3 floorCol=mix(vec3(.342,.392,.46),vec3(.67,.715,.78),glow);
 floorCol*=.43+.57*oc;
 color=vec4(pow(floorCol,vec3(.4545)),1.);return;}
 float alpha=label?texture(ink,uv).a:1.;if(alpha<.28)discard;
 vec3 c=base,p=localP/size;
 float r=rough,grain=noise(p*510.);
 if(kind==1){
 float streak=noise(p*vec3(25.,1900.,490.));
 c*=1.04+.18*streak+.075*grain;r=clamp(r+(streak-.5)*.17,.05,1.);
 }else if(kind==2||kind==4||kind==8){
 float a=noise(p*225.);
 float pattern=kind==8?sin(p.x*4200.)*cos(p.y*4200.):smoothstep(.24,.67,a)*2.-1.;
 n=normalize(n+vec3(pattern,grain-.5,noise(p*131.)-.5)*(kind==4?.065:.23));
 c*=.95+.25*pattern+.11*grain;
 }else if(kind==3){
 float g=sin(p.y*265.+p.z*92.+noise(p*vec3(2.,16.,6.))*11.+noise(p*79.)*1.9);
 c*=.76+.16*g+.25*noise(p*vec3(8.,330.,120.));r+=g*.032;
 }else if(kind==7){
 float h=sin(length(p.xz)*3500.);r+=.09*h;n=normalize(n+vec3(h*.08,0.,-h*.08));}
 vec3 L=reflect(-v,n);
 float nv=max(0.,dot(n,v));
 vec3 f0=mix(vec3(.04),c,metal);
 vec3 diff=(1.-metal)*c;
 vec3 refl=environment(L,clamp(r*8.5,0.,8.5));
 float panel=smoothstep(.85,.91,dot(L,normalize(vec3(-.6,.65,.42))))*smoothstep(.35,.48,L.y);
 float rim=smoothstep(.955,.993,dot(L,normalize(vec3(.9,.3,-.29))));
 refl+=vec3(1.3,1.42,1.57)*(panel+rim*1.7)*(1.-r);
 vec3 result=diff*mix(vec3(.26,.25,.24),vec3(.64,.68,.76),n.y*.5+.5);
 result+=refl*fres(f0,nv)*(1.-.65*r)*(.50+.50*oc);
 result+=direct(key,n,v,r,diff,f0)*vec3(1.18,1.12,1.05)*oc*strength;
 result+=direct(normalize(vec3(.8,.45,-.78)),n,v,max(.33,r),diff,f0)*vec3(.62,.76,.99);
 if(kind==5 && length(localP.xy)/size<.16){
 vec2 q=(uv-.5)*2.;float a=length(q);
 vec2 pupil=localP.xy/(size*.142)+v.xy*.12;
 float polar=length(pupil);
 float aperture=polar*cos(mod(atan(pupil.y,pupil.x)+.349,.698)-.349);
 float iris=smoothstep(.33,.342,aperture)-smoothstep(.68,.70,polar);
 float glint=pow(max(0.,dot(L,normalize(vec3(-.44,.55,.72)))),58.);
 
 vec3 tint=mix(vec3(.025,.17,.156),vec3(.105,.043,.23),smoothstep(.28,.86,polar));
 float rings=.07*pow(.5+.5*cos(polar*57.),12.);
 result=.055*result + tint*(.022+smoothstep(.31,.86,polar)*.18+rings*.6)+refl*(.029+tint*.28);
 result+=iris*(vec3(.009,.012,.018)+.004*cos(9.*atan(pupil.y,pupil.x)+5.*polar));
 result+=vec3(.015,.041,.054)*exp(-sq((polar-.71)*110.))+vec3(.08,.03,.09)*exp(-sq((polar-.88)*105.));
 result+=vec3(.038,.1,.082)*glint+vec3(.017,.02,.034)*exp(-sq((aperture-.332)*100.));
 result+=vec3(.028,.14,.1)*pow(max(0.,dot(L,normalize(vec3(.55,-.7,.43)))),12.);
 }
 if(kind==9)result+=c*2.5;
 result*=.86;
 result=clamp((result*(2.51*result+.03))/(result*(2.43*result+.59)+.14),0.,1.);
 color=vec4(pow(result,vec3(.4545)),1.);
 }`;
  const post = `#version 300 es
 precision highp float;
 in vec2 tc;uniform sampler2D img;uniform highp sampler2D dep;uniform vec2 px;
 uniform float nearZ,farZ;
 out vec4 color;
 float z(vec2 q){float d=texture(dep,q).r;return nearZ*farZ/(farZ-d*(farZ-nearZ));}
 void main(){
 vec3 c=texture(img,tc).rgb;
 float d=z(tc),ao=0.;
 float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))*6.28;
 for(int i=0;i<12;i++){
 float t=(float(i)+.5)/12.,angle=t*23.+seed;
 vec2 off=vec2(cos(angle),sin(angle))*(1.+.045*t*t/px.y)*px;
 float u=(d-z(tc+off))/d,w=(d-z(tc-off))/d;
 float bias=t*t*.012+.001;
 ao+=max(0.,smoothstep(bias,4.*bias,u)+smoothstep(bias,4.*bias,w)-.92)*(1.-smoothstep(.045,.15,max(u,w)));
 ao+=.38*max(0.,smoothstep(bias,4.*bias,max(u,w)+min(0.,min(u,w)))*(1.-smoothstep(.012,.07,max(u,w))));
 }
 vec3 a=texture(img,tc+vec2(px.x,0.)).rgb,b=texture(img,tc-vec2(px.x,0.)).rgb;
 vec3 e=texture(img,tc+vec2(0.,px.y)).rgb,f=texture(img,tc-vec2(0.,px.y)).rgb;
 c=mix(c,(a+b+e+f)*.25,.31*smoothstep(.22,.65,max(length(a-b),length(e-f))));
 c*=clamp(1.-.070*ao,.43,1.);
 color=vec4(c*(1.-.19*dot(tc-.5,tc-.5)),1.);
 }`;
  function decode(data) {
    let p = data.indexOf("1024\n") + 5,
      W = 1024,
      H = 512,
      row = new Uint8Array(4 * W),
      out = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      p += 4;
      for (let k = 0; k < 4; k++)
        for (let x = 0; x < W;) {
          let n = data.charCodeAt(p++);
          if (!n) throw Error("Invalid HDR data");
          if (n > 128) {
            n -= 128;
            row.fill(data.charCodeAt(p++), k * W + x, k * W + x + n);
          } else
            for (let j = 0; j < n; j++)
              row[k * W + x + j] = data.charCodeAt(p++);
          x += n;
        }
      for (let x = 0; x < W; x++) {
        let s = Math.pow(2, row[W * 3 + x] - 136) / 24,
          i = (y * W + x) * 4;
        for (let k = 0; k < 3; k++)
          out[i + k] = Math.min(255, 255 * Math.cbrt(row[k * W + x] * s));
        out[i + 3] = 255;
      }
    }
    return out;
  }
  function textMap(label) {
    let c = document.createElement("canvas");
    c.width = label.length * 70;
    c.height = 100;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.font = "bold 86px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, c.width / 2, 54, c.width);
    return c;
  }
  function create(canvas, hdr) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      preserveDrawingBuffer: true,
      alpha: false,
    });
    if (!gl)
      throw Error(
        "WebGL 2 is unavailable. Enable hardware acceleration in your browser.",
      );
    const G = gl;
    function program(a, b) {
      let prog = G.createProgram();
      [a, b].forEach((text, i) => {
        let sh = G.createShader(i ? G.FRAGMENT_SHADER : G.VERTEX_SHADER);
        G.shaderSource(sh, text);
        G.compileShader(sh);
        if (!G.getShaderParameter(sh, G.COMPILE_STATUS))
          throw Error(G.getShaderInfoLog(sh));
        G.attachShader(prog, sh);
      });
      G.linkProgram(prog);
      if (!G.getProgramParameter(prog, G.LINK_STATUS))
        throw Error(G.getProgramInfoLog(prog));
      return prog;
    }
    let P = program(vs, fs),
      shade = program(
        vs,
        "#version 300 es\nprecision highp float;void main(){}",
      ),
      pick = program(
        vs,
        "#version 300 es\nprecision highp float;uniform vec3 base;out vec4 outC;void main(){outC=vec4(base,1.);}",
      ),
      finish = program(
        "#version 300 es\nout vec2 tc;void main(){tc=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(tc*2.-1.,0.,1.);}",
        post,
      );
    let prog;
    const loc = (k) => prog[k] ?? (prog[k] = G.getUniformLocation(prog, k)),
      mat = (k, m) => G.uniformMatrix4fv(loc(k), false, m),
      vec = (k, v) => G.uniform3fv(loc(k), v),
      flt = (k, x) => G.uniform1f(loc(k), x),
      int = (k, x) => G.uniform1i(loc(k), x);
    function bind(t, i) {
      G.activeTexture(G.TEXTURE0 + i);
      G.bindTexture(G.TEXTURE_2D, t);
    }
    function tex(depth = false) {
      let t = G.createTexture();
      bind(t, 0);
      const param = (k, v) => G.texParameteri(G.TEXTURE_2D, k, v);
      param(G.TEXTURE_MIN_FILTER, depth ? G.NEAREST : G.LINEAR);
      param(G.TEXTURE_MAG_FILTER, depth ? G.NEAREST : G.LINEAR);
      param(G.TEXTURE_WRAP_S, G.CLAMP_TO_EDGE);
      param(G.TEXTURE_WRAP_T, G.CLAMP_TO_EDGE);
      return t;
    }
    function mip() {
      G.generateMipmap(G.TEXTURE_2D);
      G.texParameteri(
        G.TEXTURE_2D,
        G.TEXTURE_MIN_FILTER,
        G.LINEAR_MIPMAP_LINEAR,
      );
    }
    const env = tex();
    G.texImage2D(
      G.TEXTURE_2D,
      0,
      G.RGBA,
      1024,
      512,
      0,
      G.RGBA,
      G.UNSIGNED_BYTE,
      decode(hdr),
    );
    G.texParameteri(G.TEXTURE_2D, G.TEXTURE_WRAP_S, G.REPEAT);
    mip();
    const shadow = tex(),
      sun = G.createFramebuffer(),
      frame = G.createFramebuffer(),
      img = tex(),
      dep = tex(true);
    const S = 2048;
    bind(shadow, 0);
    G.texImage2D(
      G.TEXTURE_2D,
      0,
      G.DEPTH_COMPONENT24,
      S,
      S,
      0,
      G.DEPTH_COMPONENT,
      G.UNSIGNED_INT,
      null,
    );
    G.texParameteri(
      G.TEXTURE_2D,
      G.TEXTURE_COMPARE_MODE,
      G.COMPARE_REF_TO_TEXTURE,
    );
    G.bindFramebuffer(G.FRAMEBUFFER, sun);
    G.framebufferTexture2D(
      G.FRAMEBUFFER,
      G.DEPTH_ATTACHMENT,
      G.TEXTURE_2D,
      shadow,
      0,
    );
    G.drawBuffers([G.NONE]);
    G.readBuffer(G.NONE);
    let w = 0,
      h = 0;
    function resize(x, y) {
      if (w === x && h === y) return;
      canvas.width = w = x;
      canvas.height = h = y;
      G.bindFramebuffer(G.FRAMEBUFFER, frame);
      bind(img, 0);
      G.texImage2D(
        G.TEXTURE_2D,
        0,
        G.RGBA8,
        w,
        h,
        0,
        G.RGBA,
        G.UNSIGNED_BYTE,
        null,
      );
      G.framebufferTexture2D(
        G.FRAMEBUFFER,
        G.COLOR_ATTACHMENT0,
        G.TEXTURE_2D,
        img,
        0,
      );
      bind(dep, 0);
      G.texImage2D(
        G.TEXTURE_2D,
        0,
        G.DEPTH_COMPONENT24,
        w,
        h,
        0,
        G.DEPTH_COMPONENT,
        G.UNSIGNED_INT,
        null,
      );
      G.framebufferTexture2D(
        G.FRAMEBUFFER,
        G.DEPTH_ATTACHMENT,
        G.TEXTURE_2D,
        dep,
        0,
      );
      if (G.checkFramebufferStatus(G.FRAMEBUFFER) !== G.FRAMEBUFFER_COMPLETE)
        throw Error("Framebuffer allocation failed");
    }
    function upload(b) {
      let vao = G.createVertexArray(),
        buffers = [];
      G.bindVertexArray(vao);
      function buf(arr, target = G.ARRAY_BUFFER) {
        let t = G.createBuffer();
        buffers.push(t);
        G.bindBuffer(target, t);
        G.bufferData(target, arr, G.STATIC_DRAW);
      }
      buf(b.mesh.v);
      for (let i = 0; i < 3; i++) {
        G.enableVertexAttribArray(i);
        G.vertexAttribPointer(i, i === 2 ? 2 : 3, G.FLOAT, false, 32, i * 12);
      }
      buf(new Float32Array(b.instances.flat()));
      for (let j = 0; j < 4; j++) {
        G.enableVertexAttribArray(j + 3);
        G.vertexAttribPointer(j + 3, 4, G.FLOAT, false, 64, j * 16);
        G.vertexAttribDivisor(j + 3, 1);
      }
      buf(b.mesh.i, G.ELEMENT_ARRAY_BUFFER);
      G.bindVertexArray(null);
      let label = null;
      if (b.mesh.label) {
        label = tex();
        G.texImage2D(
          G.TEXTURE_2D,
          0,
          G.RGBA,
          G.RGBA,
          G.UNSIGNED_BYTE,
          textMap(b.mesh.label),
        );
        mip();
      }
      return {
        b,
        draw: () => {
          G.bindVertexArray(vao);
          G.drawElementsInstanced(
            G.TRIANGLES,
            b.mesh.i.length,
            G.UNSIGNED_INT,
            0,
            b.instances.length,
          );
        },
        label,
        free: () => {
          buffers.forEach((t) => G.deleteBuffer(t));
          G.deleteVertexArray(vao);
          if (label) G.deleteTexture(label);
        },
      };
    }
    let floor = upload({
      mesh: {
        v: new Float32Array([
          -1, 0, -1, 0, 1, 0, 0, 0, 1, 0, -1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0,
          0, 0, -1, 0, 1, 0, 1, 0, 0, 0,
        ]),
        i: new Uint32Array([0, 2, 1, 0, 3, 2]),
      },
      instances: [I()],
    });
    let batches = [],
      scene,
      model,
      shadowKey = "",
      last = "";
    const gpu = new Map();
    function load(s, m) {
      let fresh = new Set();
      scene = s;
      model = m;
      batches = m.groups.map((g) =>
        g.batches.map((b) => {
          let p = b.part,
            key = JSON.stringify([p.op, p.a, p.rep]);
          fresh.add(key);
          if (!gpu.has(key)) gpu.set(key, upload(b));
          return { ...gpu.get(key), b };
        }),
      );
      for (let [k, b] of gpu)
        if (!fresh.has(k)) {
          b.free();
          gpu.delete(k);
        }
      shadowKey = "";
      last = "";
    }
    let pickList = [];
    function render(camera, world, width, height, at = null) {
      let keyFrame = JSON.stringify([
        width,
        height,
        camera,
        scene.light,
        scene.mats,
        model.groups.map(({ o }) => [o.hidden, ...world.matrix(o)]),
      ]);
      if (!at && keyFrame === last) return;
      if (!at) last = keyFrame;
      resize(width, height);
      let [az, el, D, ...target] = camera;
      const direction = (a, e) => [
        Math.sin(a * rad) * Math.cos(e * rad),
        Math.sin(e * rad),
        Math.cos(a * rad) * Math.cos(e * rad),
      ];
      let eye = add(target, mul(direction(az, el), D)),
        near = D * 0.012,
        far = D * 160;
      let vp = mm(project(w, h, 32, near, far), view(eye, target)),
        key = direction(...scene.light);
      let bounds = R.bounds(model),
        size = bounds.size,
        center = bounds.center;
      let lamp = mm(
        [
          0.81 / size,
          0,
          0,
          0,
          0,
          0.81 / size,
          0,
          0,
          0,
          0,
          -0.35 / size,
          0,
          0,
          0,
          -0.7,
          1,
        ],
        view(add(center, mul(key, size * 2)), center),
      );
      let matrices = model.groups.map(({ o }) => world.matrix(o));
      function pass(program, v) {
        prog = program;
        G.useProgram(prog);
        mat("vp", v);
        if (prog === P) {
          bind(shadow, 0);
          bind(env, 1);
          bind(env, 2);
          int("sun", 0);
          int("env", 1);
          int("ink", 2);
          vec("eye", eye);
          vec("key", key);
          mat("lamp", lamp);
          flt("strength", scene.light[2]);
          flt("size", size);
          int("kind", -1);
          mat("model", R.trs([target[0], 0, target[2]], I(), [far, 1, far]));
          mat("nmat", I());
          floor.draw();
        }
        model.groups.forEach(({ o }, i) => {
          if (o.hidden) return;
          let m = matrices[i];
          mat("model", m);
          if (prog === P) mat("nmat", R.normalMatrix(m));
          for (let batch of batches[i]) {
            let p = batch.b.part;
            if (prog === P) {
              let style = scene.mats[p.mat];
              int("kind", R.finishes.indexOf(style.finish));
              int("label", batch.label ? 1 : 0);
              if (batch.label) bind(batch.label, 2);
              vec(
                "base",
                style.color
                  .slice(1)
                  .match(/../g)
                  .map((x) => (parseInt(x, 16) / 255) ** 2.2),
              );
              flt("metal", style.metal);
              flt("rough", style.rough);
            }
            if (prog === pick) {
              let id = pickList.push([i, p.mat]);
              vec("base", [(id & 255) / 255, (id >> 8) / 255, 0]);
            }
            if (prog === shade && batch.label) continue;
            let closed = !["turn", "sweep", "label"].includes(p.op);
            if (closed) G.enable(G.CULL_FACE);
            batch.draw();
            if (closed) G.disable(G.CULL_FACE);
          }
        });
        G.bindVertexArray(null);
      }
      G.enable(G.DEPTH_TEST);
      G.clearColor(0.65, 0.69, 0.76, 1);
      if (at) {
        G.bindFramebuffer(G.FRAMEBUFFER, frame);
        G.viewport(0, 0, w, h);
        G.clearColor(0, 0, 0, 1);
        G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT);
        pickList = [];
        pass(pick, vp);
        let pixel = new Uint8Array(4);
        G.readPixels(
          Math.floor(at[0] * w),
          h - 1 - Math.floor(at[1] * h),
          1,
          1,
          G.RGBA,
          G.UNSIGNED_BYTE,
          pixel,
        );
        return pickList[pixel[0] + pixel[1] * 256 - 1];
      }
      let tag = JSON.stringify([
        lamp,
        matrices,
        scene.objects.map((o) => o.hidden),
      ]);
      if (tag !== shadowKey) {
        shadowKey = tag;
        G.bindFramebuffer(G.FRAMEBUFFER, sun);
        G.viewport(0, 0, S, S);
        G.clear(G.DEPTH_BUFFER_BIT);
        G.enable(G.POLYGON_OFFSET_FILL);
        G.polygonOffset(1.15, 1.1);
        pass(shade, lamp);
        G.disable(G.POLYGON_OFFSET_FILL);
      }
      G.bindFramebuffer(G.FRAMEBUFFER, frame);
      G.viewport(0, 0, w, h);
      G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT);
      pass(P, vp);
      G.bindFramebuffer(G.FRAMEBUFFER, null);
      G.disable(G.DEPTH_TEST);
      prog = finish;
      G.useProgram(prog);
      bind(img, 0);
      bind(dep, 1);
      int("img", 0);
      int("dep", 1);
      G.uniform2f(loc("px"), 1 / w, 1 / h);
      flt("nearZ", near);
      flt("farZ", far);
      G.drawArrays(G.TRIANGLES, 0, 3);
    }
    return { load, render };
  }
  return { create, textMap };
})();
