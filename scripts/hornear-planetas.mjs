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
mkdirSync(destino, { recursive: true });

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
      float s=crateres(q,3.,.6,2.).x*.85+crateres(q,6.5,.8,5.).x*.6+crateres(q,13.,.9,9.).x*.42+crateres(q,27.,.95,13.).x*.3+crateres(q,56.,.95,21.).x*.22+crateres(q,110.,.95,33.).x*.15;
      return s+aspero(d*6.,9)*.22; }
    vec3 color(vec3 d, float h){
      float m=aspero(d*1.7+4.,11);
      vec3 c=mix(hex(0x57504b),hex(0xa39789),smoothstep(-.5,.5,m));
      c=mix(c,hex(0x7a6655),smoothstep(.0,.5,fbm(d*2.3+20.,6))*.55);
      c*=.8+h*.75+aspero(d*40.,5)*.16;
      float r=crateres(d,3.,.6,2.).y+crateres(d,6.5,.8,5.).y*.8+crateres(d,13.,.9,9.).y*.6+crateres(d,27.,.95,13.).y*.4;
      return mix(c,hex(0xe2dacd),clamp(r*.42*(.7+aspero(d*30.,5)),0.,.7)); }`,
  venus: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y); vec3 q=girar(d,vec3(0,1,0),-abs(lat)*1.5);
      vec3 e=vec3(q.x*1.3,q.y*3.4,q.z*1.3);
      vec3 w=vec3(fbm(e*1.2,6),fbm(e*1.2+7.,6),fbm(e*1.2+13.,6));
      float n=fbm(e*1.1+w*1.7,9), n2=fbm(e*3.1+w*2.6+30.,8);
      vec3 c=mix(hex(0xa9713a),hex(0xe6c489),smoothstep(-.42,.22,n+n2*.35));
      c=mix(c,hex(0xfaf0d6),smoothstep(.08,.5,n+n2*.5));
      c=mix(c,hex(0xf3e6c6),smoothstep(.75,1.25,abs(lat))*.6);
      return c*(.94+n2*.2); }`,
  marte: /* glsl */ `
    float valle(vec3 d){ float lon=atan(d.z,-d.x)*180./PI-180.; lon=lon<-180.?lon+360.:lon; float lat=asin(d.y)*180./PI;
      float l=lat+9.-3.*sin((lon+90.)*.06)+fbm(d*9.,6)*5.; float a=smoothstep(-96.,-86.,lon)*smoothstep(-34.,-48.,lon);
      return exp(-l*l/3.2)*a; }
    float volcan(vec3 d){ float s=0.; vec3 c[4]=vec3[4](punto(18.6,-134.),punto(1.,-113.),punto(-9.,-120.),punto(11.,-104.));
      for(int i=0;i<4;i++){ float a=acos(clamp(dot(d,c[i]),-1.,1.))*180./PI; float R=i==0?7.:4.; s+=.9*exp(-a*a/(R*R*.6))-.5*exp(-a*a/(R*R*.018)); } return s; }
    float alto(vec3 d){ float sur=smoothstep(.15,-.35,d.y+fbm(d*2.,4)*.4);
      vec2 a=crateres(d,4.,.42,3.),b=crateres(d,9.,.55,8.),c=crateres(d,22.,.6,15.);
      float e=crateres(d,46.,.7,25.).x*.2+crateres(d,90.,.7,31.).x*.12; return (a.x*.8+b.x*.5+c.x*.3+e)*(.25+.75*sur)+aspero(d*3.2,11)*.34+cresta(d*6.,9)*.16-valle(d)*1.1+volcan(d)*.8; }
    vec3 color(vec3 d, float h){
      float m=aspero(d*1.5+vec3(3.,8.,1.),11)*.8+.28*aspero(d*9.,8);
      vec3 c=mix(hex(0xb8602f),hex(0xd99a63),smoothstep(-.3,.45,m));
      float osc=smoothstep(.0,.36,aspero(d*1.9+vec3(40.,2.,9.),11)*.85+.1-abs(d.y+.25)*.22);
      c=mix(c,hex(0x55301f),osc*.82);
      c=mix(c,hex(0xe3b07a),smoothstep(.2,.55,fbm(d*2.6+60.,7))*.5);
      c=mix(c,hex(0x6e3219),valle(d)*.75);
      c*=.84+h*.5+aspero(d*36.,6)*.14;
      float lat=abs(asin(d.y))*180./PI+aspero(d*9.,8)*9.; float lim=d.y>0.?80.:84.;
      return mix(c,hex(0xf4ece4),smoothstep(lim-1.5,lim+2.,lat)); }`,
  jupiter: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 banda(float l){
      const int N=21;
      float g[N]=float[N](-90.,-66.,-55.,-47.,-40.,-34.,-27.,-21.,-17.,-9.,-6.,0.,6.,8.5,16.,20.,27.,32.,42.,58.,90.);
      int  c[N]=int[N](0x6f6863,0x8c7f76,0xa8988a,0xc8b6a2,0xab917b,0xd2bfa8,0xe9dcc7,0xd8b898,0x9a5f41,0x8d5238,0xe4d3bb,0xf0e6d3,0xe6d5bc,0x85472f,0xa4654a,0xe5d6c0,0xd0b497,0xe0d0ba,0xb59d88,0x92857b,0x6c6764);
      vec3 r=hex(c[0]); for(int i=1;i<N;i++) r=mix(r,hex(c[i]),smoothstep(g[i-1]+(g[i]-g[i-1])*.25,g[i],l)); return r; }
    vec3 color(vec3 d0, float h){
      vec3 gc=punto(-22.5,-60.); vec3 este=normalize(cross(vec3(0,1,0),gc)), norte=cross(gc,este);
      vec2 loc=vec2(dot(d0,este)/.235,dot(d0,norte)/.125); float r=length(loc); float f=dot(d0,gc)>0.?1.:0.;
      vec3 d=mix(d0,girar(d0,gc,exp(-r*r*.55)*5.5),f);
      float lat=asin(clamp(d.y,-1.,1.))*180./PI;
      vec3 e=vec3(d.x*2.2,d.y*15.,d.z*2.2);
      vec3 w=vec3(fbm(e*.9,6),fbm(e*.9+11.,6),fbm(e*.9+23.,6));
      vec3 w2=vec3(fbm(e*1.8+w*2.4,7),fbm(e*1.8+w*2.4+5.,7),fbm(e*1.8+w*2.4+9.,7));
      float fino=fbm(vec3(d.x*5.,d.y*46.,d.z*5.)+w2*2.2,8);
      float borde=1.-smoothstep(45.,75.,abs(lat));
      float l=lat+(w.x*5.+w2.y*4.2)*borde+fino*2.4;
      vec3 c=banda(l);
      c=mix(c,hex(0xf6eee0),smoothstep(.12,.5,w2.x+fino*.5)*.42*borde);
      c=mix(c,hex(0x7a4630),smoothstep(.16,.55,w2.z-fino*.35)*.4*borde);
      c*=.94+fino*.3;
      for(int i=0;i<8;i++){ vec3 az=h33(vec3(float(i)*7.+3.,2.,5.)); vec3 oc=punto(-33.+az.x*1.6-.8,-165.+float(i)*41.+az.y*22.); float tam=1.1+az.z*1.3; vec3 oe=normalize(cross(vec3(0,1,0),oc)); float a=length(vec2(dot(d0-oc,oe)*.72,dot(d0-oc,cross(oc,oe))))*180./PI/tam; a+=w2.x*.35; c=mix(c,hex(0xf3ebdd),exp(-a*a)*.7); }
      if(f>0.){ float anillo=exp(-pow(r-1.22,2.)*14.); c=mix(c,hex(0xefe2cd),anillo*.75);
        float ag=atan(loc.y,loc.x)+r*5.; vec2 gl=vec2(cos(ag),sin(ag))*r; float s=fbm(vec3(gl*2.6,r*2.)+w2*.9,8)+fino*.6; vec3 rojo=mix(hex(0xa2482b),hex(0xd48a62),smoothstep(-.32,.38,s)); rojo=mix(rojo,hex(0x8f3a22),smoothstep(.55,.0,r)*.45);
        c=mix(c,rojo,smoothstep(1.08,.8,r+s*.16)*.93); }
      return c; }`,
  saturno: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y)*180./PI; vec3 e=vec3(d.x*1.6,d.y*20.,d.z*1.6);
      float w=fbm(e,7), fino=fbm(vec3(d.x*2.,d.y*70.,d.z*2.)+w,7);
      float l=lat+w*3.2+fino*1.4;
      float ir=ruido(vec3(l*.07,3.,1.))*1.3+ruido(vec3(l*.2,9.,4.))*.8; vec3 c=mix(hex(0xd0b680),hex(0xf0dcae),smoothstep(-.6,.6,ir));
      c=mix(c,hex(0xb8935a),smoothstep(.15,.7,ruido(vec3(l*.31,21.,7.)))*.4);
      c=mix(c,hex(0xfbeecb),exp(-l*l/60.)*.6);
      c=mix(c,hex(0x9aa088),smoothstep(55.,88.,lat)*.55);
      return c*(.97+fino*.12); }`,
  urano: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y)*180./PI; float w=fbm(vec3(d.x*1.2,d.y*9.,d.z*1.2),6);
      vec3 c=mix(hex(0x7cc4cf),hex(0xb9e8ea),smoothstep(-50.,80.,lat+w*14.));
      c=mix(c,hex(0xe4f8f6),smoothstep(48.,85.,lat)*.5);
      c=mix(c,hex(0x69b2c4),smoothstep(.3,1.,sin(lat*.17+w*2.))*.22);
      float n=fbm(vec3(d.x*4.,d.y*26.,d.z*4.)+3.,7); return c*.84+smoothstep(.28,.6,n)*.08; }`,
  neptuno: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d0, float h){
      vec3 gc=punto(-20.,-70.); vec3 este=normalize(cross(vec3(0,1,0),gc)), norte=cross(gc,este);
      vec2 loc=vec2(dot(d0,este)/.21,dot(d0,norte)/.10); float r=length(loc), f=dot(d0,gc)>0.?1.:0.;
      vec3 d=mix(d0,girar(d0,gc,exp(-r*r*.6)*3.),f); float lat=asin(clamp(d.y,-1.,1.))*180./PI;
      vec3 e=vec3(d.x*1.6,d.y*11.,d.z*1.6); vec3 w=vec3(fbm(e,7),fbm(e+9.,7),fbm(e+19.,7));
      float fino=fbm(vec3(d.x*3.,d.y*34.,d.z*3.)+w*2.,8);
      vec3 c=mix(hex(0x1f3fae),hex(0x4f86ee),.5+.5*sin(lat*.11+w.x*3.4));
      c=mix(c,hex(0x16308a),smoothstep(40.,85.,abs(lat))*.55);
      c*=.95+fino*.28;
      c=mix(c,hex(0x0f2570),f*smoothstep(1.1,.6,r)*.8);
      float nube=smoothstep(.24,.5,fbm(vec3(d.x*5.,d.y*52.,d.z*5.)+w*3.,8))*smoothstep(62.,30.,abs(lat))*(1.-f*exp(-r*r*.5));
      return mix(c,hex(0xeaf2ff),nube*.75); }`,
  tierra: /* glsl */ `
    float suelo(vec3 d){ return smoothstep(.45,.55,texture(uTierra,vUv).r); }
    float sierra(vec3 d){ float s=0.;
      s+=cerca(d,32.,85.,6.)+cerca(d,35.,76.,5.)+cerca(d,29.,95.,5.)+.8*cerca(d,36.,92.,8.);
      for(int i=0;i<9;i++){ float k=float(i); s+=.8*cerca(d,8.-k*7.,-76.+(k>3.?3.:0.)+sin(k)*1.5,3.); }
      for(int i=0;i<7;i++){ float k=float(i); s+=.6*cerca(d,60.-k*5.,-130.+k*4.,4.5); }
      s+=.6*cerca(d,46.,10.,3.5)+.4*cerca(d,42.,44.,4.)+.4*cerca(d,9.,39.,5.)+.45*cerca(d,15.,-90.,2.5); return clamp(s,0.,1.); }
    float alto(vec3 d){ float t=suelo(d); return t*(.12+fbm(d*9.,8)*.25+cresta(d*24.,8)*(.16+sierra(d)*.9)); }
    vec3 color(vec3 d, float h){
      float t=suelo(d), lat=asin(d.y)*180./PI, al=abs(lat); float n=fbm(d*4.,9), n2=fbm(d*14.+5.,8);
      float plat=texture(uCosta,vUv).r;
      vec3 mar=mix(hex(0x071d3f),hex(0x0f3f6e),smoothstep(-.4,.5,n)*.6); mar=mix(mar,hex(0x2a7f96),smoothstep(.12,.55,plat)*.55);
      float des=0.; for(int i=0;i<5;i++) des+=cerca(d,22.5+sin(float(i))*2.,-8.+float(i)*10.,7.5);
      des+=cerca(d,24.,46.,8.)+.8*cerca(d,30.,58.,6.)+.8*cerca(d,41.,62.,8.)+cerca(d,41.,100.,8.)+.9*cerca(d,39.,84.,6.)+cerca(d,-25.,127.,9.)+.9*cerca(d,-25.,137.,7.)+.8*cerca(d,-22.,17.,5.)+.75*cerca(d,-23.,-69.,3.)+.75*cerca(d,33.,-112.,6.)+.6*cerca(d,-45.,-69.,4.5)+.8*cerca(d,27.,70.,4.);
      des=smoothstep(.3,.8,des+n*.55+n2*.18);
      vec3 sel=mix(hex(0x1f3d17),hex(0x2f5420),smoothstep(-.3,.3,n2)), pra=mix(hex(0x5c6b31),hex(0x7a7a3e),smoothstep(-.3,.3,n)), bos=mix(hex(0x2c4424),hex(0x43572f),smoothstep(-.3,.3,n2));
      vec3 c=mix(sel,pra,smoothstep(9.,22.,al+n*16.)); c=mix(c,bos,smoothstep(38.,50.,al+n*10.)); c=mix(c,hex(0x80795f),smoothstep(62.,70.,al+n*9.));
      c=mix(c,mix(hex(0xc39a5f),hex(0xe0c48f),smoothstep(-.35,.35,n2+n)),des);
      float s=sierra(d); c=mix(c,hex(0x7a6850),s*.6*smoothstep(.15,.8,cresta(d*24.,7)+.15)); c*=1.+aspero(d*30.,6)*.22*(1.-s*.3);
      float hielo=smoothstep(72.,78.,al+n*6.); hielo=max(hielo,smoothstep(.35,.7,cerca(d,74.,-41.,9.)+cerca(d,66.,-45.,5.))); hielo=max(hielo,smoothstep(-61.,-63.,lat)); hielo=max(hielo,s*s*smoothstep(.74,1.05,cresta(d*30.,7)+s*.18+al*.002)*.45);
      c=mix(c,hex(0xf2f6fa),hielo); c*=.82+h*.5;
      mar=mix(mar,hex(0xe8f0f6),smoothstep(79.,84.,lat+n*9.)*.95);
      return mix(mar,c,t); }`,
  nubes: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float lat=asin(d.y)*180./PI, al=abs(lat); vec3 q=girar(d,vec3(0,1,0),al*.012);
      vec3 e=vec3(q.x*2.2,q.y*3.6,q.z*2.2); vec3 w=vec3(fbm(e,7),fbm(e+8.,7),fbm(e+21.,7));
      float n=fbm(e*1.3+w*2.1,10)+.35*fbm(e*5.+w*3.,8);
      for(int i=0;i<7;i++){ vec3 az=h33(vec3(float(i)*5.+1.,8.,3.)); vec3 c=punto((i%2==0?1.:-1.)*(38.+az.x*18.),-170.+float(i)*51.+az.y*20.); float a=acos(clamp(dot(d,c),-1.,1.)); vec3 g=girar(d,c,-4.5*exp(-a*9.)); vec3 e1=normalize(cross(c,vec3(0,1,0))), e2=cross(c,e1); float th=atan(dot(d,e2),dot(d,e1)); float br=.5+.5*sin(th*2.+(c.y>0.?1.:-1.)*sqrt(a)*17.+fbm(g*7.,5)*3.); n+=exp(-a*a*70.)*smoothstep(0.,.035,a)*(br*.42-.16+fbm(g*16.,5)*.5); }
      float z=.16*exp(-pow(lat-6.,2.)/50.)-.17*exp(-pow(al-24.,2.)/70.)+.14*exp(-pow(al-52.,2.)/190.);
      return vec3(pow(smoothstep(.0,.62,n+z),1.15)); }`,
  luces: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      float t=smoothstep(.45,.55,texture(uTierra,vUv).r); float p=0.;
      p+=cerca(d,40.,-80.,9.)+.8*cerca(d,33.,-95.,8.)+.7*cerca(d,36.,-119.,4.)+cerca(d,50.,8.,9.)+.7*cerca(d,42.,20.,9.)+.5*cerca(d,54.,38.,9.)+cerca(d,24.,79.,9.)+cerca(d,32.,116.,8.)+.8*cerca(d,24.,112.,5.)+cerca(d,36.,138.,4.)+.9*cerca(d,37.,127.,3.)+.7*cerca(d,-7.,110.,5.)+.8*cerca(d,-23.,-46.,6.)+.5*cerca(d,-8.,-36.,4.)+.5*cerca(d,-34.,-60.,4.)+.9*cerca(d,19.,-99.,5.)+.9*cerca(d,14.4,-90.3,3.5)+.5*cerca(d,5.,-74.,4.)+.8*cerca(d,30.,31.,2.5)+.6*cerca(d,7.,5.,4.)+.5*cerca(d,-27.,29.,4.)+.5*cerca(d,-35.,148.,4.)+.6*cerca(d,25.,52.,4.)+.5*cerca(d,14.,102.,5.);
      float g=pow(clamp(ruido(d*95.)*.5+.5,0.,1.),5.)*4.+pow(clamp(ruido(d*210.)*.5+.5,0.,1.),7.)*9.;
      float red=pow(cresta(d*26.,5),4.)*1.6; float v=t*clamp(p,0.,1.1)*(g*.9+red*.5); v+=t*pow(clamp(ruido(d*160.)*.5+.5,0.,1.),16.)*14.*step(abs(d.y),.86);
      return mix(hex(0xff9a3c),hex(0xfff0cc),clamp(v*.7,0.,1.))*clamp(v,0.,1.); }`,
  sol: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      vec3 w=vec3(fbm(d*3.,6),fbm(d*3.+4.,6),fbm(d*3.+9.,6)); float n=fbm(d*4.+w*1.6,9);
      float g=cresta(d*17.+w*2.,5), f=cresta(d*5.+w*1.4,7);
      float v=.42+n*.55+g*.28+f*.3; float m=smoothstep(.36,.6,fbm(d*2.1+31.,7)+.12-abs(abs(d.y)-.3)*.5);
      return vec3(clamp(v*(1.-m*.75),0.,1.)); }`,
  galaxia: /* glsl */ `
    float alto(vec3 d){ return 0.; }
    vec3 color(vec3 d, float h){
      vec3 k=normalize(vec3(.35,.86,.36)); float b=dot(d,k); vec3 w=vec3(fbm(d*2.,6),fbm(d*2.+5.,6),fbm(d*2.+11.,6));
      float banda=exp(-pow(b+w.x*.16,2.)*26.); float polvo=smoothstep(.0,.5,fbm(d*5.+w*2.,8)+.16)*exp(-pow(b+w.y*.1,2.)*90.);
      float centro=.5+.5*dot(d,normalize(cross(k,vec3(.2,.1,1.)))); float n=.6+fbm(d*4.+w*1.5,8)*.9;
      vec3 c=mix(hex(0x1d2748),hex(0x8f7a68),centro*centro)*banda*n*(.35+.75*centro); c*=1.-polvo*.85;
      c+=hex(0x2b1a3c)*smoothstep(.1,.6,fbm(d*1.4+50.,6)+.1)*.32+hex(0x0c2238)*smoothstep(.1,.6,fbm(d*1.7+80.,6)+.1)*.35;
      c+=vec3(1.)*pow(clamp(ruido(d*300.)*.5+.5,0.,1.),14.)*banda*1.2; c=c*1.7+hex(0x05060d); return c+(h33(vec3(gl_FragCoord.xy,3.)).x-.5)/90.; }`,
};

/** Qué se guarda de cada superficie: ancho, calidad y si lleva mapa de relieve. */
const SALIDAS = {
  sol: { ancho: 1024, q: 78 },
  mercurio: { ancho: 2048, q: 72, relieve: 2048 },
  venus: { ancho: 1024, q: 84 },
  tierra: { ancho: 2048, q: 80, relieve: 2048 },
  nubes: { ancho: 2048, q: 66 },
  luces: { ancho: 2048, q: 60 },
  marte: { ancho: 2048, q: 76, relieve: 2048 },
  jupiter: { ancho: 2048, q: 82 },
  saturno: { ancho: 1024, q: 88 },
  urano: { ancho: 512, q: 92 },
  neptuno: { ancho: 1024, q: 88 },
  galaxia: { ancho: 2048, q: 88 },
};

const pedidas = process.argv.slice(2);
const lista = Object.keys(SALIDAS).filter((n) => !pedidas.length || pedidas.includes(n));
const mapa = JSON.parse(readFileSync(join(raiz, "node_modules/world-atlas/land-50m.json"), "utf8"));
const tierra = feature(mapa, mapa.objects.land);

const navegador = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--ignore-gpu-blocklist"] });
const pagina = await navegador.newPage();
pagina.on("console", (m) => m.type() === "error" && console.error(m.text()));
pagina.on("pageerror", (e) => console.error("ERROR", e.message));

await pagina.evaluate((geo) => {
  const W = 4096, H = 2048;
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
  textura(0, dibujar(0)); textura(1, dibujar(26));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  window.hornear = (frag, ancho) => {
    const hacer = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, hacer(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a; out vec2 vUv; void main(){ vUv=a*.5+.5; gl_Position=vec4(a,0,1); }"));
    gl.attachShader(p, hacer(gl.FRAGMENT_SHADER, frag)); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(p, "uTierra"), 0); gl.uniform1i(gl.getUniformLocation(p, "uCosta"), 1);
    // Por franjas, para que la tarjeta gráfica no corte el trabajo por tardado.
    gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < H; y += 64) { gl.scissor(0, y, W, 64); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); } gl.disable(gl.SCISSOR_TEST);
    const c = document.createElement("canvas"); c.width = ancho; c.height = ancho / 2; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(lienzo, 0, 0, c.width, c.height);
    return c.toDataURL("image/png").split(",")[1];
  };
}, tierra);

let total = 0;
const guardar = async (nombre, frag, ancho, q) => {
  const png = join(tmpdir(), `${nombre}-${process.pid}.png`), webp = join(destino, `${nombre}.webp`);
  writeFileSync(png, Buffer.from(await pagina.evaluate(([f, a]) => window.hornear(f, a), [frag, ancho]), "base64"));
  execFileSync("cwebp", ["-quiet", "-m", "6", "-q", String(q), png, "-o", webp]); rmSync(png);
  const kb = statSync(webp).size / 1024; total += kb; console.log(`${nombre}.webp  ${ancho}px  ${kb.toFixed(0)} KB`);
};

for (const n of lista) {
  const { ancho, q, relieve } = SALIDAS[n], f = COMUN + SUPERFICIES[n];
  await guardar(n, f + "void main(){ vec3 d=esfera(vUv); sale=vec4(clamp(color(d,alto(d)),0.,1.),1.); }", ancho, q);
  if (relieve) await guardar(`${n}-relieve`, f + "void main(){ vec3 d=esfera(vUv); sale=vec4(vec3(clamp(.5+alto(d)*.38,0.,1.)),1.); }", relieve, 70);
}
console.log(`Total: ${(total / 1024).toFixed(2)} MB`);
await navegador.close();
