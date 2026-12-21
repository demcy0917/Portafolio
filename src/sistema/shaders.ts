/** Los shaders de la escena. Son cortos a propósito: lo pesado ya viene horneado en las imágenes. */

// three solo resuelve un #include si va solo en su línea.
const SALIDA = "\n#include <colorspace_fragment>\n";

export const PLANETA_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
void main(){
  vUv=uv; vN=normalize(mat3(modelMatrix)*normal);
  vE=mat3(modelMatrix)*vec3(normal.z,0.,-normal.x);
  vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;
}`;

export const PLANETA_FRAG = /* glsl */ `
uniform sampler2D uMapa; uniform vec3 uAire; uniform float uAireF; uniform float uSuave; uniform float uRelleno; uniform float uTiempo;
#ifdef RELIEVE
uniform sampler2D uRelieve; uniform float uFuerza;
#endif
#ifdef TIERRA
uniform sampler2D uNubes; uniform sampler2D uLuces;
#endif
#ifdef ANILLO
uniform sampler2D uAnillo; uniform vec3 uEje; uniform vec3 uCentro; uniform vec2 uRadios;
#endif
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
void main(){
  vec3 N=normalize(vN), L=normalize(-vP), V=normalize(cameraPosition-vP), Ng=N;
  #ifdef RELIEVE
  vec2 t=vec2(1./2048.,1./1024.); vec3 E=normalize(vE+vec3(1e-5)), No=cross(N,E);
  float hx=texture2D(uRelieve,vUv+vec2(t.x,0.)).r-texture2D(uRelieve,vUv-vec2(t.x,0.)).r;
  float hy=texture2D(uRelieve,vUv+vec2(0.,t.y)).r-texture2D(uRelieve,vUv-vec2(0.,t.y)).r;
  N=normalize(N-uFuerza*(hx*E+hy*No));
  #endif
  float nl=dot(N,L), ng=dot(Ng,L);
  float luz=max(0.,(nl+uSuave)/(1.+uSuave))*smoothstep(-uSuave-.06,.10,ng);
  #ifdef ANILLO
  { float k=dot(uCentro-vP,uEje)/dot(L,uEje); if(k>0.){ float r=length(vP+L*k-uCentro); float a=texture2D(uAnillo,vec2((r-uRadios.x)/(uRadios.y-uRadios.x),.5)).a*step(uRadios.x,r)*step(r,uRadios.y); luz*=1.-a*.72; } }
  #endif
  vec3 c=texture2D(uMapa,vUv).rgb;
  float lleno=uRelleno*(.35+.65*max(dot(Ng,V),0.));
  #ifdef TIERRA
  float mar=smoothstep(.0,.06,c.b-c.r);
  vec2 un=vUv+vec2(uTiempo*.0011,0.); float nube=texture2D(uNubes,un).r; float sombra=texture2D(uNubes,un+vec2(.0022,-.0012)).r;
  c*=1.-sombra*.35; vec3 col=c*(luz*1.35+lleno);
  col+=vec3(1.,.86,.66)*pow(max(dot(reflect(-L,Ng),V),0.),13.)*mar*.26*(1.-nube);
  col=mix(col,vec3(1.)*(max(0.,(ng+.1)/1.1)*1.12+lleno*.9),nube*.92);
  col+=texture2D(uLuces,vUv).rgb*smoothstep(.10,-.16,ng)*(1.-nube*.7)*1.5;
  #else
  vec3 col=c*(luz*1.3+lleno);
  #endif
  float borde=pow(1.-max(dot(Ng,V),0.),3.2);
  col+=uAire*borde*uAireF*smoothstep(-.25,.4,ng);
  gl_FragColor=vec4(min(col,1.),1.);
  ${SALIDA}
}`;

export const AIRE_FRAG = /* glsl */ `
uniform vec3 uAire; uniform float uAireF; uniform float uLimbo;
varying vec3 vN; varying vec3 vP;
void main(){
  vec3 N=normalize(vN), V=normalize(cameraPosition-vP); float d=clamp(-dot(N,V)/uLimbo,0.,1.);
  float luz=smoothstep(-.45,.5,dot(N,normalize(-vP)));
  gl_FragColor=vec4(uAire,pow(d,2.6)*uAireF*luz);
  ${SALIDA}
}`;

export const SOL_FRAG = /* glsl */ `
uniform sampler2D uMapa; uniform float uTiempo; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){
  float t=uTiempo*.0016;
  float a=texture2D(uMapa,vUv+vec2(t,0.)).r, b=texture2D(uMapa,vec2(1.-vUv.x,vUv.y)+vec2(t*1.7+.3,.0)).r;
  float m=max(dot(normalize(vN),normalize(cameraPosition-vP)),0.);
  float v=clamp(pow(a*.62+b*.55,1.35)*(.34+.62*pow(m,.6)),0.,1.2);
  vec3 c=mix(vec3(.46,.05,.0),vec3(1.,.28,.02),smoothstep(.05,.42,v)); c=mix(c,vec3(1.,.66,.16),smoothstep(.36,.72,v)); c=mix(c,vec3(1.,.95,.74),smoothstep(.68,1.05,v));
  c+=vec3(1.,.32,.05)*pow(1.-m,3.)*.55;
  gl_FragColor=vec4(min(c*1.08,1.),1.);
  ${SALIDA}
}`;

export const CORONA_FRAG = /* glsl */ `
uniform sampler2D uMapa; uniform float uTiempo; uniform float uRadio; uniform float uAlfa; varying vec2 vUv;
void main(){
  vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x)/6.28318; float e=max(r/uRadio-1.,0.);
  // textureLod: el ángulo salta en ±180° y sin nivel fijo se vería una costura.
  float n=textureLod(uMapa,vec2(a+uTiempo*.0012,.5+e*.06),1.).r, n2=textureLod(uMapa,vec2(a*2.-uTiempo*.0009,.35+e*.04),1.).r;
  float c=exp(-e*3.1)*(.36+.62*n*n2*1.9)+exp(-e*.85)*.17; c*=smoothstep(1.,.45,r)*smoothstep(.93,1.,r/uRadio);
  gl_FragColor=vec4(mix(vec3(1.,.34,.06),vec3(1.,.83,.5),exp(-e*2.6)),c*uAlfa);
  ${SALIDA}
}`;

export const ANILLO_VERT = /* glsl */ `
varying vec3 vL; varying vec3 vP;
void main(){ vL=position; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;

export const ANILLO_FRAG = /* glsl */ `
uniform sampler2D uAnillo; uniform vec2 uRadios; uniform vec3 uCentro; uniform float uPlaneta; uniform float uTiempo; uniform float uMensajes; uniform float uBrillo;
varying vec3 vL; varying vec3 vP;
void main(){
  float r=length(vL.xy); vec4 t=texture2D(uAnillo,vec2((r-uRadios.x)/(uRadios.y-uRadios.x),.5));
  vec3 L=normalize(-vP), h=uCentro-vP; float k=dot(h,L); float s=length(h-L*k);
  float sombra=k>0.?smoothstep(uPlaneta*.96,uPlaneta*1.03,s):1.;
  vec3 c=t.rgb*(.16+sombra)*uBrillo; float a=t.a;
  if(uMensajes>0.){ float g=atan(vL.y,vL.x)/6.28318;
    for(int i=0;i<7;i++){ float f=float(i); float rr=mix(uRadios.x,uRadios.y,.16+.115*f); float v=(.055-.004*f)*(mod(f,2.)<.5?1.:.82);
      float d=fract(uTiempo*v+f*.37-g); float b=exp(-pow((r-rr)/(uPlaneta*.018),2.))*exp(-d*16.)*uMensajes; c+=vec3(1.,.86,.56)*b*.9; a=max(a,b*.8); } }
  gl_FragColor=vec4(min(c,1.),a);
  ${SALIDA}
}`;

export const ORBITA_VERT = /* glsl */ `
attribute float ang; varying float vA; void main(){ vA=ang; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const ORBITA_FRAG = /* glsl */ `
uniform float uAng; uniform float uAlfa; uniform vec3 uColor; varying float vA;
void main(){ float d=fract((vA-uAng)/6.28318); gl_FragColor=vec4(uColor,uAlfa*(.16+.84*pow(1.-d,3.))); ${SALIDA} }`;

export const ESTRELLA_VERT = /* glsl */ `
attribute float tam; attribute vec3 color; uniform float uPx; uniform float uTiempo; uniform float uLejos; varying vec3 vC; varying float vA;
void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m;
  vA=.78+.22*sin(uTiempo*(1.+fract(tam*7.3)*2.)+tam*91.); gl_PointSize=uLejos>0.?clamp(tam*uPx*uLejos/-m.z,1.,3.2*uPx):tam*uPx; if(uLejos>0.) vA*=smoothstep(5.,16.,-m.z); }`;
export const ESTRELLA_FRAG = /* glsl */ `
uniform float uAlfa; varying vec3 vC; varying float vA;
void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vC,smoothstep(.5,.05,d)*vA*uAlfa); ${SALIDA} }`;

/** Látigo de luz: un tubo por el que corre el golpe. */
export const LATIGO_FRAG = /* glsl */ `
uniform float uTiempo; uniform float uAlfa; varying vec2 vUv;
void main(){ float c=fract(uTiempo*.42); float f=c*1.5; float d=f-vUv.x; float g=(d>0.?exp(-d*5.5):exp(d*60.))*smoothstep(1.,.9,vUv.x);
  float punta=exp(-pow((vUv.x-1.)*14.,2.))*exp(-pow((f-1.02)*9.,2.))*2.;
  gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.,.93,.75),clamp(g*1.1+punta,0.,1.)),(g*.95+.05+punta)*uAlfa); ${SALIDA} }`;

export const UV_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Holograma de Neptuno: meridianos que se encienden al paso de un barrido. */
export const HOLO_FRAG = /* glsl */ `
uniform float uTiempo; uniform float uAlfa; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){ vec2 g=vec2(vUv.x*24.,vUv.y*12.); vec2 d=abs(fract(g-.5)-.5)/fwidth(g); float l=1.-min(min(d.x,d.y)/1.2,1.);
  float b=fract(uTiempo*.09); float s=exp(-pow((vUv.y-b*1.3+.15)*7.,2.)); float m=max(dot(normalize(vN),normalize(cameraPosition-vP)),0.);
  gl_FragColor=vec4(.72,.87,1.,(l*(.16+.84*s)+s*.10)*uAlfa*smoothstep(.0,.35,m)); ${SALIDA} }`;

/** Aroma de Venus: polvo dorado que sube en espiral. */
export const AROMA_VERT = /* glsl */ `
attribute vec4 dato; uniform float uTiempo; uniform float uPx; uniform float uR; varying float vA;
void main(){ float v=fract(dato.x+uTiempo*.018*(.6+dato.w)); float a=dato.y*6.28318+uTiempo*(.10+dato.w*.10)+v*3.4;
  float r=uR*(1.13+.62*v*(.35+dato.z)+.05*sin(uTiempo*.8+dato.y*40.)); float y=uR*(-.75+1.7*v+.10*sin(a*2.+dato.z*9.));
  float k=sqrt(max(1.-pow(y/(uR*2.1),2.),0.)); vA=sin(v*3.14159); vec4 m=modelViewMatrix*vec4(cos(a)*r*k,y,sin(a)*r*k,1.);
  gl_Position=projectionMatrix*m; gl_PointSize=max((.5+dato.z)*uPx*13./-m.z,1.); }`;
export const AROMA_FRAG = /* glsl */ `
uniform float uAlfa; varying float vA;
void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.82,.5,smoothstep(.5,.0,d)*vA*uAlfa); ${SALIDA} }`;
