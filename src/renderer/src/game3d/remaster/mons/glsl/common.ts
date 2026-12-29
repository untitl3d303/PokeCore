// Fonctions communes des matières : bruits, écailles, roche, plumes, gouttes.
export const COMMUN = `
// nervures d'aile d'insecte : éventail depuis l'attache, qui se dédouble, coupé de petites traverses
vec4 nervures(vec2 q,float fl){float r=length(q),a=atan(q.y,q.x),n=0.0,k=0.0,id=0.0,pr=0.0;for(int j=0;j<2;j++){float K=j==0?4.0:8.0,u=a*K+0.5+0.35*sin(r*5.0+float(j)*2.0),i=floor(u),h=fract(sin(i*12.99+float(j)*7.1)*43758.5);
float larg=max(r,0.04)/K,de=(0.5-abs(fract(u)-0.5))*larg,ep=(j==0?0.0052:0.0030)*mix(1.25,0.65,smoothstep(0.0,1.0,r));float on=j==0?1.0:smoothstep(0.30,0.36,r+h*0.12);n=max(n,on*smoothstep(ep+fl,ep*0.4,de)*(j==0?1.0:0.75));
if(j==1){float v=r*(9.0+5.0*h)+h*7.0+0.35*(fract(u)-0.5)*(h-0.5),c=floor(v),dt=(0.5-abs(fract(v)-0.5))/(9.0+5.0*h);n=max(n,smoothstep(0.12,0.2,r)*smoothstep(0.0022+fl,0.0008,dt)*0.6);id=fract(sin(i*37.7+c*91.3)*24634.6);k=min(de,dt);}}return vec4(n*smoothstep(0.015,0.09,r),id,k,r);}
#define VIO(a,b) mix(b,a,smoothstep(-0.03,0.02,uSkin.r-uSkin.g))
vec3 FT(vec3 q){return vec3(0.36*q.x+0.48*q.y-0.8*q.z,-0.8*q.x+0.6*q.y,0.48*q.x+0.64*q.y+0.6*q.z);}
vec3 FT2(vec3 q){return vec3(0.6*q.x+0.8*q.z,0.64*q.x+0.6*q.y-0.48*q.z,-0.48*q.x+0.8*q.y+0.36*q.z);}
vec3 FTi(vec3 q){return vec3(0.36*q.x-0.8*q.y+0.48*q.z,0.48*q.x+0.6*q.y+0.64*q.z,-0.8*q.x+0.6*q.z);}
vec3 FTi2(vec3 q){return vec3(0.6*q.x+0.64*q.y-0.48*q.z,0.6*q.y+0.8*q.z,0.8*q.x-0.48*q.y+0.36*q.z);}

in vec3 vRest;in float vThin,vNuV;in vec3 vWorldL;
uniform vec3 uSkin,uTaille;uniform float uPoil,uFourrure,uPlume,uCarte,uEssai,uBec,uPatte;uniform vec3 uBecB,uBecD;uniform highp sampler2D uMasqueO;uniform float uPlein,uFeuilles,uMaille,uEchF,uPres;uniform float uPeauN,uTissu,uPapil,uObjet,uJoyau,uBois;uniform float uDoux,uEch,uFiltre,uRoche,uTrait,uNoir,uAnneau,uEau,uGoutte,uMetal,uChitine,uPlante,uSpectre,uGelee,uCristal,uT,uCalque,uGris,uGlace,uAile,uGom,uVert,uGrise,uCotT,uEco;uniform vec4 uAileR;uniform vec4 uNerv[8];uniform vec4 uFeu;uniform vec3 uNu;uniform highp sampler3D uPoils;uniform highp sampler2D uZ;uniform highp sampler2DShadow uShadow;uniform vec4 uProjInv;uniform vec2 uEcran;uniform vec3 uPlans;
uniform highp sampler3D uHA,uHC;
vec3 hash3(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
// bulles prises dans la gelée : le rayon traverse la matière, chaque bulle a un bord clair et un éclat
vec2 bulles(vec3 o,vec3 d,float loin,float taille,float fl){vec2 r=vec2(0);vec3 der=vec3(1e5);for(int i=0;i<9;i++){vec3 id=floor(o+d*(float(i)+0.5)/9.0*loin);if(id==der)continue;der=id;vec3 h=hash3(id+7.0);if(h.x>0.20)continue;
vec3 c=id+0.5+(hash3(id+31.0)-0.5)*0.55;float ra=taille*(0.22+0.78*h.y*h.y*h.y),t=dot(c-o,d);if(t<ra*0.6)continue;vec3 e=c-o-d*t;float q=length(e)/ra,f=fl/ra,at=exp(-t*1.5/loin)*smoothstep(0.8,0.2,f*0.5);if(q>1.0+f)continue;
r.x+=at*(smoothstep(0.45,0.97,q)*smoothstep(1.0+f,1.0-f,q)*0.55+smoothstep(0.32+f,0.05,length(e/ra+vec3(0.25,-0.45,0.2)))*1.3);r.y+=at*smoothstep(1.0,0.5,q)*0.35;}return r;}
float hash1(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// bruit doux et sa pente
vec4 bruit(vec3 x){vec3 i=floor(x),w=x-i,u=w*w*w*(w*(w*6.0-15.0)+10.0),du=30.0*w*w*(w*(w-2.0)+1.0);
ivec3 I=ivec3(i);vec4 A=texelFetch(uHA,I&63,0),B=texelFetch(uHA,(I+ivec3(0,0,1))&63,0);float a=A.x,b=A.y,c=A.z,d=A.w,e=B.x,f=B.y,g=B.z,h=B.w;
float k0=a,k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+g,k6=a-b-e+f,k7=-a+b+c-d+e-f-g+h;
return vec4(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));}
// écailles : cellules autour de points tirés au sort dans la pose de repos ; rend hauteur, pente, numéro
// FL : largeur d'un pixel comptée en écailles ; les fentes ne sont jamais plus fines
float FL=0.0;
void ecailles(vec3 p,out float h,out vec3 g,out float id,out float creux){
vec3 i=floor(p);float d1=9.0,d2=9.0;vec3 r1=vec3(0),r2=vec3(0),n1=vec3(0);
for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 c=i+vec3(x,y,z);vec3 r=p-c-0.5-(hash3(c)-0.5)*0.42;float d=dot(r,r);
if(d<d1){d2=d1;r2=r1;d1=d;r1=r;n1=c;}else if(d<d2){d2=d;r2=r;}}
// distance au bord entre les deux cellules les plus proches
vec3 m=r1-r2;float len=max(length(m),1e-4);float bord=(d2-d1)/(2.0*len);vec3 gb=-(r2-r1)/len*-1.0;
gb=(r2-r1)/len; // la distance au bord grandit vers le centre
float la=0.34+FL*0.6,fa=1.0/(1.0+FL*3.5),s=clamp(bord/la,0.0,1.0),u=1.0-s;h=1.0-u*u*u;g=(3.0*u*u/la)*gb*fa*smoothstep(-0.001,FL*0.7,bord);float k=mix(1.0,smoothstep(0.0,0.2+FL*0.7,bord),fa);
// chaque écaille monte vers son bord bas-arrière, comme des tuiles
vec3 pente=normalize(vec3(0.0,-0.75,-0.65));float tuile=0.6;h+=tuile*dot(r1,pente);g+=tuile*pente;
id=hash1(n1+7.0);creux=1.0-k;}

// numéro de la grosse écaille où tombe un point
float amas(vec3 p){vec3 i=floor(p),m=vec3(0);float d1=9.0;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 c=i+vec3(x,y,z);vec3 r=p-c-0.5-(hash3(c+17.0)-0.5)*0.6;float d=dot(r,r);if(d<d1){d1=d;m=c;}}return hash1(m+3.0);}
// écailles arrondies à une seule taille, la même à toute distance ; de près, de plus petites se devinent dans chacune
void ecDeux(vec3 q,float e,float pas,out float h,out vec3 g,out float id,out float creux){
float ef=e*1.0,px=pas*ef,v=smoothstep(0.80,0.24,px),vt=smoothstep(1.7,0.5,px),loin=1.0+0.7*smoothstep(0.12,0.45,px);
FL=max(0.0,px-0.06)*uFiltre;ecailles(q*ef,h,g,id,creux);FL=0.0;
g*=v*mix(1.0,0.75,smoothstep(0.15,0.5,px));float c0=creux;creux=min(1.0,creux*loin)*v;id=0.5+(id-0.5)*loin*vt;
float px2=px*2.3,v2=smoothstep(0.34,0.12,px2)*0.45;if(v2>0.002){float h2,i2,c2;vec3 g2;FL=px2*uFiltre;ecailles(q*ef*2.3+4.0,h2,g2,i2,c2);FL=0.0;float d=v2*(1.0-smoothstep(0.0,0.5,c0));g+=g2*0.8*d;creux=max(creux,c2*0.6*d);id+=(i2-0.5)*0.6*d;}}
// roche cassée : chaque cellule est une facette penchée au hasard ; pente, distance à l'arête, numéro
void cassure(vec3 p,float fl,out vec3 g,out float bord,out float id){vec3 i=floor(p);float d1=9.0,d2=9.0;vec3 r1=vec3(0),r2=vec3(0),n1=vec3(0),n2=vec3(0);
for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 c=i+vec3(x,y,z);vec3 r=p-c-0.5-(hash3(c)-0.5)*0.85;float d=dot(r,r);if(d<d1){d2=d1;r2=r1;n2=n1;d1=d;r1=r;n1=c;}else if(d<d2){d2=d;r2=r;n2=c;}}
bord=(d2-d1)/(2.0*max(length(r1-r2),1e-4));vec3 a=hash3(n1+3.0)-0.5,b=hash3(n2+3.0)-0.5;g=mix((a+b)*0.5,a,smoothstep(0.0,0.05+fl,bord));id=hash1(n1+11.0);}
const mat3 TOUR=mat3(0.00,0.80,0.60,-0.80,0.36,-0.48,-0.60,-0.48,0.64);
vec4 grain(vec3 p){vec4 a=bruit(TOUR*p),b=bruit(TOUR*TOUR*p*1.9+5.0);a.yzw=a.yzw*TOUR;b.yzw=b.yzw*(TOUR*TOUR)*1.9;return a*0.6+b*0.4;}
// plumes couchées les unes sur les autres : la plus en amont passe dessus ; place dans la plume (travers, long), numéro, ombre de celle du dessus
bool plumes(vec3 p,vec3 n,vec3 d,out vec2 q,out float id,out float omb,out vec3 lg,out vec3 tr){lg=normalize(d-n*dot(n,d)+1e-4);tr=cross(n,lg);float L=2.0,W=0.78,top=-1.0;q=vec2(0);id=0.0;omb=0.0;vec3 c0=floor(p-lg*L*0.5);
for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 c=c0+vec3(x,y,z),h=hash3(c);vec3 r=p-c-0.5-(h-0.5)*0.55;if(abs(dot(r,n))>0.85)continue;
float v=dot(r,lg)/L,u=dot(r,tr)/W;u+=(h.x-0.5)*0.35*v;if(v<0.0||v>1.35||abs(u)>1.1)continue;
float bout=max(v-0.5,0.0)/0.5,larg=smoothstep(0.0,0.3,v)*sqrt(max(1.0-bout*bout,0.0));
if(v<=1.0&&abs(u)<larg){if(v>top){top=v;q=vec2(u/max(larg,0.05),v);id=h.y;}}
else omb=max(omb,smoothstep(1.32,1.0,v+max(abs(u)-0.5,0.0)*0.5)*step(0.6,v));}
return top>=0.0;}
float nuage(vec3 p){return bruit(TOUR*p).x*0.55+bruit(TOUR*TOUR*p*2.1).x*0.3+bruit(p*4.3).x*0.15;}
float zVue(float d){return 2.0*uPlans.x*uPlans.y/(uPlans.y+uPlans.x-(2.0*d-1.0)*(uPlans.y-uPlans.x));}
// : voisins plus proches de la caméra, lus dans la profondeur déjà calculée pour le contour
float creuxEcran(vec3 P,vec3 N,float rayon,int n){float s=0.0;float a0=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
float px=rayon*uProjInv.y/-P.z*0.5*uEcran.y;
for(int i=0;i<n;i++){float a=a0+float(i)*2.39996,r=sqrt((float(i)+0.5)/float(n))*px;vec2 q=gl_FragCoord.xy+r*vec2(cos(a),sin(a));vec2 uv=q/uEcran;
float z=-zVue(textureLod(uZ,uv,0.0).r);vec3 Q=vec3((uv*2.0-1.0)/uProjInv.xy*-z,z);vec3 d=Q-P;float l=length(d);
s+=max(dot(N,d)/max(l,1e-3)-0.12,0.0)*smoothstep(1.0,0.35,l/(rayon*1.6));}
return clamp(1.0-s*1.9/float(n),0.0,1.0);}
float ombrePortee(vec3 L,float nl){int nb=uPoil>0.0?4:uCarte>0.5?10:12;float loin=uCarte>0.5?0.020:uPapil>0.5?0.012:0.0,fl=uCarte>0.5?0.0060:0.0022;if(any(greaterThan(abs(L),vec3(1.0))))return 1.0;vec3 q=L*0.5+0.5;float s=0.0;float a0=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
for(int i=0;i<nb;i++){float a=a0+float(i)*2.39996,r=sqrt((float(i)+0.5)/float(nb))*fl;s+=textureLod(uShadow,vec3(q.xy+r*vec2(cos(a),sin(a)),q.z-0.004-0.006*(1.0-nl)-loin),0.0);}
s/=float(nb);return uCarte>0.5?smoothstep(0.15,0.9,s):s;}
`

/** goutte d'eau posée : pente (xyz) et présence (w) ; une seule goutte possible par case */
export const GOUTTES = `
/* rayure droite et courte, une par case au plus */
float rayure(vec3 q,float part,float fl){vec3 c=floor(q),h=hash3(c+71.0);if(h.x>part)return 0.0;vec3 h2=hash3(c+23.0),d=q-c-(0.35+0.3*h2);vec3 di=normalize(hash3(c+5.0)-0.5+1e-3);float l=length(d);float ep=0.006+0.010*h.y;
return smoothstep(max(ep,fl)*1.6,0.0,abs(dot(d,di)))*smoothstep(0.42,0.15,l)*min(1.0,ep*1.6/max(fl,1e-5))*(0.4+0.6*h.z);}

// lit la texture en doux, efface les traits noirs fins (couleur d'à côté) ; rend la couleur, le trait (0 à 1) et sa pente dans l'image
uniform float uGriffe;uniform sampler2D uCuit0,uCuit1,uCuit2;float gCl=0.0,gBa=0.0;
vec3 gomme(vec2 uv,out float trait,out vec2 pente){vec4 a=texture(uCuit0,uv),b=texture(uCuit1,uv);trait=a.a;pente=b.xy;gCl=b.z;gBa=b.w;return a.rgb;}
vec4 goutte(vec3 q,float part,float fl){vec3 c=floor(q),h=hash3(c+17.0);if(h.x>part)return vec4(0.0);vec3 h2=hash3(c+53.0);float r=mix(0.14,0.30,h.y*h.y);vec3 d=fract(q)-(0.33+0.34*h2);float l=length(d)/r;
float bord=smoothstep(1.0,1.0-max(fl/r,0.12),l);return vec4(-d/r*(0.35+0.65*l)*bord,bord);}
`
