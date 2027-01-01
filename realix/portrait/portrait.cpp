#include "realix.h"
#include <chrono>
#include <cstring>
#include <cstdint>
struct RGBA {unsigned char r,g,b,a; V val()const {return V{float(r),float(g),float(b)}*(1.f/255);}};
struct Texture{
 int w,h;
 vector<RGBA> data;
 void load(){read(w); read(h); arrayRead(data,w*h);}
 V sample(float u,float v)const{
  float s=sat(u)*(w-1),t=sat(v)*(h-1);
  int x=min(w-2,int(s)),y=min(h-2,int(t));
  const auto *p=&data[y*w+x];
  return mix(mix(p[0].val(),p[1].val(),s-x),mix(p[w].val(),p[w+1].val(),s-x),t-y);
 }
};
struct Part{int tag;V tint;Texture color,bump;};
struct AV{V pos,n;float u,v;V T;float sign;};
vector<AV> raw;
vector<Part> parts;
vector<V> bake;
vector<Mesh> envMeshes;vector<Face> envFaces;vector<Point> envPoints;
void swapsets(){
 envMeshes.swap(meshes);envFaces.swap(faces);envPoints.swap(points);
}
void loadHead(){
 input.close();input.open("character.bin",ios::binary);
 int count;read(count);
 for(int k=0;k<count;k++){
  parts.emplace_back();auto &p=parts.back();
  int nv,ni;
  read(p.tag);read(nv);read(ni);read(p.tint);
  Mesh m{}; m.nv=nv;m.base=raw.size();raw.resize(raw.size()+nv);
  input.read((char*)&raw[m.base],nv*sizeof(AV));
  vector<unsigned> indices;arrayRead(indices,ni);
  for(int j=0;j<ni;j+=3)faces.push_back({indices[j]+m.base,indices[j+1]+m.base,indices[j+2]+m.base,(unsigned)k});
  p.color.load();p.bump.load();
  if(p.tag==1||p.tag==2||p.tag==3||p.tag==7){
   Mask mask{p.color.w,p.color.h,{}};
   for(auto &v:p.color.data)mask.alpha.push_back(v.a);
   masks.push_back(move(mask));m.label=masks.size();
  }
  meshes.push_back(move(m));
 }
 points.resize(raw.size());bake.resize(raw.size());input.close();
}
V ry(V a,float t){float c=cosf(t),s=sinf(t);return {a.x*c+a.z*s,a.y,-a.x*s+a.z*c};}
V rx(V a,float t){float c=cosf(t),s=sinf(t);return {a.x,a.y*c-a.z*s,a.y*s+a.z*c};}
float smooth(float t){t=sat(t);return t*t*(3-2*t);}
float gauss(float x){return expf(-x*x);}
float eyeShut,headrot,tilt,grin;
void animate(float t,bool start=false){
 float breath=sinf(1.56f*t-.9f);
 headrot=start?0:.142f-.169f*smooth((t-.45f)/3.95f)+.016f*sinf(t*1.92f);
 tilt=start?0:.03f+.045f*gauss((t-2.12f)/.48f)-.035f*smooth((t-2.f)/1.8f)+.01f*breath;
 auto blink=[&](float at){return smooth((t-at+.108f)/.095f)*(1-smooth((t-at-.026f)/.167f));};
 eyeShut=start?0:blink(2.04f)+blink(5.0f);
 grin=start?0:smooth((t-2.43f)/1.54f)*.8f+.16f*breath;
 float glance=start?0:.019f-.122f*smooth((t-1.93f)/.2f)+.035f*smooth((t-3.5f)/.18f)-.053f*smooth((t-4.90f)/.19f);
 for(int m=0;m<int(parts.size());m++){
  int tag=parts[m].tag;auto &batch=meshes[m];
  #pragma omp parallel for
  for(int i=batch.base;i<int(batch.base+batch.nv);i++){
   auto a=raw[i]; V p=a.pos,n=a.n;
   float influence=(tag==5||tag==6)?0:smooth((p.y-1.49f)/.083f);
   if(!start){
    bool left=p.x>.017f;V center=left?V{.04796f,1.66555f,.13023f}:V{-.01294f,1.6676f,.13895f};
    if(tag==1){
      p=center+rx(ry(p-center,glance),.044f-.047f*smooth((t-1.93f)/.18f)-tilt*.74f);
      p.z-=.0007f*eyeShut*eyeShut; n=rx(ry(n,glance),.044f-.047f*smooth((t-1.93f)/.18f)-tilt*.74f);
    }
    if((tag==0||tag==3)&&p.z>.11f){
      float arch=(.00184f*gauss((t-1.53f)/.49f)+.00103f*gauss((t-3.66f)/.69f))*(left?.69f:1);
      float brow=gauss((p.y-center.y-.012f)/.010f)*gauss((p.x-center.x)/.027f)*smooth((p.z-.11f)/.02f);
      p.y+=arch*brow;
    }
    if((tag==0||tag==2)&&p.z>.119f&&p.y>1.645f&&p.y<1.685f){
      V q=p-center;float u=q.x*1000,v=q.y*1000+2.55f+.045f*u;
      float gate=smooth((17.5f-fabsf(u))/6.5f)*smooth((12.4f-fabsf(v))/7.5f)*smooth((q.z-.0005f)/.008f);
      float squint=.074f+.086f*grin+.035f*gauss((t-1.f)/.7f);
      float a=(eyeShut+(1-eyeShut)*squint)*gate;
      if(v>-.08f){p.y-=a*.0071f;p.z+=a*.00074f;n=unit(n+V{0,.3f,.67f}*a);}
      else {p.y+=a*.00134f;p.z+=a*.00067f;}
    }
    if(tag==0||tag==4||(tag>=8&&tag<=10)){
      float f=gauss((fabsf(p.x-.016f)-.031f)/.017f)*gauss((p.y-1.593f)/.016f)*smooth((p.z-.115f)/.028f)*grin;
      p.y+=f*.00235f;p.x+=f*(p.x>.016f?.0019f:-.0017f);
    }
    const V pivot{0,1.539f,.043f};
    p=pivot+ry(rx(p-pivot,tilt*influence),headrot*influence);
    n=ry(rx(n,tilt*influence),headrot*influence);
    p.y+=breath*.0021f*smooth((p.y-1.23f)/.23f);p.z+=.0022f*breath*smooth((p.y-1.21f)/.24f)*(1-.75f*influence);
   }
   points[i]={p,n,a.pos,a.u,a.v};
  }
 }
}
void prelight(V key){
 animate(0,true);
 ifstream b("bake.dat",ios::binary);
 if(b&&b.read((char*)bake.data(),sizeof(V)*bake.size()))return;
 auto old=faces;
 faces.erase(remove_if(faces.begin(),faces.end(),[](auto f){return f.mesh>=8||f.mesh==2||f.mesh==3;}),faces.end());
 span=.81f;
 int last=meshes[7].base+meshes[7].nv;
 for(int j=0;j<148;j++){
  bool direct=j>=92;
  float h=(j+.5f)/92.f*2-1,z=sqrtf(sat(1-h*h)),phi=j*2.3999632f;
  V L{cosf(phi)*z,h,sinf(phi)*z};
  if(direct){
    V right=unit(cross(Y,key)),up=cross(key,right);
    L=unit(key+(right*cosf(phi)+up*sinf(phi))*(.65f*sqrtf((j-91.5f)/56)));
  }
  View lamp({0,1.577f,.052f},L,1.2f,S,S,S/.585f,true);
  raster(lamp,shadows);
  #pragma omp parallel for
  for(int i=0;i<last;i++){
    auto &p=points[i];float cosl=dot(p.n,L);
    float weight=direct?sat((cosl+.17f)/1.17f):sat(cosl);
    if(weight<=0)continue;
    V q=lamp.project(p.world+p.n*.00032f);
    if(q.x<0||q.x>=S||q.y<0||q.y>=S)continue;
    float depth=q.z-shadows[int(q.y)*S+int(q.x)].z;
    if(direct){
      bake[i].z+=weight;
      bake[i].y+=weight*sat(1.4f-depth*580.f);
    }else bake[i].x+=weight*(.04348f*sat(1.55f-depth*800.f));
  }
 }
 faces.swap(old);
 for(auto &a:bake){
  a.x=sat(a.x);a.y=(a.y+.45f)/(a.z+.45f);
 }
 ofstream file("bake.dat",ios::binary);file.write((char*)bake.data(),sizeof(V)*bake.size());
}
// Diffuse illumination across adjacent skin vertices.
void diffuse(){
  auto &skin=meshes[0];
  vector<V> sum(skin.nv);
  vector<float> weight(skin.nv);
  for(int iter=0;iter<4;iter++){
    fill(weight.begin(),weight.end(),0.f);fill(sum.begin(),sum.end(),V{});
    for(auto &f:faces)if(!f.mesh){
      V tri=bake[f.i]+bake[f.j]+bake[f.k];
      for(auto i:{f.i,f.j,f.k}){
        sum[i]=sum[i]+tri;weight[i]+=3;
      }
    }
    for(unsigned i=0;i<skin.nv;i++)if(weight[i])bake[i]=mix(bake[i],sum[i]*(1.f/weight[i]),.65f*smooth((raw[i].pos.y-1.54f)/.045f));
  }
}
V sun,edge;
V gaussian3(V a){return {gauss(a.x),gauss(a.y),gauss(a.z)};}
float high(float x,int k){x=sat(x);for(int i=0;i<k;i++)x*=x;return x;}
V portrait(const View &cam,Pixel px){
 auto &f=faces[px.face];auto &m=parts[f.mesh];int tag=m.tag;
 auto &a=points[f.i],&b=points[f.j],&c=points[f.k];
 float v=px.u,w=px.v,u=1-v-w;
 V n=unit(a.n*u+b.n*v+c.n*w),p=a.world*u+b.world*v+c.world*w;
 V view=unit(cam.eye-p),obj=a.local*u+b.local*v+c.local*w;
 if(dot(n,view)<0)n=n*-1;
 float s=a.u*u+b.u*v+c.u*w,t=a.v*u+b.v*v+c.v*w;
 V base=m.tint;
 if(tag<8){V al=m.color.sample(s,t);base=al*al*base;}
 V oc=bake[f.i]*u+bake[f.j]*v+bake[f.k]*w;
 float ao=oc.x,vis=oc.y;
 V geom=n;
 float grain=randomGrain(obj*V{6.1f,6.4f,6.8f});
 if(tag==0||tag==5){
  V T=unit(raw[f.i].T*u+raw[f.j].T*v+raw[f.k].T*w);
  if(tag==0)T=ry(rx(T,tilt),headrot);
  V B=cross(n,T)*raw[f.i].sign;
  V pert=m.bump.sample(s,t)*2-W;
  n=unit(n+(T*pert.x+B*pert.y)*(tag==0?.30f:.68f));
  base=base*(1+grain*(tag==0?.09f:.21f));
 }
 const V warm{1.0f,.812f,.64f},cool{.55f,.8f,1.05f},front{.92f,.97f,1.f};
 float side=sat(dot(n,V{.852f,.31f,.185f})),nl=dot(n,sun),nv=sat(dot(n,view));
 float rim=sat(dot(n,edge)),fres=fifth(1-nv);
 V refl=n*(2*nv)-view;
 float spot=sat(dot(refl,sun)), strip=high(dot(refl,edge),4);
 if(tag==1){
  float visible=sat(ao*1.8f);
  V o=obj.x>.017f?V{.05176f,1.66447f,.14523f}:V{-.01125f,1.66666f,.15208f};
  V q=(obj-o)*1000;
  float x=q.x-.19f*q.z,y=q.y+.06f*q.z;
  float dx=x-4.7f*(view.x-.28f-headrot)+1.28f,dy=y-1.39f;
  float wet=gauss(dx/.67f)*gauss(dy/.81f);
  float bounce=gauss((dx-1.14f)/.21f)*gauss((dy+.23f)/.56f);
  float lower=gauss((dx-4.47f)/.45f)*gauss((dy+3.45f)/.26f);
  V col=base*V{.76f,.73f,.65f}*(.185f+visible*.48f+sat(nl)*.39f*vis);
  float luma=base.y;
  col=col+V{.084f,.043f,.017f}*sat((.15f-luma)*12)*sat(base.x*15)*(.41f+sat(-n.y));
  float lid=sat(.52f-.093f*y);
  col=col*(.21f+lid*.64f)*(.32f+.68f*gauss(x/7.f));
  col=col+cool*(.017f*sat(.3f+y*.43f)+.2f*lower)+warm*(1.28f*wet+.46f*bounce+.034f*high(spot,4));
  return mix(col,V{.041f,.017f,.009f},smooth((eyeShut-.72f)*4.8f));
 }
 if(tag==0){
  float wrap=sat((nl+.258f)/1.258f);
  float open=.18f+.82f*ao;
  V color=base*(warm*V{1,1.08f,1.17f}*((wrap*1.19f+sat(nl)*.29f)*(.065f+.935f*vis)*(.4f+.6f*ao))
    +cool*((.093f+.103f*side+.05f*sat(n.y))*open)+V{.068f,.045f,.041f}*open);
  color=color+base*V{.14f,.019f,.01f}*(1-vis)*ao;
  float oily=gauss((obj.x-.018f)/.018f)*gauss((obj.y-1.654f)/.049f);
  float lip=gauss((obj.y-1.593f)/.009f)*gauss((obj.x-.016f)/.031f)*sat((obj.z-.14f)*100);
  float spec=(.042f*high(spot,3)+(.018f+oily*.038f+lip*.08f)*high(spot,5))*(.2f+.8f*vis)*ao;
  color=color+warm*spec+cool*(.008f*high(dot(refl,unit({.75f,.36f,.82f})),3)*ao);
  color=color+V{.97f,.53f,.28f}*(.09f*strip+.045f*rim)*ao*(.38f+fres)+base*warm*(rim*rim*.74f*ao);
  float stubble=smooth((1.644f-obj.y)*28.f)*smooth((obj.z-.078f)*25.f);
  float moustache=gauss((obj.y-1.607f)/.008f)*gauss((obj.x-.016f)/.036f);
  float jaw=1-gauss((obj.x-.016f)/.037f)*smooth((obj.y-1.554f)/.026f);
  color=color*(W-V{.36f,.26f,.18f}*sat(stubble*jaw+.7f*moustache));
  color=color+cool*(.075f*ao*high(1-nv,2)*side+.009f*side*ao);
  return color*.76f;
 }
 if(tag==2||tag==3){return base*.7f+V{.01f,.006f,.003f}*(.3f+.7f*ao);}
 if(tag==7||tag>=8){
   bool beard=tag>=8&&tag<=10;
   if(tag>=8){
     V root=unit(obj-(beard?V{.012f,1.602f,.093f}:V{.006f,1.685f,.038f}));
     n=unit(root+n*.28f);
     nl=dot(n,sun);rim=sat(dot(n,edge));strip=high(dot(n*2*dot(n,view)-view,edge),4);
   }
   float sheen=high(dot(n,unit(view+sun)),5);
   if(beard)return base*(.78f+sat(nl)*1.38f)+warm*(.006f+sheen*.012f);
   return base*(.31f+sat(nl)*.83f)+warm*(.011f*sheen+.054f*strip+.055f*rim*rim)+cool*(.003f+.009f*side);
 }
 return base*(warm*(1.25f*sat(nl)*vis)+cool*(.2f+.4f*side)+V{.07,.063,.05})*(.19f+.81f*ao)+warm*(.029f*high(spot,3)*ao+(.04f*rim+.11f*strip)*ao);
}
void blur(vector<V>&a,int w,int h,int r){
 vector<V>b(a.size());
 for(int it=0;it<3;it++){
  for(int y=0;y<h;y++){
   V sum{};
   auto at=[&](int x){return a[y*w+clamp(x,0,w-1)];};
   for(int x=-r;x<=r;x++)sum=sum+at(x);
   for(int x=0;x<w;x++){
    b[y*w+x]=sum*(1.f/(2*r+1));sum=sum-at(x-r)+at(x+r+1);
   }
  }
  for(int x=0;x<w;x++){
   V sum{};
   auto at=[&](int y){return b[clamp(y,0,h-1)*w+x];};
   for(int y=-r;y<=r;y++)sum=sum+at(y);
   for(int y=0;y<h;y++){
    a[y*w+x]=sum*(1.f/(2*r+1));sum=sum-at(y-r)+at(y+r+1);
   }
  }
 }
}
constexpr int BW=768,BH=432;
vector<V> background(const View &cam){
 swapsets();
 View small=cam;small.scale*=float(BW)/cam.width;small.width=BW;small.height=BH;
 vector<Pixel> pix;raster(small,pix);
 vector<V> bg(pix.size());
 for(int i=0;i<int(pix.size());i++){
   auto v=pix[i];
   V color{.21,.26,.28};
   if(v.face>=0){
    auto &f=faces[v.face];auto &mesh=meshes[f.mesh];
    V n=points[f.i].n;
    color=mesh.style.base*(.16f+.28f*sat(dot(n,sun)));
    if(mesh.finish==9)color={.078,.085,.093};
   }
   float y=float(i/BW)/BH;
   bg[i]=color*V{.43,.8,.96}*(1.35f-.79f*y)+V{.005,.014,.019};
 }
 blur(bg,BW,BH,6);
 // Out-of-focus practical lights projected from the RLX scene
 int sequence=0;
 for(auto&m:meshes)if(m.finish==9){
  for(unsigned k=0;k<m.copies;k++){
   int base=m.base+k*m.nv;V mid{};
   for(unsigned i=0;i<m.nv;i++)mid=mid+points[base+i].world;
   V pp=small.project(mid*(1.f/m.nv));sequence++;
   float amount=.25f+.72f*sq(sinf(sequence*44.764f));
   float rad=(8+6*amount)*cam.scale/cam.width;
   if(pp.x<-25||pp.x>BW+25)continue;
   for(int j=max(0,int(pp.y-2.6f*rad));j<min(BH,int(pp.y+2.6f*rad));j++)
   for(int i=max(0,int(pp.x-2.6f*rad));i<min(BW,int(pp.x+2.6f*rad));i++){
    float r2=(sq(i-pp.x)+sq(j-pp.y))/sq(rad);
    float disc=smooth((1.22f-r2)*2.5f)*(.71f+.29f*r2);
    bg[j*BW+i]=bg[j*BW+i]+m.style.base*(amount*(.51f*disc+.11f*expf(-.75f*r2)));
   }
  }
 }
 swapsets();return bg;
}
unsigned char film(float value,float noise){
 float v=max(0.f,value);
 float x=v*(v*1.44f+.19f)/(v*(1.42f*v+.526f)+.119f);
 return uint8_t(clamp(253.f*sqrtf(x)+noise+2,0.f,255.f));
}
int main(int argc,char**argv){
 #include "scene.inc"
 update(pose);swapsets();
 loadHead();sun=polar(az,el);edge=polar(123,25);
 auto first=chrono::steady_clock::now();
 prelight(sun);diffuse();
 int width=atoi(argv[1]),height=width*9/16;
 vector<unsigned char> image(width*height*3);
 vector<Pixel> data;
 int begin=atoi(argv[2]),end=atoi(argv[3]);
 for(int frame=begin;frame<=end;frame++){
  float t=frame/24.f,frac=frame/float(frames-1);
  float move=.45f*frac+.55f*smooth(frac);
  animate(t);
  float d=dist*(1.033f-.288f*move);
  float F=.5f*height/tanf(.27925268f);
  V look=target+V{.029f-.064f*move,-.025f+.072f*move,0};
  View cam(look,polar(yaw+sweep*move,pitch+2.7f-4.8f*move),d,width,height,F,false);
  vector<V> bg=background(cam);
  layered=true;raster(cam,data);layered=false;
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<height;y++)for(int x=0;x<width;x++){
   int i=y*width+x;
   V c;
   if(data[i].face>=0){
    c=portrait(cam,data[i]);
    auto tag=faces[data[i].face].mesh;
    if(under[i].face>=0&&(tag==2||tag==3||tag>=8)){
      float opacity=tag==3?.97f:tag==2?.72f:tag<=10?.76f:.82f;
      if(tag==2||tag==3){
       auto px=data[i];auto &f=faces[px.face];
       auto &a=points[f.i],&b=points[f.j],&e=points[f.k];
       float s=a.u+(b.u-a.u)*px.u+(e.u-a.u)*px.v,v=a.v+(b.v-a.v)*px.u+(e.v-a.v)*px.v;
       auto &tx=parts[tag].color;
       float coverage=tx.data[int(v*tx.h)*tx.w+int(s*tx.w)].a*(1.f/255);
       opacity*=sqrtf(coverage);
       if(tag==3)opacity*=.94f+.085f*cosf(s*1057+v*650)+.08f*sinf(s*2400-v*450);
      }
      c=mix(portrait(cam,under[i]),c,sat(opacity));
    }
   }
   else{
    float s=x*float(BW-1)/width,r=y*float(BH-1)/height;int ix=int(s),iy=int(r);
    const V *p=&bg[iy*BW+ix];
    c=mix(mix(p[0],p[1],s-ix),mix(p[BW],p[BW+1],s-ix),r-iy);
   }
   float dx=(x*2.f-width)/width,dy=(y*2.f-height)/height;
   float vignette=1-.22f*(dx*dx+dy*dy);
   unsigned z=uint32_t(i)*2654435761u+frame*13932139u;z^=z>>16;z*=0x7feb352dU;z^=z>>16;
   float grain=((z&255)/255.f-.5f)*3.2f;
   c=c*(vignette*.77f);
   image[i*3]=film(c.x,grain);image[i*3+1]=film(c.y,grain);image[i*3+2]=film(c.z,grain);
  }
  if(fwrite(image.data(),1,image.size(),stdout)!=image.size())return 1;
  fprintf(stderr,"Frame %d rendered in %.2fs total\n",frame,chrono::duration<double>(chrono::steady_clock::now()-first).count());
 }
}
