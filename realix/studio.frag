#version 330
in vec3 P,N,C,E;
in vec2 M;
out vec4 pixel;
uniform vec3 eye,key;
uniform mat4 light;
uniform sampler2DShadow depthMap;
const vec3 amber=vec3(1.,.47,.15);
const vec3 ice=vec3(.28,.64,1.);
float visibility(vec3 n){
 vec4 q=light*vec4(P+n*.0025,1.);
 vec3 s=q.xyz*.5+.5;
 if(any(greaterThan(abs(s.xy-.5),vec2(.498))))return 1.;
 float v=0.;
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)
 v+=texture(depthMap,s+vec3(vec2(i,j)/2048.,-.00045));
 return v/25.;
}
vec3 brdf(vec3 n,vec3 v,vec3 l,vec3 albedo,float m,float r){
 vec3 h=normalize(v+l);
 float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),nh=max(dot(n,h),0.);
 float a=max(.002,r*r*r*r),t=1.+nh*nh*(a-1.);
 float k=(r+1.)*(r+1.)*.125;
 vec3 f=mix(vec3(.04),albedo,m);
 f+=(1.-f)*pow(1.-max(0.,dot(h,l)),5.);
 return ((1.-m)*albedo*(1.-f)+f*a/(4.*t*t*mix(nl,1.,k)*mix(nv,1.,k)))*nl;
}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 if(dot(n,v)<0.)n=-n;
 vec3 back=normalize(vec3(-eye.x,.46,-eye.z));
 vec3 right=normalize(cross(back,vec3(0,1,0)));
 float radius=length(P.xz);
 bool floorPlane=M.x<0.;
 float metal=max(0.,M.x),rough=M.y;
 vec3 c=C;
 vec3 lum=E;
 if(floorPlane){
    float ring=abs(radius-.79);
    float stripes=1.-smoothstep(.002,.006,min(ring,abs(ring-.036)));
    lum=amber*stripes*.68;
    c=vec3(.014,.022,.038);
    c*=.65+.35*smoothstep(.05,.4,radius);
 }
 vec3 refl=reflect(-v,n);
 vec3 studio=vec3(.32,.44,.62)*(.5+.5*refl.y);
 studio+=vec3(2.8)*smoothstep(.90,.95,abs(dot(refl,right)))*smoothstep(-.3,.15,refl.y);
 studio+=amber*2.*smoothstep(.8,.95,dot(refl,back));
 vec3 col=lum+c*.19+studio*mix(vec3(.04),c,metal)*(1.-rough*.55);
 if(floorPlane) col+=vec3(.017,.026,.04);
 col+=brdf(n,v,key,c,metal,rough)*vec3(2.6,2.15,1.75)*visibility(n);
 col+=brdf(n,v,normalize(back+right*.65),c,metal,rough)*ice*(floorPlane?.32:3.5);
 col+=brdf(n,v,normalize(back-right*.65),c,metal,rough)*amber*(floorPlane?.32:4.);
 float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
 if(!floorPlane)col+=mix(amber,ice,smoothstep(-.3,.3,dot(n,right)))*edge*.35;
 float mist=smoothstep(1.15,5.,radius);
 vec3 haze=mix(vec3(.046,.017,.008),vec3(.006,.032,.068),smoothstep(-.48,.48,dot(-v,right)));
 haze*=.35+1.65*exp(-15.*pow(abs(dot(-v,right)),2.));
 col=mix(col,haze,mist);
 col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
 pixel=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);
}
