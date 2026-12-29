// Se colle dans le nuanceur de la matière lue dans la ROM : relief, matière et lumière par-dessus sa couleur.

import { LUMIERE2, TETE2 } from './light'

/** se colle dans le nuanceur de la matière lue dans la ROM */
export const EMBELLIR = `
in vec3 vW,vNW;
precision highp sampler2DShadow;precision highp sampler2DArray;
uniform sampler2DArray uMat;uniform sampler2D uMiroir;uniform vec2 uTaille;uniform float uReflet,uY0;
vec3 nature(vec3 c){float s=smoothstep(0.55,0.95,(c.g-max(c.r,c.b))/max(c.g,0.2)+max(c.g-0.8,0.0));return mix(c,vec3(c.r+0.16*c.g,c.g*0.80,c.b+0.05*c.g),s*0.8);}
` + TETE2 + LUMIERE2 + `
float verdure(vec3 c){float m=max(max(c.r,c.g),max(c.b,0.16));return smoothstep(-0.02,0.13,(c.g-c.r)/m*0.55)*smoothstep(-0.16,0.02,(c.g-c.b)/m);}
const mat2 TOURNE=mat2(0.8,0.6,-0.6,0.8);
float lum(vec3 c){return dot(c,vec3(0.3,0.59,0.11));}
// deux échantillons décalés et tournés, mêlés par un bruit : aucun motif ne revient
vec4 M(float l,vec2 p,float e){float w=smoothstep(0.40,0.60,nz(p/(e*0.83)).b);vec4 a=texture(uMat,vec3(p/e,l),0.4);
#ifdef DROIT
vec4 b=texture(uMat,vec3(p/(e*0.87)+vec2(0.37,0.61),l),0.4);
#else
vec4 b=texture(uMat,vec3(TOURNE*p/(e*0.77)+0.37,l),0.4);b.ba=transpose(TOURNE)*(b.ba-0.5)+0.5;
#endif
return mix(a,b,w);}
/** matière posée selon les trois faces : teinte, hauteur, pente dans le monde */
void trois(float l,float e,vec3 n,out vec2 th,out vec3 d){vec3 b=pow(abs(n),vec3(5.0));b/=b.x+b.y+b.z;th=vec2(0.0);d=vec3(0.0);
#ifdef SENS
if(b.y>0.02){vec4 y=M(l,vW.xz,e);th+=y.rg*b.y;d+=vec3(y.b-0.5,0.0,y.a-0.5)*b.y;}
#else
if(b.y>0.02){vec4 y=M(l,vW.zx,e);th+=y.rg*b.y;d+=vec3(y.a-0.5,0.0,y.b-0.5)*b.y;}
#endif
if(b.x>0.02){vec4 x=M(l,vW.zy,e);th+=x.rg*b.x;d+=vec3(0.0,x.a-0.5,x.b-0.5)*b.x;}
if(b.z>0.02){vec4 z=M(l,vW.xy,e);th+=z.rg*b.z;d+=vec3(z.b-0.5,z.a-0.5,0.0)*b.z;}
th/=max(b.y*step(0.02,b.y)+b.x*step(0.02,b.x)+b.z*step(0.02,b.z),0.01);}
/** creux et bosses tirés du dessin de la ROM : les joints sombres s'enfoncent */
vec3 bosse(vec3 N,float h,float k){vec3 dx=dFdx(vW),dy=dFdy(vW);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);k*=smoothstep(0.006,0.024,max(abs(dFdx(h)),abs(dFdy(h))));
vec3 g=(dFdx(h)*r1+dFdy(h)*r2)*sign(det)/max(abs(det),1e-4);float l=length(g)*k;g*=k/max(1.0,l/0.7);return normalize(N-g);}
float vague(vec2 p){return nz(p/690.0+vec2(uT*0.008,uT*0.003)).r+nz(mat2(0.8,0.6,-0.6,0.8)*p/233.0-vec2(uT*0.013,0.0)).g*0.45+nz(p/83.0+vec2(0.0,uT*0.024)).b*0.16;}
vec4 embellir(vec3 c,float a){
vec3 V=normalize(uOeil-vW);vec3 G=length(vNW)>0.1?normalize(vNW):normalize(cross(dFdx(vW),dFdy(vW)));if(dot(G,V)<0.0)G=-G;float dist=distance(uOeil,vW);
#ifdef F_NET
return vec4(c,a);
#endif
#ifdef F_LOIN
{vec2 pl=vec2(abs(vW.x)>abs(vW.z)?vW.z:vW.x,vW.y);float v=smoothstep(-0.05,0.10,c.g-c.r);
vec4 k1=texture(uMat,vec3(pl/1500.0,mix(10.0,11.0,step(0.5,v)))),k2=texture(uMat,vec3(pl/620.0+0.37,mix(10.0,11.0,step(0.5,v)))),k3=texture(uMat,vec3(pl/4200.0+0.71,11.0));
vec2 pe=(k1.ba-0.5)*1.6+(k2.ba-0.5)*0.8+(k3.ba-0.5)*1.2;float jour=max(dot(normalize(vec3(pe,1.0)),normalize(vec3(-0.45,0.65,0.55))),0.0);
vec3 q=c*mix(1.0,k1.r*2.0,0.34)*mix(1.0,k2.r*2.0,0.20)*(0.62+0.52*jour)*mix(vec3(0.86,0.96,1.08),vec3(1.10,1.06,0.86),jour);
return vec4(mix(q,uBrume,uBrumeF*(0.22+0.34*smoothstep(900.0,0.0,vW.y))),a);}
#endif
#ifdef F_EAU
{vec2 p=vW.xz;float e=14.0+dist*0.004,h=vague(p);vec2 g=vec2(vague(p+vec2(e,0.0))-h,vague(p+vec2(0.0,e))-h)/e;float calme=1.0-0.85*smoothstep(1500.0,6000.0,dist);
if(G.y<0.6)return vec4(c*(0.92+0.16*h/1.6),a);
vec3 N=normalize(vec3(-g.x*26.0*calme,1.0,-g.y*26.0*calme));float fr=0.03+0.97*pow(1.0-max(dot(N,V),0.0),5.0);vec3 R=reflect(-V,N);
vec3 ciel=mix(uBrume*1.05,uBrume*vec3(0.10,0.42,0.9),pow(clamp(R.y,0.0,1.0),0.45));
vec3 q=mix(c*(0.78+0.40*h/1.6),ciel,clamp(fr*0.8,0.0,1.0)*step(0.05,a)*mix(0.35,1.0,uBrumeF)*mix(0.12,1.0,smoothstep(500.0,1900.0,dist)));
q+=vec3(1.0,0.93,0.75)*pow(max(dot(R,uSoleil),0.0),220.0)*1.2*step(0.05,a)*uBrumeF*ombre(vW,4.0);
return vec4(brume(q,vW),clamp(a*(1.0+fr),0.0,1.0));}
#endif
#ifdef F_FEUILLE
{vec2 pl=G.y>0.75?vW.xz:vec2(abs(G.x)>abs(G.z)?vW.z:vW.x,vW.y+vW.x*0.3);float v=verdure(c);vec4 h=texture(uMat,vec3(pl/260.0,0.0)),r=texture(uMat,vec3(pl/300.0,1.0));
vec3 alb=c*mix(1.0,mix(r.r,h.r,v)*2.0,0.45)*(1.0+(nz(pl/330.0).r-0.5)*0.22);
vec3 N=normalize(mix(G,vec3(0.0,1.0,0.0),0.5)+vec3(h.b-0.5,h.a-0.5,0.0)*1.2);
alb=alb*eclat(N,ombre(vW,30.0)*nuages(vW.xz),1.0)/eclat(normalize(G+vec3(0.0,1.0,0.0)),1.0,1.0)*1.05;return vec4(brume(alb*pieds(vW.xz),vW),a);}
#endif
vec3 N=G,alb=c;float ao=1.0,vert=0.0,brille=SPEC;vec2 th;vec3 d;
float H=lum(c),clair=1.0-0.6*smoothstep(0.50,0.85,H);
#ifdef F_SOL
#ifdef VERT
#ifdef BLANC
vert=smoothstep(0.50,0.74,min(c.r,min(c.g,c.b)));
#else
vert=verdure(c);c=mix(c,nature(c),vert);alb=c;
#ifdef TOUT
vert=1.0;
#endif
#endif
{vec2 t2;vec3 d2;trois(COUCHE,ECH,G,th,d);trois(COUCHE2,ECH2,G,t2,d2);vec2 p=vW.xz;
float k=smoothstep(0.38,0.62,(vert-0.5)*2.1+(t2.g-th.g)*0.75+0.5+(nz(p/63.0).a-0.5)*0.5);
#ifdef BLANC
alb=mix(c*mix(1.0,th.r*2.0,TON),c*mix(1.0,t2.r*2.0,0.55),k);
#else
vec3 verte=c*mix(vec3(1.10,0.97,0.96),vec3(0.97,1.02,0.94),vert),brune=mix(c,vec3(lum(c))*vec3(1.16,0.98,0.78),vert);
alb=mix(brune,verte,k)*mix(1.0,mix(th.r,t2.r,k)*2.0,mix(TON,0.80,k));
#endif
d=mix(d*PENTE,d2*1.9,k);ao=mix(mix(0.62,1.12,smoothstep(0.08,0.75,th.g)),mix(0.60,1.16,smoothstep(0.08,0.72,t2.g)),k);vert=k;}
#else
trois(COUCHE,ECH,G,th,d);d*=PENTE;alb*=mix(1.0,th.r*2.0,TON*clair);ao=mix(1.0-CREUX,1.0+CREUX*0.5,smoothstep(0.1,0.75,th.g));
#endif
{vec2 p=vW.xz;alb*=1.0+((nz(p/330.0).r-0.5)*0.26+(nz(p/85.0).g-0.5)*0.14)*TACHE;}
N=normalize(G+d);N=bosse(N,H,BOSSE*(1.0-smoothstep(900.0,2600.0,dist)));
float sh=ombre(vW,6.0)*nuages(vW.xz);
vec3 q=alb*eclat(N,sh,ao)/eclat(G,1.0,1.0)*mix(0.98,1.08,(clair-0.4)/0.6)*pieds(vW.xz);
#else
// murs, objets, rochers
trois(COUCHE,ECH,G,th,d);
#ifdef F_ROCHE
{vec2 t2;vec3 d2;trois(1.0,150.0,G,t2,d2);vert=verdure(c);float s=nz(vec2((vW.x+vW.z)/900.0,vW.y/70.0)).g;
alb*=mix(1.0,mix(1.0,th.r*2.0,0.80)*mix(1.0,t2.r*2.0,0.38)*(0.82+0.36*s),1.0-vert*0.8);d=d*PENTE*(1.0-vert*0.6)+d2*0.9;
if(vert>0.02){vec4 h=M(0.0,vec2(vW.x+vW.z,vW.y+vW.z*0.6),190.0);alb*=mix(1.0,h.r*2.0,0.7*vert);d+=vec3(h.b-0.5,0.0,h.a-0.5)*vert;}
ao=mix(0.66,1.12,smoothstep(0.15,0.7,th.g));
#ifdef BLANC
float bl=smoothstep(0.52,0.76,min(c.r,min(c.g,c.b)));alb=mix(alb,c*1.12,bl);d*=1.0-bl*0.75;ao=mix(ao,1.05,bl);
#endif
}
#else
d*=PENTE;alb*=mix(1.0,th.r*2.0,TON*clair);ao=1.0+(th.g-0.5)*CREUX;alb*=1.0+(nz(vec2(vW.x+vW.z,vW.y)/420.0).r-0.5)*0.20*TACHE;
#endif
N=normalize(G+d);N=bosse(N,H,BOSSE*(1.0-smoothstep(900.0,2600.0,dist)));
ao*=mix(0.74,1.0,smoothstep(-5.0,110.0,vW.y));
float sh=ombre(vW,9.0)*nuages(vW.xz);
vec3 q=alb*eclat(N,sh,ao)/eclat(normalize(mix(G,vec3(0.0,1.0,0.0),0.3)),1.0,1.0)*1.10;
#endif
float nv=max(dot(N,V),0.0);
q+=(uLs+uLh*0.4)*pow(max(dot(reflect(-V,N),uSoleil),0.0),BRIL)*brille*sh*(1.0-vert);
#ifdef F_SOL
if(uReflet>0.0&&G.y>0.9){vec2 uv=gl_FragCoord.xy/uTaille+(N.xz-G.xz)*0.035;float hh=clamp(dist/900.0,0.0,1.0);
vec3 r=(textureLod(uMiroir,uv,1.2+hh).rgb*2.0+textureLod(uMiroir,uv+vec2(0.003,0.002),2.4).rgb+textureLod(uMiroir,uv-vec2(0.003,0.002),2.4).rgb)*0.25;
float f=min(uReflet*1.5,0.62)*(0.40+0.60*pow(1.0-max(dot(G,V),0.0),2.0)*2.0)*smoothstep(12.0,2.0,abs(vW.y-uY0))*(0.8+0.4*th.r);q=q*(1.0-f*0.55)+r*f;}
#endif
return vec4(brume(q,vW),a);}
`
