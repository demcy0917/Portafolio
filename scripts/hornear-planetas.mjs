/**
 * Prepara las superficies de los planetas.
 *
 *   npm run planetas            todas
 *   npm run planetas -- marte   solo una
 *
 * Las superficies se calculan con shaders pesados (ruido de muchas octavas,
 * miles de cráteres, remolinos) una sola vez, en esta computadora, y se guardan
 * como imágenes WebP en `public/planetas/`. El navegador del visitante solo
 * muestra la imagen, así que el sitio corre bien en equipos modestos.
 *
 * Los continentes salen de Natural Earth (dominio público), vía `world-atlas`.
 * Necesita Google Chrome y `cwebp` instalados.
 */
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const destino = join(raiz, "public/planetas");
for (const d of ["2048", "4096"]) mkdirSync(join(destino, d), { recursive: true });

const COMUN = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 sale;
uniform sampler2D uTierra;
uniform sampler2D uCosta;
#define PI 3.14159265359

vec3 h33(vec3 p){
  uvec3 q = uvec3(ivec3(floor(p)) + 32768);
  q = q * uvec3(1664525u, 1013904223u, 2654435769u);
  q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
  q ^= q >> 16u;
  q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
  return vec3(q) / 4294967295.0;
}
float ruido(vec3 p){
  vec3 i = floor(p), f = fract(p);
  vec3 u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(h33(i+o)*2.-1., f-o)
  return 1.1*mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),
             mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);
}
float fbm(vec3 p, int n){ float a=.5, s=0.; for(int i=0;i<n;i++){ s+=a*ruido(p); p=p*2.03+vec3(17.1,9.2,5.7); a*=.5; } return s; }
float aspero(vec3 p, int n){ float a=.5, s=0.; for(int i=0;i<n;i++){ s+=a*ruido(p); p=p*2.11+vec3(7.3,1.9,4.1); a*=.66; } return s; }
float cresta(vec3 p, int n){ float a=.5, s=0., w=1.; for(int i=0;i<n;i++){ float r=1.-abs(ruido(p)*1.6); r*=r; s+=a*r*w; w=clamp(r*1.5,0.,1.); p=p*2.07+vec3(3.1,7.7,1.3); a*=.5; } return s; }
vec3 hex(int c){ return vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.; }
vec3 esfera(vec2 uv){ float f=uv.x*2.*PI, t=(1.-uv.y)*PI; return vec3(-cos(f)*sin(t), cos(t), sin(f)*sin(t)); }
vec3 punto(float lat, float lon){ return esfera(vec2((lon+180.)/360., (lat+90.)/180.)); }
float cerca(vec3 d, float lat, float lon, float grados){ float a=acos(clamp(dot(d,punto(lat,lon)),-1.,1.))*180./PI; return exp(-a*a/(2.*grados*grados)); }
vec3 girar(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a)); }

/* Arrastra un punto por un campo de remolinos, como un fluido visto desde arriba. */
vec3 fluir(vec3 d, vec3 esc, float fuerza, int pasos, int oct, float s){
  for(int i=0;i<pasos;i++){ vec3 p=d*esc+s; float e=.03, v=fbm(p,oct);
    vec3 g=vec3(fbm(p+vec3(e,0,0),oct)-v,fbm(p+vec3(0,e,0),oct)-v,fbm(p+vec3(0,0,e),oct)-v)/e*esc;
    d=normalize(d+cross(d,g)*fuerza); }
  return d;
}
/* Deforma un punto para que las manchas no salgan redondas. */
vec3 torcer(vec3 d, float e, float f){ return normalize(d+f*vec3(aspero(d*e,8),aspero(d*e+13.,8),aspero(d*e+27.,8))); }
/* Vórtice ovalado: gira lo que hay alrededor de un punto. */
vec3 vortice(vec3 d, vec3 c, float a, float b, float vueltas){
  if(dot(d,c)<0.) return d; vec3 e=normalize(cross(vec3(0,1,0),c)), n=cross(c,e); float r=length(vec2(dot(d,e)/a,dot(d,n)/b)); return girar(d,c,exp(-r*r*.7)*vueltas); }
float ovalo(vec3 d, vec3 c, float a, float b){ if(dot(d,c)<0.) return 99.; vec3 e=normalize(cross(vec3(0,1,0),c)), n=cross(c,e); return length(vec2(dot(d,e)/a,dot(d,n)/b)); }
/* Celdas: .x distancia al centro más cercano, .y al borde, .z azar de la celda. */
vec3 celdas(vec3 p){ vec3 ip=floor(p); float a=9., b=9., z=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){ vec3 c=ip+vec3(x,y,k), h=h33(c); float l=length(p-c-h); if(l<a){ b=a; a=l; z=h.x; } else if(l<b) b=l; } return vec3(a,b-a,z); }
/* Rayos claros de un cráter joven. */
float rayos(vec3 d, vec3 c, float largo, float s){ float a=acos(clamp(dot(d,c),-1.,1.))*180./PI; vec3 e=normalize(cross(vec3(.1,1.,.2),c)), n=cross(c,e); float g=atan(dot(d,n),dot(d,e));
  float r=0.; r+=pow(max(ruido(vec3(cos(g)*4.,sin(g)*4.,s))+.25,0.),2.2)*2.6; r+=pow(max(ruido(vec3(cos(g)*11.,sin(g)*11.,s+4.))+.12,0.),2.2)*3.;
  return clamp(r*exp(-a/largo*2.)*(.75+.8*ruido(d*24.+s))+exp(-a*a/(largo*largo*.012))*.9,0.,1.); }
/* Cráteres: .x altura, .y material claro expulsado */
vec2 crateres(vec3 d, float esc, float dens, float semilla){
  vec3 p=d*esc+semilla, ip=floor(p); vec2 r=vec2(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 c=ip+vec3(x,y,z), h=h33(c+semilla*3.);
    if(h.x>dens) continue;
    vec3 q=c+.25+.5*h33(c+91.); float R=.12+.34*h.y*h.y;
    float dist=length(p-q)/R; float bd=dist*(1.+.10*ruido(p*4./R*.3));
    float hoyo = bd<1. ? mix(-1.,.35,smoothstep(.35,1.,bd)) : .35*exp(-(bd-1.)*5.);
    hoyo += bd<.22 && R>.3 ? .35*(1.-bd/.22) : 0.;
    r.x += hoyo*R*1.6*step(bd,2.2)*(.45+.55*h.z);
    float ang=atan(dot(p-q,vec3(.3,.8,.5)),dot(p-q,vec3(.8,-.3,.1)));
    float rayo=pow(.5+.5*sin(ang*(7.+floor(h.y*9.))+ruido(p*3.)*4.),3.);
    if(h.z>.86) r.y += exp(-max(bd-.8,0.)*1.1)*(.35+.65*rayo)*step(.5,bd);
  }
  return r;
}
`;

const SUPERFICIES = {
  mercurio: /* glsl */ `
    float alto(vec3 d){ vec3 q=d+.012*vec3(ruido(d*18.),ruido(d*18.+5.),ruido(d*18.+9.));
      float s=crateres(q,3.,.6,2.).x*.80+crateres(q,6.5,.8,5.).x*.62+crateres(q,13.,.92,9.).x*.46+crateres(q,27.,.97,13.).x*.36+crateres(q,56.,.97,21.).x*.28+crateres(q,112.,.97,33.).x*.21+crateres(q,220.,.97,47.).x*.15;
      return s+aspero(d*6.,10)*.20; }
    vec3 color(vec3 d, float h){
      float m=aspero(d*1.7+4.,12), llano=smoothstep(.05,.45,fbm(d*1.9+20.,7));
      vec3 c=mix(hex(0x4b4642),hex(0x9b9186),smoothstep(-.5,.5,m));
      c=mix(c,hex(0x8d7560),llano*.5); c=mix(c,hex(0x4a5058),smoothstep(.1,.6,fbm(d*2.6+70.,7))*.35);
      c*=.78+h*.85+aspero(d*46.,6)*.20;
      float r=crateres(d,6.5,.8,5.).y*.5+crateres(d,13.,.92,9.).y*.5+crateres(d,27.,.97,13.).y*.42+crateres(d,56.,.97,21.).y*.4;
      r=r*.46*(.7+aspero(d*30.,6)); vec3 q=torcer(d,6.,.02); r+=rayos(q,punto(-11.,-31.),19.,3.)*.60+rayos(q,punto(12.,-6.),9.,9.)*.5+rayos(q,punto(-33.,12.),20.,5.)*.42+rayos(q,punto(57.,16.),30.,8.)*.42+rayos(q,punto(29.,-52.),11.,12.)*.5;
      return mix(c,hex(0xdcd6cc),clamp(r,0.,.82)); }`,
  luna: /* glsl */ `
    float mares(vec3 d){ d=torcer(d,3.2,.17); float n=aspero(d*6.,9)*.55, m=0.;
      m=max(m,cerca(d,33.,-16.,11.)*1.25); m=max(m,cerca(d,28.,17.,7.)*1.2); m=max(m,cerca(d,8.,30.,9.)*1.15); m=max(m,cerca(d,17.,59.,5.)*1.3); m=max(m,cerca(d,-7.,51.,7.)); m=max(m,cerca(d,-15.,35.,4.)*1.1);
      m=max(m,cerca(d,-24.,-38.,5.)*1.2); m=max(m,cerca(d,-20.,-16.,8.)*1.05); m=max(m,cerca(d,18.,-55.,13.)*1.15); m=max(m,cerca(d,-1.,-45.,11.)*1.05); m=max(m,cerca(d,44.,-50.,9.)); m=max(m,cerca(d,7.,-23.,8.)*.9); m=max(m,cerca(d,56.,-5.,5.)*.85); m=max(m,cerca(d,57.,22.,5.)*.8);
      m+=.28*(cerca(d,15.,-35.,26.)+cerca(d,10.,30.,20.)); return smoothstep(.46,.80,m+n*.6); }
    float alto(vec3 d){ vec3 q=d+.012*vec3(ruido(d*18.),ruido(d*18.+5.),ruido(d*18.+9.)); float m=mares(d), t=1.-m*.85;
      return (crateres(q,5.,.6,4.).x*.7+crateres(q,10.,.85,7.).x*.6+crateres(q,21.,.95,11.).x*.45)*t+(crateres(q,44.,.95,17.).x*.34+crateres(q,90.,.95,29.).x*.25)*(1.-m*.6)+aspero(d*7.,9)*.18*t-m*.10; }
    vec3 color(vec3 d, float h){ float m=mares(d); vec3 c=mix(hex(0xaaa59d),hex(0x55534f),m*.88); c*=.80+h*.55+aspero(d*22.,8)*.20; 
      d=torcer(d,6.,.015); float r=rayos(d,punto(-43.,-11.),48.,2.)*.75+rayos(d,punto(9.7,-20.),18.,6.)*.8+rayos(d,punto(8.,-38.),14.,4.)*.8+rayos(d,punto(24.,-47.),10.,7.)*.9+rayos(d,punto(-9.,61.),14.,9.)*.6+rayos(d,punto(16.,47.),9.,3.)*.6;
      return mix(c,hex(0xe6e2da),clamp(r,0.,.8)); }`,
  lunas: /* glsl */ `
    // Las cuatro lunas grandes de Júpiter, una por cuarto de la lámina: Io, Europa, Ganimedes y Calisto.
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d0, float h){
      vec2 m=vec2(vUv.x*4.,vUv.y); int n=int(m.x); vec3 d=esfera(vec2(fract(m.x),m.y));
      if(n==0){ float a=aspero(d*2.6+3.,10); vec3 c=mix(hex(0xc9a23c),hex(0xf2e6a4),smoothstep(-.4,.4,a)); c=mix(c,hex(0xb8642a),smoothstep(.1,.5,aspero(d*3.7+30.,9))*.55); c=mix(c,hex(0xeef0e2),smoothstep(.12,.5,fbm(d*4.+9.,8))*.6); c=mix(c,hex(0x7c4a2a),smoothstep(.72,.98,abs(d.y))*.6);
        for(int i=0;i<34;i++){ vec3 z=h33(vec3(float(i),3.,8.))*2.-1.; float g=acos(clamp(dot(d,normalize(z)),-1.,1.)), t=.03+.06*fract(z.x*7.3); c=mix(c,hex(0x2a1a12),exp(-g*g/(t*t*.10))*.95); c=mix(c,hex(0xe88a3a),exp(-pow((g-t)/(t*.35),2.))*.4); } return c*.95; }
      if(n==1){ vec3 c=mix(hex(0xd9d2c4),hex(0xf6f3ec),smoothstep(-.4,.4,aspero(d*2.+5.,9))); float l=0.; for(int i=0;i<5;i++){ float k=float(i); vec3 q=d*(1.5+k*1.1)+k*7.; q+=fbm(q*2.,5)*.35; l+=exp(-abs(ruido(q))*(46.+k*14.))*(.9-.1*k); } c=mix(c,hex(0x9a5a3a),clamp(l*.62,0.,.8)); return mix(c,hex(0xb98a63),smoothstep(.05,.5,fbm(d*3.+40.,8))*.35); }
      float a=aspero(d*2.+float(n)*9.,11); vec3 c=n==2?mix(hex(0x5e554c),hex(0xb3a898),smoothstep(-.35,.35,a)):mix(hex(0x3a332d),hex(0x6d6156),smoothstep(-.4,.5,a));
      vec2 k1=crateres(d,6.,.6,float(n)*5.),k2=crateres(d,14.,.8,float(n)*7.),k3=crateres(d,32.,.9,float(n)*8.); c*=.9+(k1.x+k2.x*.7+k3.x*.5)*.5; return mix(c,hex(0xe9e4da),clamp((k1.y+k2.y*.9+k3.y*.8)*(n==2?.42:.5),0.,.85)); }`,
  venus: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y); vec3 q=girar(d,vec3(0,1,0),-abs(lat)*1.7); q=fluir(q,vec3(1.6,3.8,1.6),.012,12,5,3.); q=fluir(q,vec3(5.,13.,5.),.0011,10,5,9.);
      vec3 e=vec3(q.x*1.2,q.y*4.2,q.z*1.2);
      float n=fbm(e*1.1+7.,9), n2=fbm(vec3(q.x*3.,q.y*15.,q.z*3.)+30.,9), n3=fbm(vec3(q.x*8.,q.y*42.,q.z*8.)+60.,7);
      vec3 c=mix(hex(0xb98a50),hex(0xe9cf9c),smoothstep(-.40,.24,n+n2*.4));
      c=mix(c,hex(0xfbf3dd),smoothstep(.02,.48,n+n2*.55)); c=mix(c,hex(0x9c6a38),smoothstep(.12,.5,-n2-n*.4)*.42);
      c=mix(c,hex(0xf5ead0),smoothstep(.75,1.25,abs(lat))*.65);
      return c*(.95+n2*.16+n3*.13); }`,
  marte: /* glsl */ `
    float valle(vec3 d){ float lon=atan(d.z,-d.x)*180./PI-180.; lon=lon<-180.?lon+360.:lon; float lat=asin(d.y)*180./PI; float v=0.;
      float q=fbm(d*7.,8)*7.5+fbm(d*24.,7)*2.4+fbm(d*70.,5)*.8;
      float l1=lat+7.2-2.4*sin((lon+92.)*.055)+q; v=max(v,exp(-pow(abs(l1)/1.5,2.6))*smoothstep(-96.,-90.,lon)*smoothstep(-40.,-50.,lon));
      float l2=lat+11.6-1.5*sin((lon+70.)*.08)+q*.8; v=max(v,.9*exp(-pow(abs(l2)/1.1,2.6))*smoothstep(-84.,-79.,lon)*smoothstep(-52.,-58.,lon));
      float l3=lat+4.4-1.*sin((lon+70.)*.1)+q*.9; v=max(v,.85*exp(-pow(abs(l3)/1.0,2.6))*smoothstep(-79.,-75.,lon)*smoothstep(-62.,-67.,lon));
      // Laberinto de la Noche al oeste y terreno caótico al este.
      v=max(v,smoothstep(.62,.95,cresta(d*21.,7))*exp(-pow(length(vec2((lon+101.)/7.,(lat+6.5)/4.5)),2.))*.9);
      v=max(v,smoothstep(.40,.90,cresta(d*17.+4.,8))*exp(-pow(length(vec2((lon+33.)/13.,(lat+3.)/9.)),2.))*.85); return v; }
    float volcan(vec3 d){ float s=0.; vec4 c[6]=vec4[6](vec4(18.6,-134.,8.5,1.),vec4(1.,-113.,5.,.75),vec4(-9.,-120.,5.,.75),vec4(11.,-104.,5.2,.75),vec4(40.,-110.,10.,.4),vec4(25.,147.,5.,.7));
      for(int i=0;i<6;i++){ float a=acos(clamp(dot(d,punto(c[i].x,c[i].y)),-1.,1.))*180./PI; float R=c[i].z; float an=ruido(d*40.)*.4; s+=c[i].w*(exp(-a*a/(R*R*.45))*(1.+.12*sin(a*9.+an*5.))-.55*exp(-pow(a/(R*.115+an*.2),6.))); } return s; }
    float alto(vec3 d){ float sur=smoothstep(.12,-.30,d.y+fbm(d*2.,5)*.4);
      vec2 a=crateres(d,4.,.42,3.),b=crateres(d,9.,.62,8.),c=crateres(d,22.,.72,15.);
      float e=crateres(d,46.,.8,25.).x*.26+crateres(d,92.,.8,31.).x*.18+crateres(d,185.,.8,41.).x*.12; float hel=cerca(d,-42.,70.,8.)*.9+cerca(d,-50.,-43.,6.)*.5;
      return (a.x*.8+b.x*.58+c.x*.4+e)*(.45+.55*sur)+aspero(d*3.2,12)*.30+cresta(d*6.,10)*.20-valle(d)*1.25+volcan(d)*.85-hel; }
    vec3 color(vec3 d, float h){
      vec3 q=fluir(d,vec3(5.),.0022,8,5,3.); float m=aspero(q*1.5+vec3(3.,8.,1.),12)*.8+.28*aspero(q*9.,9);
      vec3 c=mix(hex(0xa4583a),hex(0xd2a077),smoothstep(-.35,.5,m));
      // Regiones oscuras y claras con nombre: Syrtis, Acidalium, Erythraeum, Solis Lacus, Sirenum, Cimmeria; Arabia, Tharsis, Hellas.
      vec3 d0=d; d=torcer(d,2.6,.26); d=torcer(d,9.,.06); float osc=.30*smoothstep(.1,-.45,d.y)+cerca(d,10.,69.,8.)*1.3+cerca(d,0.,70.,5.)+cerca(d,46.,-28.,11.)*1.15+cerca(d,-24.,-36.,10.)+cerca(d,-27.,-88.,4.5)*.95+cerca(d,-32.,-155.,14.)*.85+cerca(d,-24.,130.,13.)*.95+cerca(d,-30.,105.,10.)*.6+cerca(d,-4.,-3.,6.)*1.+cerca(d,-8.,20.,9.)*.7+cerca(d,-18.,-60.,8.)*.55+cerca(d,-38.,20.,12.)*.55;
      float cla=cerca(d,22.,18.,14.)+cerca(d,2.,-108.,15.)*.9+cerca(d,-42.,70.,8.)*1.2+cerca(d,25.,160.,15.)*.8+cerca(d,25.,-75.,9.)*.35;
      float n=aspero(q*5.+40.,11)*.95+aspero(q*19.,8)*.35; osc=smoothstep(.26,1.05,osc*.92+n*.85-cla*.35); d=d0;
      c=mix(c,hex(0xdca670),smoothstep(.2,1.,cla+n*.4)*.55); c=mix(c,mix(hex(0x3e2822),hex(0x5e3a2a),smoothstep(-.3,.3,n)),osc*.86);
      c=mix(c,hex(0x8a5236),valle(d)*.40); c*=.80+min(h,.42)*.52+aspero(d*52.,7)*.17;
      float v=0.; v+=cerca(d,18.6,-134.,3.4); c=mix(c,hex(0xb9805a),v*.4);
      float lat=abs(asin(d.y))*180./PI+aspero(d*9.,9)*7.; float lim=d.y>0.?81.:85.; float hielo=smoothstep(lim-1.2,lim+1.6,lat)*(1.-.75*smoothstep(.70,.92,cresta(girar(d,vec3(0,1,0),abs(d.y)*22.)*9.,6))*smoothstep(90.,84.,lat));
      c=mix(c,hex(0xf6efe8),hielo); return mix(c,hex(0xe8d3bd),smoothstep(66.,84.,lat)*.18); }`,
  jupiter: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 banda(float l){
      const int N=23;
      float g[N]=float[N](-90.,-66.,-56.,-49.,-43.,-37.,-33.,-27.,-21.,-17.,-9.,-6.,0.,5.5,8.,16.,19.,24.,28.,33.,42.,58.,90.);
      int  c[N]=int[N](0x5f6069,0x7d766f,0x9a8c7e,0xb9a894,0x9c846f,0xc9b7a1,0xa88d74,0xe6d8c3,0xe0cbb0,0x8d5a40,0x9c6245,0xdcc6a6,0xf1e8d6,0xe9dcc4,0x7c4229,0xa8694a,0xeadcc6,0xf0e6d4,0xb8946f,0xdccab1,0xa8937f,0x867d77,0x5b5e69);
      vec3 r=hex(c[0]); for(int i=1;i<N;i++) r=mix(r,hex(c[i]),smoothstep(g[i-1]+(g[i]-g[i-1])*.42,g[i-1]+(g[i]-g[i-1])*.92,l)); return r; }
    vec3 color(vec3 d0, float h){
      vec3 gc=punto(-22.,-60.); float r=ovalo(d0,gc,.215,.118); vec3 d=vortice(d0,gc,.235,.135,6.5);
      vec3 oc[9]; float ot[9]; for(int i=0;i<9;i++){ vec3 az=h33(vec3(float(i)*7.+3.,2.,5.)); oc[i]=punto(-33.6+az.x*1.4-.7,-168.+float(i)*39.+az.y*18.); ot[i]=.020+az.z*.016; d=vortice(d,oc[i],ot[i]*1.5,ot[i],7.); }
      for(int i=0;i<16;i++){ vec3 az=h33(vec3(float(i)*5.+1.,9.,31.)); float la=az.x>.5?mix(38.,58.,az.y):mix(-60.,-42.,az.y); d=vortice(d,punto(la,az.z*360.-180.),.030,.018,5.); }
      float lat0=asin(clamp(d.y,-1.,1.))*180./PI; float polo=smoothstep(48.,66.,abs(lat0));
      vec3 q=fluir(d,vec3(5.,15.,5.),.00115,14,5,2.); q=fluir(q,mix(vec3(13.,38.,13.),vec3(16.,20.,16.),polo),.00022,16,5,8.);
      // Estela revuelta al oeste de la Gran Mancha y festones en el borde del cinturón norte.
      float est=smoothstep(.0,.25,ovalo(d0,punto(-17.,-84.),.40,.085)); est=exp(-pow(ovalo(d0,punto(-16.,-85.),.42,.080),2.)); vec3 qe=fluir(q,vec3(24.,34.,24.),.00042,14,4,20.); q=normalize(mix(q,qe,est));
      float lat=asin(clamp(q.y,-1.,1.))*180./PI;
      float w=fbm(vec3(q.x*3.,q.y*18.,q.z*3.)+4.,8), fino=fbm(vec3(q.x*7.,q.y*58.,q.z*7.)+11.,9), hilo=fbm(vec3(q.x*16.,q.y*150.,q.z*16.)+31.,7);
      vec3 c=banda(lat+w*3.2+fino*1.7);
      c=mix(c,hex(0xf8f1e4),smoothstep(.06,.42,w+fino*.5)*.38*(1.-polo)); c=mix(c,hex(0x6e3c26),smoothstep(.10,.46,-w+fino*.55)*.36*(1.-polo));
      float lon=atan(d0.z,-d0.x); float fes=pow(max(sin(lon*11.+w*3.+(lat0-6.)*.35),0.),2.5)*exp(-pow((lat0-5.2+w*2.)/2.1,2.)); c=mix(c,hex(0x5d6470),fes*.62);
      c=mix(c,mix(hex(0x6a6d78),hex(0x9b9287),smoothstep(-.3,.35,w+fino)),polo*.55);
      c*=.93+fino*.34+hilo*.22;
      for(int i=0;i<9;i++){ float a=ovalo(d0,oc[i],ot[i]*1.45,ot[i])+fino*.25; c=mix(c,hex(0x9a7a5e),exp(-pow((a-1.35)/.28,2.))*.5); c=mix(c,hex(0xfbf4e8),smoothstep(1.15,.7,a)*.9); }
      for(int i=0;i<5;i++){ vec3 az=h33(vec3(float(i)*3.,6.,71.)); float a=ovalo(d0,punto(14.5+az.x*1.6,-150.+float(i)*66.+az.y*24.),.050,.013)+w*.5; c=mix(c,hex(0x4e2617),smoothstep(1.2,.6,a)*.75); }
      float anillo=exp(-pow((r-1.24+w*.10)/.17,2.)); c=mix(c,hex(0xf3e8d6),anillo*.80);
      float s=fino*.9+w*.7; vec3 rojo=mix(hex(0x9c3f22),hex(0xd07a50),smoothstep(-.32,.32,s)); rojo=mix(rojo,hex(0xb4512d),smoothstep(.55,.0,r)*.5); rojo*=.96+.05*sin(r*20.+s*9.); 
      c=mix(c,rojo,smoothstep(1.08,.88,r+s*.10)*.94);
      return c; }`,
  saturno: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d0, float h){
      vec3 d=fluir(d0,vec3(4.,20.,4.),.00042,10,5,2.); d=fluir(d,vec3(12.,60.,12.),.00006,12,4,9.); float lat=asin(clamp(d.y,-1.,1.))*180./PI;
      float w=fbm(vec3(d.x*2.,d.y*22.,d.z*2.),7), fino=fbm(vec3(d.x*4.,d.y*95.,d.z*4.)+6.,8), hilo=fbm(vec3(d.x*6.,d.y*260.,d.z*6.)+16.,6);
      float l=lat+w*1.4+fino*.8;
      float ir=ruido(vec3(l*.07,3.,1.))*1.2+ruido(vec3(l*.19,9.,4.))*.85+ruido(vec3(l*.46,2.,8.))*.45; vec3 c=mix(hex(0xc2a26a),hex(0xf0dcb2),smoothstep(-.65,.6,ir));
      c=mix(c,hex(0xa98455),smoothstep(.12,.62,ruido(vec3(l*.29,21.,7.)))*.46); c=mix(c,hex(0xe2c08a),smoothstep(.15,.6,ruido(vec3(l*.13,41.,2.)))*.4);
      c=mix(c,hex(0xfdf2d6),exp(-l*l/70.)*.62);
      c=mix(c,hex(0x8d9a92),smoothstep(50.,84.,lat)*.62); c=mix(c,hex(0x93866f),smoothstep(-55.,-85.,lat)*.5);
      // Corriente hexagonal del polo norte.
      float lon=atan(d0.z,-d0.x), hx=78.+1.05*cos(lon*6.); c=mix(c,hex(0x5f7078),smoothstep(hx-.5,hx+.5,lat)*.55); c=mix(c,hex(0xd9c79c),exp(-pow((lat-hx)/.55,2.))*.5);
      for(int i=0;i<7;i++){ vec3 z=h33(vec3(float(i)*4.,3.,77.)); float a=ovalo(d0,punto(z.x>.5?35.+z.y*20.:-38.-z.y*16.,z.z*360.-180.),.020,.009); c=mix(c,hex(0xfff6e2),exp(-a*a)*.5); }
      return c*(.97+fino*.13+hilo*.10); }`,
  urano: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d0, float h){
      vec3 d=fluir(d0,vec3(3.,12.,3.),.0006,8,5,2.); float lat=asin(clamp(d.y,-1.,1.))*180./PI; float w=fbm(vec3(d.x*1.4,d.y*10.,d.z*1.4),7), n=fbm(vec3(d.x*5.,d.y*44.,d.z*5.)+3.,8);
      vec3 c=mix(hex(0x7fc2ce),hex(0xb2e2e6),smoothstep(-60.,75.,lat+w*9.));
      c=mix(c,hex(0xe0f5f4),smoothstep(44.,78.,lat+w*4.)*.55); c=mix(c,hex(0x6db4c6),smoothstep(.2,1.,sin(lat*.15+w*1.4))*.20); c=mix(c,hex(0xc8ecee),exp(-pow((lat-43.+w*3.)/2.6,2.))*.35);
      c+=smoothstep(.26,.55,n)*.07*exp(-pow((abs(lat)-32.)/14.,2.)); return c*(.90+n*.05); }`,
  neptuno: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d0, float h){
      vec3 gc=punto(-20.,-70.); float r=ovalo(d0,gc,.21,.10); vec3 d=vortice(d0,gc,.23,.12,4.5); d=vortice(d,punto(-54.,-30.),.06,.035,5.);
      vec3 q=fluir(d,vec3(3.,14.,3.),.0009,12,5,2.); q=fluir(q,vec3(9.,46.,9.),.00016,12,4,7.); float lat=asin(clamp(q.y,-1.,1.))*180./PI;
      float w=fbm(vec3(q.x*2.,q.y*14.,q.z*2.),8), fino=fbm(vec3(q.x*5.,q.y*58.,q.z*5.)+7.,9);
      vec3 c=mix(hex(0x2748b8),hex(0x5b93ee),.5+.5*sin(lat*.11+w*3.));
      c=mix(c,hex(0x7fb0f4),exp(-pow((lat-2.+w*4.)/9.,2.))*.35); c=mix(c,hex(0x19348f),smoothstep(38.,82.,abs(lat))*.6); c*=.95+fino*.34;
      c=mix(c,hex(0x122a78),smoothstep(1.15,.62,r+fino*.3)*.82); c=mix(c,hex(0x14307f),smoothstep(1.2,.6,ovalo(d0,punto(-54.,-30.),.055,.034))*.7);
      float nube=smoothstep(.20,.46,fbm(vec3(q.x*6.,q.y*74.,q.z*6.)+w*1.5+20.,9))*(exp(-pow((lat+28.)/9.,2.))+.7*exp(-pow((lat-26.)/8.,2.))+.5*exp(-pow((lat+44.)/6.,2.)));
      nube=max(nube,exp(-pow((r-1.18)/.16,2.))*smoothstep(-.1,-.8,dot(normalize(d0-gc),normalize(cross(gc,normalize(cross(vec3(0,1,0),gc))))))*smoothstep(-.15,.25,fino+.1)); 
      return mix(c,hex(0xf2f7ff),clamp(nube,0.,1.)*.88); }`,
  tierra: /* glsl */ `
    float lago(vec3 d, float lat, float lon, float a, float b, float g){ vec3 c=punto(lat,lon), e=normalize(cross(vec3(0,1,0),c)), n=cross(c,e); if(dot(d,c)<.9) return 0.; vec2 v=vec2(dot(d,e),dot(d,n))*180./PI; g*=PI/180.; v=vec2(v.x*cos(g)+v.y*sin(g),-v.x*sin(g)+v.y*cos(g)); v+=vec2(ruido(d*120.),ruido(d*120.+7.))*.35*min(b,1.); return smoothstep(1.06,.94,length(v/vec2(a,b))); }
    float lagos(vec3 d){ float l=0.; l=max(l,lago(d,47.7,-87.6,2.3,.75,8.)); l=max(l,lago(d,43.9,-87.,.62,2.1,-6.)); l=max(l,lago(d,44.7,-82.4,1.05,1.45,22.)); l=max(l,lago(d,45.6,-81.,.9,.4,-25.)); l=max(l,lago(d,42.2,-81.2,1.55,.36,18.)); l=max(l,lago(d,43.65,-77.8,1.15,.34,4.));
      l=max(l,lago(d,52.2,-97.6,.42,1.7,18.)); l=max(l,lago(d,61.6,-114.,1.7,.42,12.)); l=max(l,lago(d,66.,-121.,1.2,.75,0.)); l=max(l,lago(d,59.2,-109.4,1.2,.2,0.)); l=max(l,lago(d,57.3,-102.3,.35,.8,10.)); l=max(l,lago(d,11.6,-85.4,.62,.26,-38.)); l=max(l,lago(d,-15.8,-69.4,.7,.25,-42.)); l=max(l,lago(d,-1.,33.,1.15,1.15,0.)); l=max(l,lago(d,-6.,29.5,.22,2.7,12.)); l=max(l,lago(d,53.6,108.,.3,2.7,-38.)); l=max(l,lago(d,60.8,31.5,.9,.8,0.)); return l; }
    float suelo(vec3 d){ return smoothstep(.42,.58,texture(uTierra,vUv).r)*(1.-lagos(d)); }
    float sierra(vec3 d){ float s=0.;
      s+=cerca(d,32.,85.,6.)+cerca(d,35.,76.,5.)+cerca(d,29.,95.,5.)+.8*cerca(d,36.,92.,8.);
      for(int i=0;i<9;i++){ float k=float(i); s+=.85*cerca(d,8.-k*7.,-76.+(k>3.?3.:0.)+sin(k)*1.5,2.6); }
      for(int i=0;i<8;i++){ float k=float(i); s+=.62*cerca(d,62.-k*4.4,-133.+k*3.9,4.); }
      s+=.5*cerca(d,39.,-120.,2.)+.5*cerca(d,26.,-106.,2.6)+.5*cerca(d,20.,-100.,3.)+.45*cerca(d,17.,-97.,2.)+.25*cerca(d,38.,-80.,3.);
      s+=.6*cerca(d,46.,10.,3.5)+.4*cerca(d,42.,44.,4.)+.4*cerca(d,9.,39.,5.)+.55*cerca(d,15.2,-90.6,1.9)+.3*cerca(d,14.5,-87.,1.6)+.35*cerca(d,9.6,-83.7,1.1); return clamp(s,0.,1.); }
    float alto(vec3 d){ float t=suelo(d), s=sierra(d); return t*(.10+fbm(d*9.,9)*.22+cresta(d*24.,9)*(.12+s*.85)+cresta(d*70.,7)*(.05+s*.28)); }
    vec3 color(vec3 d, float h){
      float t=suelo(d), lat=asin(d.y)*180./PI, al=abs(lat); float n=fbm(d*4.,10), n2=aspero(d*14.+5.,10), n3=aspero(d*60.,7);
      float plat=texture(uCosta,vUv).r;
      vec3 mar=mix(hex(0x04102a),hex(0x0b2a52),smoothstep(-.4,.5,n)*.65+.1); mar=mix(mar,hex(0x14506e),smoothstep(.10,.55,plat)*.55);
      float banco=cerca(d,24.2,-77.8,1.7)+.8*cerca(d,22.3,-89.4,1.5)+.6*cerca(d,17.6,-88.,.9)+.55*cerca(d,21.8,-81.6,1.3)+.7*cerca(d,-18.,147.,3.)+.6*cerca(d,25.,-81.,1.)+.5*cerca(d,6.,-55.,2.); mar=mix(mar,hex(0x3fb0b4),smoothstep(.25,.85,banco+n2*.35)*.62);
      float des=0.; for(int i=0;i<5;i++) des+=cerca(d,22.5+sin(float(i))*2.,-8.+float(i)*10.,7.5);
      des+=cerca(d,24.,46.,8.)+.8*cerca(d,30.,58.,6.)+.8*cerca(d,41.,62.,8.)+cerca(d,41.,100.,8.)+.9*cerca(d,39.,84.,6.)+cerca(d,-25.,127.,9.)+.9*cerca(d,-25.,137.,7.)+.8*cerca(d,-22.,17.,5.)+.85*cerca(d,-22.,-69.,3.2)+.8*cerca(d,-45.,-69.,4.5)+.8*cerca(d,27.,70.,4.);
      des+=.95*cerca(d,33.5,-113.,4.6)+.8*cerca(d,29.,-104.,4.6)+.75*cerca(d,39.5,-116.,4.)+.7*cerca(d,28.,-113.,3.)+.55*cerca(d,35.,-105.,4.);
      des=smoothstep(.34,.90,des+n*.45+n2*.22);
      float seco=.95*cerca(d,41.,-101.,7.)+.7*cerca(d,49.,-107.,6.)+.75*cerca(d,33.,-100.,4.)+.8*cerca(d,24.,-102.,4.)+.75*cerca(d,-9.,-41.,5.5)+.55*cerca(d,-15.,-48.,7.)+.6*cerca(d,7.,-68.,3.6)+.5*cerca(d,-34.,-63.,5.)+.8*cerca(d,13.,5.,9.)+.7*cerca(d,13.,24.,9.)+.7*cerca(d,48.,62.,10.)+.6*cerca(d,-20.,135.,10.)+.6*cerca(d,20.,77.,5.)+.5*cerca(d,3.,40.,4.); seco=smoothstep(.22,.85,seco+n*.4+n2*.2);
      vec3 sel=mix(hex(0x14290c),hex(0x27431a),smoothstep(-.35,.35,n2)), bos=mix(hex(0x22331a),hex(0x3d4f28),smoothstep(-.35,.35,n2)), pas=mix(hex(0x5b5c33),hex(0x8a7c4c),smoothstep(-.35,.35,n2+n*.4)), tai=mix(hex(0x1e2c1a),hex(0x37432a),smoothstep(-.35,.35,n2)), tun=mix(hex(0x524d3b),hex(0x7a7259),smoothstep(-.35,.35,n2));
      vec3 c=mix(sel,bos,smoothstep(17.,30.,al+n*14.)); c=mix(c,tai,smoothstep(46.,54.,al+n*9.)); c=mix(c,tun,smoothstep(61.,68.,al+n*9.+n2*4.));
      c=mix(c,pas,seco*.88); c=mix(c,mix(hex(0xa9855a),hex(0xdcbd8a),smoothstep(-.35,.35,n2+n)),des);
      float s=sierra(d), cr=cresta(d*24.,8); c=mix(c,mix(hex(0x5e5140),hex(0x8b7860),smoothstep(.2,.9,cr)),s*.62*smoothstep(.12,.75,cr+.15)); c*=1.+n3*.20;
      float hielo=smoothstep(73.,78.,al+n*6.); hielo=max(hielo,smoothstep(.35,.7,cerca(d,74.,-41.,9.)+cerca(d,66.,-45.,5.)+n2*.08)); hielo=max(hielo,smoothstep(-61.,-63.,lat)); hielo=max(hielo,smoothstep(.70,1.10,s*(.72+.12*cr)+n3*.55+n2*.45+al*.0036-.12)*smoothstep(.25,.6,s)*.62);
      c=mix(c,hex(0xeef3f8),hielo); c*=.84+h*.45;
      mar=mix(mar,hex(0xe4edf4),smoothstep(77.,83.,lat+n*9.+n2*3.)*.94);
      return mix(mar,c,t); }`,
  nubes: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y)*180./PI, al=abs(lat); vec3 q=d;
      for(int i=0;i<10;i++){ vec3 az=h33(vec3(float(i)*5.+1.,8.,3.)); vec3 c=punto((i%2==0?1.:-1.)*(40.+az.x*18.),-170.+float(i)*36.+az.y*20.); float a=acos(clamp(dot(d,c),-1.,1.)); q=girar(q,c,(c.y>0.?1.:-1.)*3.6*exp(-a*a*85.)); }
      { vec3 c=punto(17.,-52.); float a=acos(clamp(dot(d,c),-1.,1.)); q=girar(q,c,6.5*exp(-a*18.)); } { vec3 c=punto(15.,-122.); float a=acos(clamp(dot(d,c),-1.,1.)); q=girar(q,c,6.*exp(-a*24.)); }
      q=fluir(q,vec3(2.6,4.6,2.6),.0055,14,5,3.); q=fluir(q,vec3(9.,13.,9.),.00065,12,5,14.);
      float masa=fbm(vec3(q.x*2.1,q.y*3.6,q.z*2.1)+9.,9), hebra=fbm(vec3(q.x*7.,q.y*12.,q.z*7.)+30.,10), chico=aspero(q*30.,8), borla=1.-celdas(q*62.)[0]*1.15;
      float z=.17*exp(-pow(lat-7.,2.)/40.)-.13*exp(-pow(al-23.,2.)/80.)+.13*exp(-pow(al-54.,2.)/190.);
      float v=masa*1.05+hebra*.55+z+.02;
      // Campos de nubes bajas, en celdas, frente a California, Perú y Namibia; y cúmulos de tarde sobre las selvas.
      vec3 tc=torcer(d,2.4,.34); float campo=.8*(cerca(tc,24.,-130.,9.)+cerca(tc,-20.,-86.,8.)+cerca(tc,-18.,2.,8.)); v=max(v,(campo*.62+masa*.4-.30)+(borla-.45)*.75*campo);
      float tarde=cerca(d,-4.,-62.,10.)+cerca(d,0.,22.,9.)+cerca(d,13.,-86.,5.)*.6; v+=tarde*max(borla-.52+chico*.2,0.)*.55;
      for(int k=0;k<2;k++){ vec3 c=k==0?punto(17.,-52.):punto(15.,-122.); float a=acos(clamp(dot(d,c),-1.,1.))/(k==0?1.:.75); vec3 e1=normalize(cross(vec3(0,1,0),c)), e2=cross(c,e1); float th=atan(dot(d,e2),dot(d,e1)); float br=.5+.5*cos(th*2.+log(max(a,.004)/.02)*3.2); v+=smoothstep(.17,.03,a)*(br*.65+.12+hebra*.8)-smoothstep(.0085,.004,a)*2.6; }
      float c=smoothstep(-.10,.52,v+chico*.12); return vec3(pow(c,1.25)*(.84+.20*smoothstep(-.3,.4,chico+hebra))); }`,
  luces: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    float pueblos(vec3 d, float e, float dens, float s){ vec3 p=d*e+s, ip=floor(p); float r=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 c=ip+vec3(x,y,z), h=h33(c); if(h33(c+31.).x>dens) continue; float l=length(p-c-h); float f=.10+pow(h.z,4.); r+=f*(exp(-l*l*mix(60.,18.,f))+.16*exp(-l*4.)); } return r; }
    vec3 color(vec3 d, float h){
      float t=smoothstep(.45,.55,texture(uTierra,vUv).r); float p=0.;
      p+=cerca(d,40.,-79.,8.)+.8*cerca(d,33.,-95.,8.)+.6*cerca(d,42.,-90.,6.)+.75*cerca(d,35.,-119.,3.6)+.5*cerca(d,46.,-122.5,2.4)+cerca(d,50.,8.,9.)+.7*cerca(d,42.,20.,9.)+.5*cerca(d,54.,38.,9.)+cerca(d,24.,79.,9.)+cerca(d,32.,116.,8.)+.8*cerca(d,24.,112.,5.)+cerca(d,36.,138.,4.)+.9*cerca(d,37.,127.,3.)+.7*cerca(d,-7.,110.,5.)+.8*cerca(d,-23.,-46.,5.)+.5*cerca(d,-8.,-36.,4.)+.5*cerca(d,-34.,-60.,4.)+.8*cerca(d,20.,-100.,4.5)+.85*cerca(d,14.4,-90.3,2.6)+.5*cerca(d,5.,-75.,3.6)+.5*cerca(d,10.3,-67.,2.4)+.5*cerca(d,-12.,-77.,2.)+.5*cerca(d,-33.4,-70.6,2.)+.8*cerca(d,30.,31.,2.5)+.6*cerca(d,7.,5.,4.)+.5*cerca(d,-27.,29.,4.)+.5*cerca(d,-35.,148.,4.)+.6*cerca(d,25.,52.,4.)+.5*cerca(d,14.,102.,5.);
      p=clamp(p,0.,1.); p=clamp(p*1.25+fbm(d*20.,5)*.4*p,0.,1.); float v=pueblos(d,46.,.10+p*.75,3.)*2.6*(.22+p)+pueblos(d,120.,.05+p*.8,11.)*2.3*(.10+p)+pueblos(d,280.,p*.9,19.)*2.*p;
      v+=pow(cresta(d*34.,6),6.)*.5*p; v*=t;
      return mix(hex(0xff8f35),hex(0xfff1d6),clamp(v*.85,0.,1.))*clamp(v*1.1,0.,1.); }`,
  sol: /* glsl */ `
    // Rojo: granulación. Verde: regiones activas y filamentos. Azul: manchas (0 = sombra).
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      vec3 q=fluir(d,vec3(7.),.0016,8,4,5.); vec3 g1=celdas(q*42.+fbm(q*60.,4)*.5), g2=celdas(q*95.+fbm(q*130.,3)*.5);
      float gran=smoothstep(.0,.42,g1.y)*(.55+.45*g1.z)*.55+smoothstep(.0,.40,g2.y)*(.6+.4*g2.z)*.45; gran=mix(gran,.5+aspero(d*24.,8)*.8,.35);
      vec3 w=fluir(d,vec3(3.2),.010,12,5,17.); float act=aspero(w*2.6,10)*.75+cresta(w*6.,8)*.55-.12; float lat=asin(d.y)*180./PI; float fr=exp(-pow((abs(lat)-19.)/13.,2.));
      float fil=smoothstep(.86,1.02,cresta(w*2.4+9.,7)); act=clamp(.42+act*.55+fr*.12-fil*.42,0.,1.);
      float man=1.; for(int i=0;i<15;i++){ vec3 z=h33(vec3(float(i)*3.+7.,1.,13.)); vec3 c=punto((z.x>.5?1.:-1.)*(9.+z.y*20.),float(i)*24.-172.+z.z*12.); for(int k=0;k<5;k++){ vec3 y=h33(vec3(float(i)*5.,float(k)+2.,29.)); vec3 o=normalize(c+vec3(y.x-.5,(y.y-.5)*.5,y.z-.5)*.13); float t=mix(.006,.034,pow(y.x,2.5)*(k==0?1.:.55)+(k==0?.25:0.)); float a=acos(clamp(dot(d,o),-1.,1.))/t*(1.+ruido(d*90.)*.35); 
        float pen=smoothstep(1.,.86,a)*(.42+.14*sin(atan(dot(d-o,cross(o,vec3(0,1,0))),d.y-o.y)*34.+ruido(d*80.)*3.)); man=min(man,1.-pen-smoothstep(.52,.36,a)*.50); } }
      return vec3(clamp(gran,0.,1.),act,clamp(man,0.,1.)); }`,
  /* El cielo: la Vía Láctea vista desde adentro. Las estrellas sueltas las pone el sitio. */
  galaxia: /* glsl */ `
    // Polo y centro de la galaxia. La franja cruza en diagonal la vista de entrada.
    const vec3 POLO=vec3(0.4243,0.7787,-0.4621), CENTRO=vec3(-0.6261,-0.1842,-0.7577);
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      vec3 k=normalize(POLO), g=normalize(CENTRO-k*dot(CENTRO,k)), t=cross(k,g);
      float b=asin(clamp(dot(d,k),-1.,1.)), lon=atan(dot(d,t),dot(d,g)), dc=acos(clamp(dot(d,g),-1.,1.));
      vec3 w=vec3(fbm(d*2.2,7),fbm(d*2.2+5.,7),fbm(d*2.2+11.,7));
      float b1=b+w.x*.075+.02*sin(lon*2.+1.);
      float hacia=exp(-dc*dc/1.7);
      float disco=exp(-abs(b1)/(.085+.10*hacia))*(.46+.95*hacia)+exp(-abs(b1)/.26)*.055;
      float bulbo=exp(-(b1*b1/.030+lon*lon/.14))*1.15+exp(-(b1*b1/.09+lon*lon/.42))*.42;
      // Nubes de estrellas: cúmulos y huecos a varias escalas.
      float nubes=.62+1.15*fbm(d*6.+w*2.2,9)+.55*fbm(d*19.+w*4.,7);
      float luz=max(disco*max(nubes,.08)+bulbo*(.72+.5*nubes),0.);
      // Polvo: vetas oscuras pegadas al plano, con dedos que salen de él.
      vec3 q=d*5.2+w*2.6; float hebra=cresta(q,9);
      float grieta=exp(-pow((b+w.y*.10+.018)/.052,2.))*(.55+.9*smoothstep(1.9,.2,abs(lon)));
      float dedos=exp(-pow((b+w.z*.12)/.15,2.))*smoothstep(.52,.98,hebra+fbm(d*13.+w*3.,7)*.45);
      float polvo=max(grieta*smoothstep(.18,.85,hebra+fbm(d*9.+w*2.,8)*.9)*3.4+dedos*1.5,0.);
      vec3 pasa=exp(-polvo*vec3(.62,.92,1.38));
      vec3 tibio=vec3(1.,.80,.56), frio=vec3(.62,.72,1.);
      vec3 c=mix(frio,tibio,clamp(hacia*1.15+bulbo*.5+fbm(d*3.+40.,5)*.35,0.,1.))*luz*pasa*.42;
      // Regiones de hidrógeno: manchas rosadas chicas sobre los brazos.
      float brazo=exp(-b1*b1/.006);
      for(int i=0;i<26;i++){ vec3 z=h33(vec3(float(i)*3.+2.,7.,19.)); float l=(z.x*2.-1.)*2.6; vec3 o=normalize(g*cos(l)+t*sin(l)+k*(z.y-.5)*.12); float tam=mix(.010,.034,z.z*z.z); float a=acos(clamp(dot(d,o),-1.,1.))/tam;
        c+=mix(vec3(1.,.26,.34),vec3(1.,.45,.55),z.y)*exp(-a*a*(1.+.9*fbm(d*60.+float(i),5)*2.))*smoothstep(-.25,.45,fbm(d*70.+float(i)*3.,6)+.1)*.34*(.4+pasa.r*.6); }
      // Las dos nubes de Magallanes.
      vec3 m1=normalize(-k*.62+g*.35-t*.70), m2=normalize(-k*.74+g*.05-t*.66);
      float a1=acos(clamp(dot(d,m1),-1.,1.)), a2=acos(clamp(dot(d,m2),-1.,1.));
      c+=vec3(.72,.80,1.)*(exp(-pow(a1/.062,2.)*(1.-.5*fbm(d*14.,6)))*(.55+1.3*max(fbm(d*42.,7)+.1,0.))*.19+exp(-pow(a2/.036,2.))*(.6+max(fbm(d*50.,6),0.))*.12);
      // Grano de estrellas que no se alcanzan a separar.
      float grano=pow(clamp(ruido(d*430.)*.5+.5,0.,1.),9.)*5.+pow(clamp(ruido(d*860.)*.5+.5,0.,1.),8.)*4.;
      c*=.72+grano*.75;
      // Cirros galácticos, apenas visibles.
      c+=vec3(.016,.021,.036)*smoothstep(.25,.95,cresta(d*2.4+w*1.4+30.,8)*.6+fbm(d*1.6+60.,6)*1.2)*.45+vec3(.0006,.0008,.0016);
      c=max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.32),0.); c=1.-exp(-c*1.7); c=pow(c,vec3(1./1.95));
      return c+(h33(vec3(gl_FragCoord.xy,3.)).x-.5)/150.; }`,

  /* Ocho galaxias de tipos distintos en una lámina de 4 × 2, sobre negro (se suman a la luz del cielo). */
  galaxias: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    float azar(vec2 p){ return h33(vec3(p,7.)).x; }
    float grano(vec2 p, float e, float s){ return pow(clamp(ruido(vec3(p*e,s))*.5+.5,0.,1.),10.)*6.; }
    float cumulos(vec2 p, float s){ vec2 i=floor(p); float r=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ vec2 o=i+vec2(x,y); vec3 z=h33(vec3(o,s)); float e=length(p-o-z.xy); r+=pow(z.z,5.)*exp(-e*e*mix(70.,16.,z.x*z.y)); } return r; }
    /* Disco espiral. inc: 1 = de frente. */
    vec3 espiral(vec2 u, float ang, float inc, float brazos, float paso, float fase, float barra, vec3 joven, float tam, float s, float desorden){
      float ca=cos(ang), sa=sin(ang); vec2 p=vec2(u.x*ca+u.y*sa,-u.x*sa+u.y*ca); vec2 z=vec2(p.x,p.y/inc)/tam;
      vec3 q=vec3(z*3.2,s); vec2 w=vec2(fbm(q,6),fbm(q+9.,6)); z+=w*(.05+.12*desorden); float r=length(z), a=atan(z.y,z.x);
      float f=brazos*(a-log(max(r,.02)/.12)/tan(paso))+fase+w.x*(1.2+3.*desorden);
      float brazo=pow(.5+.5*cos(f),2.2-desorden), veta=pow(.5+.5*cos(f+.95),5.);
      float disco=exp(-r*3.4)*smoothstep(1.,.62,r), inicio=smoothstep(.07,.24,r);
      float nub=.55+1.3*max(fbm(vec3(z*9.,s+3.)+w.xyx*2.,8)+.18,0.);
      vec3 viejo=vec3(1.,.80,.56);
      vec3 c=viejo*disco*.42*(.75+.5*fbm(vec3(z*5.,s+20.),6));
      c+=joven*brazo*inicio*exp(-r*2.5)*smoothstep(1.02,.5,r)*nub*1.35;
      float zona=brazo*inicio*exp(-r*1.6)*smoothstep(1.,.6,r);
      c+=(vec3(1.,.30,.46)*cumulos(z*26.,s)*1.5+vec3(.62,.78,1.)*(cumulos(z*38.,s+2.)*1.5+cumulos(z*17.,s+4.)*.7))*zona;
      float hebra=cresta(vec3(z*7.+w*2.,s+9.),7);
      float polvo=(veta*inicio*1.9*smoothstep(.95,.3,r)+smoothstep(.45,.95,hebra)*.55)*smoothstep(.03,.12,r)*(1.+.9*(1.-inc)*step(0.,-p.y)*1.4);
      c*=exp(-polvo*vec3(.75,1.05,1.45));
      if(barra>0.){ vec2 v=vec2(z.x*cos(barra)+z.y*sin(barra),-z.x*sin(barra)+z.y*cos(barra)); c+=viejo*exp(-pow(abs(v.x)/.25,4.)-pow(v.y/.05,2.))*.62*(.8+.6*w.y); }
      c*=.88+grano(z,60.,s)*.35;
      vec2 n=vec2(p.x,p.y/mix(1.,inc,.45))/tam; float rn=length(n);
      c+=viejo*(exp(-rn*rn/.0022)*1.7+exp(-rn/.052)*.9+exp(-rn/.13)*.20); return c; }
    /* Disco de canto. */
    vec3 canto(vec2 u, float ang, float tam, float grueso, float bulbo, float polvo, float s){
      float ca=cos(ang), sa=sin(ang); vec2 p=vec2(u.x*ca+u.y*sa,-u.x*sa+u.y*ca)/tam; vec3 q=vec3(p*vec2(6.,14.),s); float n=fbm(q,8);
      float ax=abs(p.x), y=p.y+.012*sin(p.x*2.5+s); float disco=exp(-ax*2.9)*exp(-abs(y)/(grueso*(1.-.35*ax)))*smoothstep(1.,.7,ax);
      float rb=length(vec2(p.x,y*1.28)); vec3 c=mix(vec3(1.,.84,.62),vec3(.68,.78,1.),smoothstep(.15,.85,ax))*disco*(.85+n*.9)*2.3;
      c+=vec3(1.,.83,.58)*bulbo*(exp(-rb/.070)*1.05+exp(-rb/.15)*.17+exp(-rb*rb/.0016)*.8);
      float banda=exp(-pow((y+.010+n*.012)/(grueso*.36),2.))*smoothstep(1.,.55,ax)*(.65+.9*cresta(vec3(p*vec2(11.,30.),s+4.),6));
      c*=exp(-banda*polvo*vec3(.8,1.15,1.6)); return c*(.9+grano(p,70.,s)*.3); }
    vec3 color(vec3 d, float h){
      vec2 m=vec2(vUv.x*4.,vUv.y*2.), i=floor(m), u=(fract(m)-.5)*2.; float n=i.x+(1.-i.y)*4.; vec3 c=vec3(0.);
      if(n<.5) c=espiral(u,.4,.93,2.,.30,.6,0.,vec3(.56,.72,1.),.92,3.,.10);                       // remolino de frente
      else if(n<1.5){ c=espiral(u,.62,.27,2.,.19,1.9,0.,vec3(.66,.78,1.),.96,11.,.22)*1.15;          // como Andrómeda, con sus dos satélites
        c+=vec3(1.,.86,.66)*(exp(-dot(u-vec2(.34,-.30),u-vec2(.34,-.30))/.0009)*.7+exp(-length((u-vec2(-.42,.30))*vec2(1.,1.6))/.035)*.55); }
      else if(n<2.5) c=espiral(u,1.1,.80,2.,.27,1.45,.62,vec3(.58,.74,1.),.94,23.,.08);              // barrada
      else if(n<3.5) c=canto(u,-.16,.92,.052,1.45,3.0,31.);                                          // de canto, bulbo grande
      else if(n<4.5) c=canto(u,.55,.97,.040,.36,3.4,43.);                                            // de canto, delgada
      else if(n<5.5){ vec2 v=vec2(u.x*.92+u.y*.38,-u.x*.38+u.y*.92)*vec2(1.,1.22); float r=length(v);  // elíptica gigante
        c=vec3(1.,.83,.60)*(exp(-r/.055)*.95+exp(-r/.15)*.36+exp(-r*r/.0011)*.6)*(1.+.03*fbm(vec3(u*9.,2.),4)); for(int k=0;k<14;k++){ vec3 z=h33(vec3(float(k),4.,55.)); vec2 o=(z.xy*2.-1.)*.62; c+=vec3(1.,.88,.7)*exp(-dot(u-o,u-o)/(.00006+.0002*z.z))*.35; } }
      else if(n<6.5) c=espiral(u,-.5,.55,3.,.36,.3,0.,vec3(.50,.68,1.),.95,57.,.85)*.95;               // azul y desordenada
      else { float ca=cos(.9), sa=sin(.9); vec2 p=vec2(u.x*ca+u.y*sa,(-u.x*sa+u.y*ca)/.78); vec2 w=vec2(fbm(vec3(p*4.,3.),6),fbm(vec3(p*4.,9.),6))*.07; p+=w; float r=length(p); float nb=max(fbm(vec3(p*13.,6.),7)+.35,0.);  // de anillo
        c=vec3(.52,.70,1.)*exp(-pow((r-.58)/.085,2.))*nb*1.9+vec3(1.,.36,.5)*exp(-pow((r-.60)/.05,2.))*pow(nb,4.)*2.2+vec3(1.,.80,.55)*(exp(-r/.075)*1.1+exp(-r*r/.0018)*.9)+vec3(.62,.68,.9)*exp(-r*3.)*.16*smoothstep(1.,.5,r); }
      c*=smoothstep(1.,.80,length(u)); c=max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.55),0.); c=1.-exp(-c*1.75); return pow(c,vec3(1./1.95)); }`,
};

/**
 * Qué se guarda de cada superficie: anchos, calidad y si lleva mapa de relieve.
 * El de 1024 va en `public/planetas/` y es el que se carga al entrar; los más
 * grandes van en `2048/` y `4096/` y se piden solo al visitar ese planeta.
 */
const SALIDAS = {
  sol: { anchos: [1024, 2048], q: 72 },
  mercurio: { anchos: [1024, 2048, 4096], q: 74, relieve: true },
  luna: { anchos: [1024], q: 78, relieve: true },
  lunas: { anchos: [1024], q: 80 },
  venus: { anchos: [1024, 2048], q: 82 },
  tierra: { anchos: [1024, 2048, 4096], q: 80, relieve: true },
  nubes: { anchos: [1024, 2048, 4096], q: 70 },
  luces: { anchos: [1024, 2048], q: 74 },
  marte: { anchos: [1024, 2048, 4096], q: 78, relieve: true },
  jupiter: { anchos: [1024, 2048, 4096], q: 80 },
  saturno: { anchos: [1024, 2048], q: 86 },
  urano: { anchos: [1024], q: 92 },
  neptuno: { anchos: [1024, 2048], q: 84 },
  galaxia: { anchos: [2048, 4096], q: 74 },
  galaxias: { anchos: [2048], q: 84, suelta: true },
};

const pedidas = process.argv.slice(2);
const lista = Object.keys(SALIDAS).filter((n) => !pedidas.length || pedidas.includes(n));
const mapa = JSON.parse(readFileSync(join(raiz, "node_modules/world-atlas/land-10m.json"), "utf8"));
const tierra = feature(mapa, mapa.objects.land);

const navegador = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--ignore-gpu-blocklist"] });
const pagina = await navegador.newPage();
pagina.on("console", (m) => m.type() === "error" && console.error(m.text()));
pagina.on("pageerror", (e) => console.error("ERROR", e.message));

await pagina.evaluate((geo) => {
  const W = 8192, H = 4096;
  const dibujar = (desenfoque) => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff";
    if (desenfoque) g.filter = `blur(${desenfoque}px)`;
    const poligonos = geo.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates));
    g.beginPath();
    for (const p of poligonos) for (const anillo of p) {
      // Un anillo que cruza el antimeridiano se desdobla y se dibuja tres veces.
      let previo = anillo[0][0], vuelta = 0;
      const xy = anillo.map(([lon, lat]) => { if (lon - previo > 180) vuelta -= 360; else if (lon - previo < -180) vuelta += 360; previo = lon; return [((lon + vuelta + 180) / 360) * W, ((90 - lat) / 180) * H]; });
      const polar = Math.abs(vuelta) > 1;
      for (const dx of [-W, 0, W]) { xy.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y) : g.moveTo(x + dx, y))); if (polar) { g.lineTo(xy.at(-1)[0] + dx, H); g.lineTo(xy[0][0] + dx, H); } g.closePath(); }
    }
    g.fill("evenodd"); g.fillRect(0, H * 0.965, W, H * 0.035); return c;
  };
  const lienzo = document.createElement("canvas"); lienzo.width = W; lienzo.height = H;
  const gl = lienzo.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false });
  const textura = (u, fuente) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  textura(0, dibujar(0)); textura(1, dibujar(52));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  window.hornear = (frag, anchos) => {
    const hacer = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, hacer(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a; out vec2 vUv; void main(){ vUv=a*.5+.5; gl_Position=vec4(a,0,1); }"));
    gl.attachShader(p, hacer(gl.FRAGMENT_SHADER, frag)); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(p, "uTierra"), 0); gl.uniform1i(gl.getUniformLocation(p, "uCosta"), 1);
    // Por franjas, para que la tarjeta gráfica no corte el trabajo por tardado.
    gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < H; y += 64) { gl.scissor(0, y, W, 64); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); } gl.disable(gl.SCISSOR_TEST);
    return anchos.map((ancho) => {
      const c = document.createElement("canvas"); c.width = ancho; c.height = ancho / 2; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(lienzo, 0, 0, c.width, c.height);
      return c.toDataURL("image/png").split(",")[1];
    });
  };
}, tierra);

let total = 0;
const guardar = async (nombre, frag, anchos, q) => {
  const pngs = await pagina.evaluate(([f, a]) => window.hornear(f, a), [frag, anchos]);
  anchos.forEach((ancho, i) => {
    const png = join(tmpdir(), `${nombre}-${ancho}-${process.pid}.png`), webp = join(destino, ancho === 1024 || SALIDAS[nombre]?.suelta ? "" : String(ancho), `${nombre}.webp`);
    writeFileSync(png, Buffer.from(pngs[i], "base64"));
    execFileSync("cwebp", ["-quiet", "-m", "6", "-q", String(q), png, "-o", webp]); rmSync(png);
    const kb = statSync(webp).size / 1024; total += kb; console.log(`${nombre}.webp  ${ancho}px  ${kb.toFixed(0)} KB`);
  });
};

for (const n of lista) {
  const { anchos, q, relieve } = SALIDAS[n], f = COMUN + SUPERFICIES[n];
  await guardar(n, f + "void main(){ vec3 d=esfera(vUv); sale=vec4(clamp(color(d,alto(d)),0.,1.),1.); }", anchos, q);
  if (relieve) await guardar(`${n}-relieve`, f + "void main(){ vec3 d=esfera(vUv); sale=vec4(vec3(clamp(.5+alto(d)*.38,0.,1.)),1.)" + (n === "tierra" ? "; sale.g=1.-suelo(d)" : "") + "; }", anchos, 72);
}
console.log(`Total: ${(total / 1024).toFixed(2)} MB`);
await navegador.close();
