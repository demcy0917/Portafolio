/** Los shaders de la escena. Lo pesado ya viene horneado en las imágenes; aquí se pone la luz. */

// three solo resuelve un #include si va solo en su línea.
const SALIDA = "\n#include <colorspace_fragment>\n";

/** Comprime los blancos como una película, en vez de cortarlos de golpe. */
const PELICULA = /* glsl */ `
vec3 pelicula(vec3 c){ return mix(c,.55+.45*(1.-exp(-(c-.55)/.45)),step(.55,c)); }`;

const RUIDO = /* glsl */ `
float azar(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float ruido(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(azar(i),azar(i+vec3(1,0,0)),f.x),mix(azar(i+vec3(0,1,0)),azar(i+vec3(1,1,0)),f.x),f.y),mix(mix(azar(i+vec3(0,0,1)),azar(i+vec3(1,0,1)),f.x),mix(azar(i+vec3(0,1,1)),azar(i+vec3(1,1,1)),f.x),f.y),f.z); }
float nube(vec3 p){ float v=0., a=.5; for(int i=0;i<OCT;i++){ v+=a*ruido(p); p=p*2.07+7.3; a*=.5; } return v; }`;

export const PLANETA_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
void main(){
  vUv=uv; vN=normalize(mat3(modelMatrix)*normal);
  vE=mat3(modelMatrix)*vec3(normal.z,0.,-normal.x);
  vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;
}`;

/**
 * Un planeta. Opciones: RELIEVE (montañas y cráteres), ROCA (sin aire: la luz
 * no se apaga hacia el borde, como en la Luna), GAS (sí se apaga), TIERRA (mar,
 * nubes y ciudades), ANILLO (sombra de los anillos), LUNAS (sombra de las
 * lunas) y CASILLA (toma su mapa de una lámina compartida).
 */
export const PLANETA_FRAG = /* glsl */ `
uniform sampler2D uMapa; uniform vec3 uAire; uniform vec3 uOcaso; uniform float uAireF; uniform float uSuave; uniform float uRelleno; uniform float uTiempo;
#ifdef RELIEVE
uniform sampler2D uRelieve; uniform float uFuerza; uniform float uPunto;
#endif
#ifdef TIERRA
uniform sampler2D uNubes; uniform sampler2D uLuces;
#endif
#ifdef ANILLO
uniform sampler2D uAnillo; uniform vec3 uEje; uniform vec3 uCentro; uniform vec2 uRadios;
#endif
#ifdef LUNAS
uniform vec4 uLunas[4];
#endif
#ifdef CASILLA
uniform float uCasilla;
#endif
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
${PELICULA}
void main(){
  vec3 N=normalize(vN), L=normalize(-vP), V=normalize(cameraPosition-vP), Ng=N, E=normalize(vE+vec3(1e-5)), No=cross(N,E);
  vec2 uv=vUv;
  #ifdef CASILLA
  uv=vec2((uCasilla+clamp(vUv.x,.004,.996))*.25,vUv.y);
  #endif
  #ifdef RELIEVE
  vec2 t=vec2(uPunto,uPunto*2.);
  float hx=texture2D(uRelieve,uv+vec2(t.x,0.)).r-texture2D(uRelieve,uv-vec2(t.x,0.)).r;
  float hy=texture2D(uRelieve,uv+vec2(0.,t.y)).r-texture2D(uRelieve,uv-vec2(0.,t.y)).r;
  N=normalize(N-uFuerza*(.000488/uPunto)*(hx*E+hy*No));
  #endif
  float nl=dot(N,L), ng=dot(Ng,L), mu=max(dot(Ng,V),0.);
  float luz=max(0.,(nl+uSuave)/(1.+uSuave))*smoothstep(-uSuave-.06,.10,ng);
  #ifdef ROCA
  { float m0=max(nl,0.); luz=mix(luz,1.45*m0/(m0+max(dot(N,V),0.)+.12)*smoothstep(-.02,.10,ng),.6); }
  #endif
  #ifdef GAS
  luz*=.5+.5*pow(mu,.42);
  #endif
  #ifdef ANILLO
  { float k=dot(uCentro-vP,uEje)/dot(L,uEje); if(k>0.){ float r=length(vP+L*k-uCentro); float a=texture2D(uAnillo,vec2((r-uRadios.x)/(uRadios.y-uRadios.x),.5)).a*step(uRadios.x,r)*step(r,uRadios.y); luz*=1.-a*.82; } }
  #endif
  #ifdef LUNAS
  for(int i=0;i<4;i++){ vec3 h=uLunas[i].xyz-vP; float k=dot(h,L); if(k>0.){ float s=length(h-L*k)/uLunas[i].w; luz*=1.-.93*smoothstep(1.12,.72,s); } }
  #endif
  // Al atardecer la luz cruza más aire y cambia de color.
  vec3 tono=mix(uOcaso,vec3(1.),smoothstep(-.10,.22,ng));
  vec3 c=texture2D(uMapa,uv).rgb; float dia=smoothstep(-.14,.42,ng);
  vec3 lleno=uRelleno*(.35+.65*mu)*vec3(.88,.95,1.08);
  #ifdef TIERRA
  float mar=texture2D(uRelieve,vUv).g*(1.-smoothstep(.16,.42,c.r));
  vec2 un=vUv+vec2(uTiempo*.0009,0.); float cs=max(sin(vUv.y*3.14159),.25);
  float nub=texture2D(uNubes,un).r; vec2 q=vec2(.0009,.0018);
  vec3 Nn=normalize(Ng-.85*((texture2D(uNubes,un+vec2(q.x,0.)).r-nub)*E+(texture2D(uNubes,un+vec2(0.,q.y)).r-nub)*No));
  float som=texture2D(uNubes,un+vec2(dot(L,E)/cs,dot(L,No)*2.)*.0019).r;
  lleno*=1.5; vec3 col=c*(luz*1.75*(1.-.55*som)*tono+lleno);
  // Reflejo del sol en el mar: un centro nítido y un brillo ancho por el oleaje.
  vec3 H=normalize(L+V); float nh=max(dot(Ng,H),0.), fr=.22+.78*pow(1.-max(dot(H,V),0.),3.);
  col+=vec3(1.,.90,.74)*tono*(pow(nh,340.)*1.5+pow(nh,46.)*.42)*fr*mar*dia*(1.-nub*.96)*(1.-som*.6);
  float ln=max(0.,(dot(Nn,L)+.10)/1.10)*smoothstep(-.12,.14,ng);
  col=mix(col,vec3(.96,.98,1.)*(ln*1.3*tono+lleno*.6),nub*.94);
  col+=texture2D(uLuces,vUv).rgb*smoothstep(.0,-.18,ng)*(1.-nub*.8)*1.7;
  #else
  vec3 col=c*(luz*1.4*tono+lleno);
  #endif
  col=mix(col,uAire*tono*dia*1.05,uAireF*(.07+.80*pow(1.-mu,3.2))*dia);
  gl_FragColor=vec4(pelicula(col),1.);
  ${SALIDA}
}`;

/** Aire visto de canto: se adelgaza hacia afuera y se enciende cuando el sol queda detrás. */
export const AIRE_FRAG = /* glsl */ `
uniform vec3 uAire; uniform vec3 uOcaso; uniform float uAireF; uniform float uHalo;
varying vec3 vN; varying vec3 vP;
void main(){
  vec3 N=normalize(vN), V=normalize(cameraPosition-vP), L=normalize(-vP); float d=dot(N,V);
  float h=clamp((uHalo*sqrt(max(1.-d*d,0.))-1.)/(uHalo-1.),0.,1.);
  float ng=dot(normalize(N-V*d),L), a=(exp(-h*4.2)-exp(-4.2))*1.02;
  float contra=pow(max(dot(-V,L),0.),5.);
  vec3 c=mix(mix(vec3(1.),uAire,.72+.28*h),uAire,.35); c*=mix(uOcaso*1.1,vec3(1.),smoothstep(-.12,.34,ng));
  gl_FragColor=vec4(min(c*(1.+contra*.8),1.),clamp(a*uAireF*smoothstep(-.34,.30,ng+contra*.4)*(1.+contra*1.4),0.,1.));
  ${SALIDA}
}`;

/** Sol: gránulos que hierven, regiones activas, filamentos y manchas. */
export const SOL_FRAG = /* glsl */ `
uniform sampler2D uMapa; uniform float uTiempo; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
${PELICULA}
void main(){
  float t=uTiempo, f=fract(t*.07), g=fract(t*.07+.5), w=abs(f*2.-1.);
  vec2 de=(texture2D(uMapa,vUv*vec2(3.,2.)+vec2(t*.0007,0.)).gg-.5)*vec2(.006,.010);
  float gr=mix(texture2D(uMapa,vUv+de*f).r,texture2D(uMapa,vUv+vec2(.37,0.)+de*g).r,w);
  vec3 m=vec3(0.,texture2D(uMapa,vUv,2.6).g,texture2D(uMapa,vUv).b); float hebra=texture2D(uMapa,vUv).g-m.g, mu=max(dot(normalize(vN),normalize(cameraPosition-vP)),0.);
  float act=smoothstep(.22,.80,m.g), v=(.09+.54*gr+.60*act*act+hebra*.8)*(.40+.60*pow(mu,.55)); v*=mix(.10,1.,smoothstep(.0,.95,m.b)); v+=smoothstep(.62,.9,m.g)*(1.-mu)*.22;
  vec3 c=mix(vec3(.12,.008,.0),vec3(.70,.085,.004),smoothstep(.02,.34,v)); c=mix(c,vec3(1.,.27,.018),smoothstep(.22,.52,v)); c=mix(c,vec3(1.,.56,.12),smoothstep(.44,.78,v)); c=mix(c,vec3(1.,.90,.62),smoothstep(.72,1.12,v));
  c+=vec3(1.,.30,.04)*pow(1.-mu,2.6)*.42;
  gl_FragColor=vec4(pelicula(c*1.12),1.);
  ${SALIDA}
}`;

/** Corona: penachos largos y desiguales, y protuberancias pegadas al borde. */
export const CORONA_FRAG = /* glsl */ `
uniform float uTiempo; uniform float uRadio; uniform float uAlfa; varying vec2 vUv;
${RUIDO}
void main(){
  vec2 p=vUv*2.-1.; float r=length(p), e=r/uRadio-1.; if(r>1.||e<-.08) discard; vec2 d=p/max(r,1e-4); e=max(e,0.);
  float t=uTiempo*.02;
  // Lejos del borde solo quedan los penachos anchos; lo fino se calcula donde se nota.
  float largo=ruido(vec3(d*1.7,t*.5+3.)), rayo=nube(vec3(d*7.,t+e*.22)), fino=e<1.1?mix(nube(vec3(d*24.,t*1.6-e*.35)),.42,smoothstep(.6,1.1,e)):.42, pr=0.;
  float c=exp(-e*mix(4.6,1.25,largo*largo*1.25))*(.10+.95*rayo*rayo*1.5+.38*(fino-.42))*.48;
  c+=exp(-e*11.)*.26+exp(-e*.95)*.06; c*=smoothstep(1.,.38,r);
  // Protuberancias: lenguas de plasma rojo que cuelgan del campo magnético.
  if(e<.22){ vec2 z=p/uRadio; z+=.16*vec2(nube(vec3(z*5.,t+2.)),nube(vec3(z*5.,t+31.)))-.08; float base=smoothstep(.50,.78,nube(vec3(normalize(z)*3.7,t*.6+20.))+.08), hilo=abs(nube(vec3(z*9.,t*2.4+9.))-.47);
  pr=base*exp(-hilo*24.)*exp(-pow(e/.075,1.5))*1.7+base*exp(-e*34.)*.6; }
  vec3 col=mix(vec3(1.,.34,.07),vec3(1.,.62,.28),exp(-e*3.2))*max(c,0.)+vec3(1.,.22,.05)*pr;
  float a=max(col.r,max(col.g,col.b)); gl_FragColor=vec4(min(col/max(a,1e-3),1.),min(a,1.)*uAlfa*smoothstep(-.03,.0,r/uRadio-1.));
  ${SALIDA}
}`;

export const ANILLO_VERT = /* glsl */ `
varying vec3 vL; varying vec3 vP; varying vec3 vEje;
void main(){ vL=position; vEje=normalize(mat3(modelMatrix)*vec3(0.,0.,1.)); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;

export const ANILLO_FRAG = /* glsl */ `
uniform sampler2D uAnillo; uniform vec2 uRadios; uniform vec3 uCentro; uniform float uPlaneta; uniform float uTiempo; uniform float uMensajes; uniform float uBrillo;
varying vec3 vL; varying vec3 vP; varying vec3 vEje;
${PELICULA}
void main(){
  float r=length(vL.xy); vec4 t=texture2D(uAnillo,vec2((r-uRadios.x)/(uRadios.y-uRadios.x),.5));
  vec3 L=normalize(-vP), V=normalize(cameraPosition-vP), h=uCentro-vP; float k=dot(h,L); float s=length(h-L*k);
  float sombra=k>0.?smoothstep(uPlaneta*.965,uPlaneta*1.02,s):1.;
  // Cara iluminada, o la de atrás, donde solo pasa la luz que dejan los anillos delgados.
  float cara=smoothstep(-.02,.02,dot(L,vEje)*dot(V,vEje)), contra=pow(max(dot(-V,L),0.),4.);
  vec3 c=t.rgb*mix(.40+.45*(1.-t.a)+contra*.5,1.12,cara)*(.05+sombra)*uBrillo; float a=t.a;
  if(uMensajes>0.){ float g=atan(vL.y,vL.x)/6.28318;
    for(int i=0;i<7;i++){ float f=float(i); float rr=mix(uRadios.x,uRadios.y,.16+.115*f); float v=(.055-.004*f)*(mod(f,2.)<.5?1.:.82);
      float d=fract(uTiempo*v+f*.37-g); float b=exp(-pow((r-rr)/(uPlaneta*.010),2.))*exp(-d*20.)*uMensajes; c+=vec3(1.,.86,.56)*b*.8; a=max(a,b*.7); } }
  gl_FragColor=vec4(pelicula(c),a);
  ${SALIDA}
}`;

export const ORBITA_VERT = /* glsl */ `
attribute float ang; varying float vA; void main(){ vA=ang; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const ORBITA_FRAG = /* glsl */ `
uniform float uAng; uniform float uAlfa; uniform vec3 uColor; varying float vA;
void main(){ float d=fract((vA-uAng)/6.28318); gl_FragColor=vec4(uColor,uAlfa*(.13+.87*pow(1.-d,3.))); ${SALIDA} }`;

/** Estrellas: las débiles son un punto; las brillantes llevan resplandor y las puntas de un telescopio. */
export const ESTRELLA_VERT = /* glsl */ `
attribute float brillo; attribute vec3 color; uniform float uPx; uniform float uTiempo; varying vec3 vC; varying float vA; varying float vG;
void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  float tit=1.+.08*sin(uTiempo*(.7+fract(brillo*77.)*1.6)+brillo*913.); vG=smoothstep(1.3,3.2,brillo);
  gl_PointSize=uPx*mix(1.25+min(brillo,1.6)*.85,9.+brillo*3.1,vG); vA=min(1.,.26+brillo*1.15)*tit; vC=mix(color,vec3(1.),.15); }`;
export const ESTRELLA_FRAG = /* glsl */ `
varying vec3 vC; varying float vA; varying float vG;
void main(){ vec2 q=gl_PointCoord-.5; float d=length(q);
  if(vG<.01){ gl_FragColor=vec4(vC,smoothstep(.5,.08,d)*vA); }
  else { float n=exp(-d*d*620.), h=exp(-d*15.)*.30, p=(exp(-abs(q.x)*110.)*exp(-abs(q.y)*11.)+exp(-abs(q.y)*110.)*exp(-abs(q.x)*11.))*.42*vG;
    gl_FragColor=vec4(mix(vC,vec3(1.),clamp(n*1.4,0.,1.)),min(1.,n*1.3+h+p)*smoothstep(.5,.34,d)*vA); }
  ${SALIDA} }`;

export const GALAXIA_VERT = /* glsl */ `
attribute vec3 luz; varying vec2 vUv; varying vec3 vC; void main(){ vUv=uv; vC=luz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const GALAXIA_FRAG = /* glsl */ `
uniform sampler2D uMapa; varying vec2 vUv; varying vec3 vC; void main(){ gl_FragColor=vec4(texture2D(uMapa,vUv).rgb*vC,1.); ${SALIDA} }`;

/** Fondo del cielo: se hunde lo tenue para que el espacio sea negro y solo resalte la Vía Láctea. */
const FONDO = /* glsl */ `vec3 fondo(vec3 c){ c*=vec3(1.,.86,.88); return c*(.06+.26*dot(c,vec3(.33))); }`;
export const FONDO_FRAG = /* glsl */ `
uniform sampler2D uMapa; varying vec2 vUv; ${FONDO} void main(){ gl_FragColor=vec4(fondo(texture2D(uMapa,vUv).rgb),1.); ${SALIDA} }`;

/** Polvo del cinturón de asteroides. */
export const POLVO_VERT = /* glsl */ `
attribute float tam; attribute vec3 color; uniform float uPx; varying vec3 vC; varying float vA;
void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; float s=tam*uPx*62./-m.z; gl_PointSize=clamp(s,1.,2.6*uPx); vA=min(1.,s)*smoothstep(4.,14.,-m.z); }`;
export const POLVO_FRAG = /* glsl */ `
varying vec3 vC; varying float vA; void main(){ gl_FragColor=vec4(vC,smoothstep(.5,.1,length(gl_PointCoord-.5))*vA*.8); ${SALIDA} }`;

/**
 * Agujero negro de Schwarzschild. Unidades: radio del horizonte = 1. Cada rayo
 * se curva con a = -1.5 h² r / r⁵; donde cruza el plano del disco suma su luz.
 */
export const AGUJERO_FRAG = /* glsl */ `
uniform sampler2D uCielo; uniform float uTiempo; uniform vec3 uX; uniform vec3 uY; uniform vec3 uZ; uniform float uCampo; varying vec2 vUv;
#define OCT 4
${RUIDO}
${FONDO}
const float ADENTRO=2.7, AFUERA=8.2, LADO=10.6;
vec3 cielo(vec3 d){ d=normalize(d); vec2 u=vec2(fract(atan(d.z,-d.x)/6.28318),1.-acos(clamp(d.y,-1.,1.))/3.14159); vec3 c=fondo(textureLod(uCielo,u,0.).rgb);
  vec3 g=d*150., i=floor(g); float z=azar(i); if(z>.93){ vec3 o=vec3(azar(i+3.),azar(i+7.),azar(i+11.))*.6+.2; float e=length(g-i-o); c+=vec3(.9,.95,1.)*exp(-e*e*90.)*(z-.93)*16.; } return c; }
float gas(vec3 c, float r, float w){ float a=w*1.9*pow(r,-1.5); float s=sin(a), k=cos(a); vec2 q=mat2(k,-s,s,k)*c.xz/r; return nube(vec3(q*2.4,r*2.6))*.62+nube(vec3(q*5.5,r*9.))*.48; }
void main(){
  vec2 q=(vUv*2.-1.); float rad=length(q); if(rad>1.){ gl_FragColor=vec4(0.); return; }
  // El disco se mira casi de canto y un poco ladeado.
  const float I=.155, G=-.34; vec2 b=mat2(cos(G),-sin(G),sin(G),cos(G))*q*LADO; float ci=cos(I), si=sin(I);
  vec3 p=vec3(b.x,b.y*ci+13.*si,13.*ci-b.y*si), v=vec3(0.,-si,-ci); vec3 h=cross(p,v); float h2=dot(h,h);
  vec3 luz=vec3(0.); float pasa=1.; bool cae=false;
  for(int i=0;i<PASOS;i++){
    float r=length(p); if(r<1.02){ cae=true; break; } if(r>15.&&dot(p,v)>0.) break;
    float dt=clamp((r-.9)*.105,.022,.9); vec3 a=-1.5*h2*p/pow(r,5.); vec3 vm=v+a*dt*.5, n=p+vm*dt; float rn=length(n); v=vm-.75*h2*n/pow(rn,5.)*dt;
    if(p.y*n.y<0.){ vec3 c=mix(p,n,p.y/(p.y-n.y)); float rc=length(c);
      if(rc>ADENTRO&&rc<AFUERA){
        float f=fract(uTiempo*.02), w=abs(f*2.-1.), d=mix(gas(c,rc,f*50.),gas(c+4.,rc,fract(f+.5)*50.),w);
        float x=(rc-ADENTRO)/(AFUERA-ADENTRO), den=smoothstep(0.,.05,x)*pow(1.-x,1.15)*smoothstep(.22,.86,d+.30*(1.-x));
        // Lo que gira hacia nosotros se ve más brillante y más azul.
        float vel=sqrt(.5/(rc-1.)), mira=dot(normalize(cross(vec3(0.,1.,0.),c)),-normalize(v)); float g=sqrt(1.-vel*vel)/(1.-vel*mira)*sqrt(1.-1./rc);
        float T=pow(ADENTRO/rc,.75)*mix(1.,g,.55)*.88; vec3 col=mix(vec3(.62,.10,.015),vec3(1.,.42,.10),smoothstep(.16,.42,T)); col=mix(col,vec3(1.,.80,.50),smoothstep(.38,.66,T)); col=mix(col,vec3(.96,.97,1.),smoothstep(.62,.98,T));
        luz+=pasa*col*den*pow(g*1.45,2.)*(.22+1.0*pow(ADENTRO/rc,1.7)); pasa*=1.-min(den*1.05,.94);
      } }
    p=n;
  }
  float borde=smoothstep(1.,.62,rad); vec3 col=luz;
  // Lo que escapa trae la luz del cielo de atrás, ya desviada.
  if(!cae){ vec3 e=vec3(v.x,v.y*ci-v.z*si,v.y*si+v.z*ci); e.xy=mat2(cos(G),sin(G),-sin(G),cos(G))*e.xy; e=normalize(e); vec2 k=q*uCampo+e.xy/max(-e.z,.15)*.42; col+=pasa*cielo(uX*k.x+uY*k.y-uZ); }
  if(!cae) col+=vec3(1.,.50,.18)*.035*exp(-max(rad*LADO-2.6,0.)*.5);
  col=1.-exp(-col*1.25); col=mix(col*12.92,1.055*pow(max(col,1e-5),vec3(1./2.4))-.055,step(.0031308,col));
  float a=max(borde,clamp(max(luz.r,luz.g)*2.,0.,1.)*smoothstep(1.,.94,rad)); gl_FragColor=vec4(col*a,a);
}`;
export const AGUJERO_VER_FRAG = /* glsl */ `uniform sampler2D uMapa; varying vec2 vUv; void main(){ gl_FragColor=texture2D(uMapa,vUv); }`;

/** Látigo de luz: un tubo por el que corre el golpe. */
export const LATIGO_FRAG = /* glsl */ `
uniform float uTiempo; uniform float uAlfa; varying vec2 vUv;
void main(){ float c=fract(uTiempo*.42); float f=c*1.5; float d=f-vUv.x; float g=(d>0.?exp(-d*5.5):exp(d*60.))*smoothstep(1.,.9,vUv.x);
  float punta=exp(-pow((vUv.x-1.)*14.,2.))*exp(-pow((f-1.02)*9.,2.))*2.;
  gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.,.93,.75),clamp(g*1.1+punta,0.,1.)),(g*.95+.012+punta)*uAlfa*smoothstep(0.,.25,vUv.x)); ${SALIDA} }`;

export const UV_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Holograma de Neptuno: meridianos que solo se encienden al paso de un barrido. */
export const HOLO_FRAG = /* glsl */ `
uniform float uTiempo; uniform float uAlfa; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){ vec2 g=vec2(vUv.x*36.,vUv.y*18.); vec2 d=abs(fract(g-.5)-.5)/fwidth(g); float l=1.-min(min(d.x,d.y),1.);
  float b=fract(uTiempo*.07); float s=exp(-pow((vUv.y-b*1.5+.25)*6.,2.)); float m=max(dot(normalize(vN),normalize(cameraPosition-vP)),0.);
  gl_FragColor=vec4(.72,.87,1.,(l*(.01+.34*s)+s*.04)*uAlfa*smoothstep(.0,.35,m)); ${SALIDA} }`;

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
