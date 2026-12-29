// Les nuanceurs de la prairie (plateau de la ROM remplacé, cartes, rochers, mer, lointain).

export const TETE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
uniform mat4 uVP,uOmbreM;uniform vec3 uSoleil,uOeil,uBrume;uniform sampler2DShadow uOmbre;uniform sampler2D uBruit;
uniform float uT,uPix;uniform int uPasse;uniform vec4 uPieds[4];
vec4 nz(vec2 p){return texture(uBruit,p);}
uniform sampler2D uMons;uniform vec4 uCase[4];
`

/** lumière, ombres et brume : communes à tout le décor */
export const LUMIERE = `
float ombre(vec3 w,float biais){vec4 q=uOmbreM*vec4(w+uSoleil*biais,1.0);vec3 p=q.xyz*0.5+0.5;if(any(greaterThan(abs(q.xyz),vec3(0.999))))return 1.0;
vec2 e=vec2(0.8,0.6)*(2.4/4096.0);
return 0.22+0.195*(texture(uOmbre,p+vec3(e,0.0))+texture(uOmbre,p-vec3(e,0.0))+texture(uOmbre,p+vec3(-e.y,e.x,0.0)*1.8)+texture(uOmbre,p-vec3(-e.y,e.x,0.0)*1.8));}
float nuages(vec2 p){return 1.0-0.20*smoothstep(0.52,0.78,nz(p/3400.0+vec2(uT*0.004,0.0)).r);}
vec3 eclairer(vec3 alb,vec3 N,float sh,float ao){vec3 soleil=vec3(1.0,0.88,0.62)*0.98*max(dot(N,uSoleil),0.0)*sh;
vec3 ciel=mix(vec3(0.42,0.40,0.30),vec3(0.50,0.64,0.86),N.y*0.5+0.5)*0.74;return alb*(soleil+ciel*ao);}
vec3 brume(vec3 c,vec3 w){float d=distance(w,uOeil);float f=1.0-exp(-max(d-800.0,0.0)/8500.0);return mix(c,uBrume,f*0.78);}
float ombreMons(vec2 p){float o=1.0;for(int i=0;i<4;i++){vec4 q=uCase[i];if(q.z<=0.0)continue;vec2 l=vec2(p.x-q.x,q.y-p.y)/q.z;if(max(abs(l.x),abs(l.y))>0.98)continue;
vec2 uv=(vec2(float(i%2),float(i/2))+l*0.5+0.5)*0.5;float e=0.006;float s=0.25*(texture(uMons,uv+vec2(e,e)).r+texture(uMons,uv-vec2(e,e)).r+texture(uMons,uv+vec2(e,-e)).r+texture(uMons,uv+vec2(-e,e)).r);
o*=1.0-s*q.w*(1.0-smoothstep(0.75,1.0,length(l)));}return o;}
float pieds(vec2 p){float o=1.0;for(int i=0;i<4;i++){vec4 q=uPieds[i];if(q.z<=0.0)continue;o*=1.0-q.w*(1.0-smoothstep(q.z*0.15,q.z*1.15,distance(p,q.xy)));}return o;}
`

/** couleur du plateau en un point : herbe et terre de la ROM, mélangées par la carte de ses sommets */
export const SOL = `
uniform sampler2D uT0,uT1,uCtl;uniform vec3 uU0,uV0,uU1,uV1;
const mat2 TOURNE=mat2(0.8,0.6,-0.6,0.8);
vec3 sansRepet(sampler2D s,vec2 uv,vec2 p){float w=smoothstep(0.38,0.62,nz(p/520.0).g);return mix(texture(s,uv).rgb,texture(s,TOURNE*uv*0.83+vec2(0.37,0.11)).rgb,w);}
vec3 albedoSol(vec2 p,out float herbe){
vec2 q=p+(nz(p/760.0).rg-0.5)*150.0+(nz(p/150.0).ba-0.5)*34.0+(nz(p/37.0).rb-0.5)*9.0;
vec4 c=texture(uCtl,(p+(nz(p/170.0).gr-0.5)*80.0+(nz(p/41.0).ab-0.5)*20.0)/3600.0+0.5);
vec3 g=sansRepet(uT0,vec2(dot(uU0,vec3(p,1.0)),dot(uV0,vec3(p,1.0))),p);
vec3 t=texture(uT1,vec2(dot(uU1,vec3(q,1.0)),dot(uV1,vec3(q,1.0)))).rgb;
float ht=smoothstep(-0.10,0.16,t.g-t.r);herbe=mix(ht,1.0,c.a);
return mix(t,g,c.a)*c.rgb;}
`

export const SOL_VS = `
in vec3 aPos;in vec2 aUv;in vec4 aColor;out vec3 vW;out vec2 vUv;out vec4 vC;
void main(){vW=aPos;vUv=aUv;vC=aColor;gl_Position=uVP*vec4(aPos,1.0);}`

export const SOL_FS = `
in vec3 vW;in vec2 vUv;in vec4 vC;out vec4 o;uniform sampler2D uHerbe,uTerre,uTex;uniform int uMode;
void main(){vec2 p=vW.xz;float herbe;vec3 col;
if(uMode==0)col=albedoSol(p,herbe);else{col=sansRepet(uTex,vUv+(nz(p/300.0).rg-0.5)*0.12,p)*vC.rgb;herbe=smoothstep(-0.02,0.12,col.g-col.r);}
// deux échantillons à des échelles et des angles différents : aucun motif ne revient
float w=smoothstep(0.40,0.60,nz(p/190.0).b);
vec4 h1=texture(uHerbe,p/235.0,0.7),h2=texture(uHerbe,TOURNE*p/181.0+0.43,0.7);vec4 t1=texture(uTerre,p/215.0,0.55),t2=texture(uTerre,TOURNE*p/163.0+0.27,0.55);
vec2 nh=mix(h1.ba-0.5,transpose(TOURNE)*(h2.ba-0.5),w),nt=mix(t1.ba-0.5,transpose(TOURNE)*(t2.ba-0.5),w);
vec2 h=mix(h1.rg,h2.rg,w),t=mix(t1.rg,t2.rg,w);
float k=smoothstep(0.38,0.62,(herbe-0.5)*2.1+(h.g-t.g)*0.75+0.5+(nz(p/63.0).a-0.5)*0.5);
float loin=smoothstep(900.0,2600.0,distance(vW,uOeil));
float ton=mix(t.r*2.0,h.r*2.0,k),haut=mix(t.g,h.g,k);
vec2 pente=mix(nt*2.3,nh*1.9,k);vec3 N=normalize(vec3(pente.x,1.0,pente.y));
// à la lisière, la couleur elle-même passe de la terre au vert
vec3 verte=col*mix(vec3(1.18,0.93,0.95),vec3(0.96,1.02,0.92),herbe);vec3 brune=mix(col,vec3(dot(col,vec3(0.45,0.45,0.1)))*vec3(1.30,0.92,0.66),herbe);
brune*=vec3(1.17,1.05,1.08);
vec3 alb=mix(brune,verte,k)*mix(1.0,ton,mix(0.92,0.80,k));
if(uMode==1)alb*=mix(1.0,texture(uHerbe,p/1400.0).r*2.0,0.45)*mix(1.0,texture(uTerre,p/900.0+0.4).r*2.0,0.30);
float grandes=nz(p/330.0).r,petites=nz(p/85.0).g;
alb*=1.0+(grandes-0.5)*0.30+(petites-0.5)*0.16;
alb*=mix(vec3(1.0),vec3(1.16,1.04,0.70),k*smoothstep(0.50,0.80,nz(p/240.0).a)*0.8);
// cailloux plus gris et plus clairs que la terre
float cail=(1.0-k)*smoothstep(0.50,0.66,t.g);alb=mix(alb,vec3(dot(alb,vec3(0.33)))*vec3(1.12,1.05,0.98),cail*0.55);
float ao=mix(mix(0.55,0.82,1.0-k),1.16,smoothstep(0.08,0.72,haut));
alb*=mix(1.0,0.90,k*(1.0-loin));
float sh=ombre(vW,6.0)*nuages(p);
vec3 c=eclairer(alb,N,sh,ao)*pieds(p);
c=brume(c,vW);o=vec4(c,uMode==0?1.0-smoothstep(1520.0,1765.0,length(p)):1.0);}`

export const CARTE_VS = `
in vec3 aPos;in vec2 aUv;in vec4 aColor;out vec3 vW;out vec2 vUv;out vec4 vC;
void main(){vW=aPos;vUv=aUv;vC=aColor;gl_Position=uVP*vec4(aPos,1.0);}`

export const CARTE_FS = `
in vec3 vW;in vec2 vUv;in vec4 vC;out vec4 o;uniform sampler2D uTex,uHerbe,uTerre,uCime;uniform float uEch;uniform int uMode;
float bicubique(sampler2D t,vec2 uv,vec2 dim){vec2 x=uv*dim-0.5,i=floor(x),f=x-i,f2=f*f,f3=f2*f;
vec2 w0=(1.0-3.0*f+3.0*f2-f3)/6.0,w1=(4.0-6.0*f2+3.0*f3)/6.0,w3=f3/6.0,w2=1.0-w0-w1-w3,a=w0+w1,b=w2+w3,p=(i-0.5+w1/a)/dim,q=(i+1.5+w3/b)/dim;
return mix(mix(textureLod(t,vec2(p.x,p.y),0.0).a,textureLod(t,vec2(q.x,p.y),0.0).a,b.x),mix(textureLod(t,vec2(p.x,q.y),0.0).a,textureLod(t,vec2(q.x,q.y),0.0).a,b.x),b.y);}
void main(){vec2 dim=vec2(textureSize(uTex,0));float e=uEch;vec2 pl=vec2(abs(vW.x)>abs(vW.z)?vW.z:vW.x,vW.y);
// bords découpés au bruit : plus d'escalier de gros texels
vec2 dv=(nz(pl/(e*26.0)).rg-0.5)*2.2/dim+(nz(pl/(e*9.0)).ba-0.5)*1.3/dim;
if(uMode==2)dv*=0.3;vec4 c=texture(uTex,vUv+dv);c.a=bicubique(uTex,vUv+dv,dim);
float a=clamp((c.a-0.5)/max(fwidth(c.a),0.02)+0.5,0.0,1.0);if(a<=0.01)discard;
if(uPasse==1){if(c.a<0.5)discard;o=vec4(1.0);return;}
float vert=smoothstep(0.0,0.12,c.g-c.r);
vec4 h=texture(uHerbe,pl/(e*46.0)),r=texture(uTerre,pl/(e*55.0));
float ton=mix(r.r*2.0,h.r*2.0,vert);if(uMode==1)ton=mix(1.0,ton,0.3);if(uMode==2)ton=mix(1.0,ton,0.2);
vec3 alb=c.rgb*vC.rgb*mix(1.0,ton,uMode==1?0.35:0.55);
alb*=1.0+(nz(pl/(e*70.0)).r-0.5)*(uMode==1?0.08:0.30);
vec3 col;
if(uMode==1){vec4 k1=texture(uCime,pl/1500.0),k2=texture(uCime,pl/620.0+0.37),k3=texture(uCime,pl/4200.0+0.71);
vec2 pe=(k1.ba-0.5)*1.6+(k2.ba-0.5)*0.8+(k3.ba-0.5)*1.2;vec3 M=normalize(vec3(pe,1.0));float jour=max(dot(M,normalize(vec3(-0.45,0.65,0.55))),0.0);
col=c.rgb*vC.rgb*mix(1.0,k1.r*2.0,0.34)*mix(1.0,k2.r*2.0,0.20)*(0.62+0.52*jour)*mix(vec3(0.86,0.96,1.08),vec3(1.10,1.06,0.86),jour);
col=mix(col,uBrume,0.22+0.34*smoothstep(900.0,0.0,vW.y));}
else{float sh=ombre(vW,30.0)*nuages(vW.xz);col=alb*(vec3(0.42,0.52,0.60)+vec3(0.66,0.58,0.40)*sh)*mix(1.0,0.82,vert);col=brume(col,vW);}
o=vec4(col,a);}`

export const ROCHE_VS = `
in vec3 aPos,aNor;in vec2 aUv;in vec4 aColor;out vec3 vW,vN;out vec2 vUv;out vec4 vC;
void main(){vW=aPos;vN=aNor;vUv=aUv;vC=aColor;gl_Position=uVP*vec4(aPos,1.0);}`

export const ROCHE_FS = `
in vec3 vW,vN;in vec2 vUv;in vec4 vC;out vec4 o;uniform sampler2D uTex,uHerbe,uTerre;
vec3 facette(vec2 p){vec2 i=floor(p);float d1=9.0,d2=9.0;vec2 c1=vec2(0.0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y);vec2 h=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453);vec2 r=c+h-p;float d=dot(r,r);if(d<d1){d2=d1;d1=d;c1=h;}else if(d<d2)d2=d;}
return vec3(fract(c1*7.31)-0.5,sqrt(d2)-sqrt(d1));}
void main(){vec4 c=texture(uTex,vUv+(nz(vW.xy/90.0).rg-0.5)*0.008);float a=clamp((c.a-0.5)/max(fwidth(c.a),0.02)+0.5,0.0,1.0);if(a<=0.01)discard;
if(uPasse==1){if(c.a<0.5)discard;o=vec4(1.0);return;}
vec3 n=normalize(vN);vec3 b=pow(abs(n),vec3(4.0));b/=b.x+b.y+b.z;
vec4 x=texture(uTerre,vW.zy/120.0),y=texture(uTerre,vW.xz/120.0+0.3),z=texture(uTerre,vW.xy/120.0+0.6);
vec4 gx=texture(uTerre,vW.zy/390.0+0.1),gz=texture(uTerre,vW.xy/390.0+0.8);
float ton=b.x*x.r*gx.r*4.0+b.y*y.r*2.0+b.z*z.r*gz.r*4.0;
vec3 d=b.x*vec3(0.0,x.a-0.5,x.b-0.5)+b.y*vec3(y.b-0.5,0.0,y.a-0.5)+b.z*vec3(z.b-0.5,z.a-0.5,0.0);
d+=b.x*vec3(0.0,gx.a-0.5,gx.b-0.5)*0.8+b.z*vec3(gz.b-0.5,gz.a-0.5,0.0)*0.8;
float vert=smoothstep(0.0,0.14,c.g-c.r);
vec2 r1=vec2(vW.x+vW.z*0.7,vW.y*1.7);float f1=nz(r1/230.0).r+(nz(r1/61.0).g-0.5)*0.35,f2=nz(r1/97.0+0.4).b+(nz(r1/31.0).a-0.5)*0.3;
float fente=max(smoothstep(0.030,0.0,abs(f1-0.5)),0.7*smoothstep(0.035,0.0,abs(f2-0.55)))*(1.0-vert);
vec3 fa=facette(vec2(vW.x+vW.z*0.7,vW.y*1.3)/58.0+(nz(vW.xy/140.0).rg-0.5)*0.9);
vec3 N=normalize(n+d*2.2*(1.0-vert*0.5)+vec3(fa.x,fa.y,-fa.x*0.5)*0.95*(1.0-vert));
fente=max(fente,0.8*smoothstep(0.07,0.0,fa.z)*(1.0-vert)*smoothstep(0.35,0.6,nz(r1/170.0+0.2).g));
float strate=nz(vec2((vW.x+vW.z)/900.0,vW.y/70.0)).g;
vec3 alb=c.rgb*vC.rgb*mix(1.0,ton,0.36*(1.0-vert));
alb*=mix(1.0,0.78+0.44*strate,1.0-vert);alb*=1.0-0.27*fente;
if(vert>0.0){vec4 h=texture(uHerbe,vec2(vW.x+vW.z,vW.y)/150.0);alb*=mix(1.0,h.r*2.0,0.65*vert);}
float sh=ombre(vW,9.0)*nuages(vW.xz);
vec3 col=eclairer(alb,N,sh,0.55+0.5*smoothstep(0.0,110.0,vW.y))*1.04;
o=vec4(brume(col,vW),a);}`

export const MER_VS = `
in vec3 aPos;in vec4 aColor;out vec3 vW;out vec4 vC;
void main(){vW=aPos;vC=aColor;gl_Position=uVP*vec4(aPos,1.0);}`

export const MER_FS = `
in vec3 vW;in vec4 vC;out vec4 o;
float vague(vec2 p){return nz(p/690.0+vec2(uT*0.008,uT*0.003)).r*1.0+nz(mat2(0.8,0.6,-0.6,0.8)*p/233.0-vec2(uT*0.013,0.0)).g*0.45+nz(p/83.0+vec2(0.0,uT*0.024)).b*0.16;}
void main(){vec2 p=vW.xz;float d=distance(vW,uOeil);float e=14.0+d*0.004;float h=vague(p);
vec2 g=vec2(vague(p+vec2(e,0.0))-h,vague(p+vec2(0.0,e))-h)/e;
float calme=1.0-0.85*smoothstep(1500.0,6000.0,d);vec3 N=normalize(vec3(-g.x*55.0*calme,1.0,-g.y*55.0*calme));vec3 V=normalize(uOeil-vW);
float fr=0.03+0.97*pow(1.0-max(dot(N,V),0.0),5.0);
vec3 R=reflect(-V,N);vec3 ciel=mix(vec3(0.70,0.86,0.98),vec3(0.04,0.33,0.85),pow(clamp(R.y,0.0,1.0),0.45));
float r=length(p);vec3 eau=mix(vec3(0.03,0.62,0.66),vec3(0.015,0.25,0.62),smoothstep(3800.0,6800.0,r));
eau*=0.80+0.40*h/1.61;
vec3 c=mix(eau,ciel,clamp(fr*0.9+0.06,0.0,1.0));
c+=vec3(1.0,0.93,0.75)*pow(max(dot(R,uSoleil),0.0),220.0)*1.4;
// écume au pied de l'île
float bord=smoothstep(0.52,0.80,nz(p/170.0+vec2(uT*0.01)).g)*smoothstep(4100.0,3750.0,r);c=mix(c,vec3(0.92,0.98,1.0),bord*0.28);
float f=smoothstep(4500.0,7400.0,r);c=mix(c,uBrume,f*0.55);
o=vec4(c,1.0);}`

export const FOND_VS = CARTE_VS
export const FOND_FS = `
in vec3 vW;in vec2 vUv;in vec4 vC;out vec4 o;uniform sampler2D uTex,uHerbe;
void main(){vec2 p=vW.xz;vec4 c=texture(uTex,vUv+(nz(p/900.0).rg-0.5)*vec2(0.1,0.04));vec4 h=texture(uHerbe,p/900.0);
o=vec4(brume(c.rgb*vC.rgb*(0.82+0.36*h.r),vW),1.0);}`
