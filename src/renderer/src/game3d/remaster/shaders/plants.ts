// Brins, feuilles, palmes et cailloux.

export const BRIN_VS = `
in vec3 aBrin;in vec4 aInst;out vec3 vW;out vec3 vC;out float vH;out float vCote;
uniform int uMode;uniform float uHaut,uDens;uniform vec3 uVert,uDroite;
float h1(float a){return fract(sin(a)*43758.5453);}
void main(){float k=aBrin.z,s=aInst.w*97.13+k*7.31;
float r1=h1(s+1.0),r2=h1(s+2.0),r3=h1(s+3.0),r4=h1(s+4.0),r5=h1(s+5.0);
float ech=uMode==0?aInst.z:1.0;float an=r1*6.2832,ray=sqrt(r2)*(uMode==0?9.0:12.0)*ech;
vec2 p=aInst.xy+vec2(cos(an),sin(an))*ray;float herbe;vec3 col;
col=albedoSol(p,herbe);
float H;if(uMode==0){float touffe=nz(p/230.0).a;H=uHaut*ech*(0.45+1.0*r3)*(0.30+1.5*smoothstep(0.35,0.85,touffe))*smoothstep(0.45,0.90,herbe);}
else H=aInst.z*(0.45+0.75*r3);
float pres=1.0;for(int i=0;i<4;i++){vec4 q=uPieds[i];if(q.z>0.0)pres=min(pres,smoothstep(q.z*0.4,q.z*1.5,distance(p,q.xy)));}
H*=mix(0.34,1.0,pres);
if(h1(s+9.0)>uDens)H=0.0;
// profondeur du contour : seuls les brins proches des {#Mon} comptent
if(uPasse==2){float loin=1e9;for(int i=0;i<4;i++){vec4 q=uPieds[i];if(q.z>0.0)loin=min(loin,distance(p,q.xy)-q.z*5.0);}if(loin>120.0)H=0.0;}
float d=distance(vec3(p.x,0.0,p.y),uOeil);
if(uMode==0){float hors=nz(p/61.0).g;if(herbe<0.55||hors<0.30&&r4<0.7)H=0.0;H*=1.0-smoothstep(1450.0,1750.0,length(p));}
float loinF=smoothstep(450.0,1300.0,d);H*=1.0-0.45*loinF;
float t=aBrin.y;float a2=r4*6.2832;vec3 penche=vec3(cos(a2),0.0,sin(a2));
vec3 cote=normalize(mix(vec3(-penche.z,0.0,penche.x),uDroite,0.7));
float larg=(uMode==0?1.25:2.1)*ech*(0.7+0.6*r5);larg=max(larg,d*uPix*1.5);
float courbe=0.25+0.75*r5;float vent=sin(uT*1.7+p.x*0.019+p.y*0.013+r2*2.0)*0.09+sin(uT*0.6+p.x*0.004)*0.10;
vec3 w=vec3(p.x,-0.5,p.y)+penche*(t*t*H*courbe*0.85)+vec3(1.0,0.0,0.35)*(vent*H*t*t)+vec3(0.0,H*t*(1.0-0.30*t*courbe),0.0)+cote*larg*aBrin.x*(1.0-t*t*mix(0.80,0.50,loinF));
vec3 base=uMode==0?col:mix(uVert,col*vec3(0.95,1.02,0.9),0.35*herbe);
base*=1.0+(nz(p/330.0).r-0.5)*0.30;
base*=mix(vec3(0.90,0.98,0.86),vec3(1.20,1.08,0.66),r2*r2);
base*=mix(vec3(1.0),vec3(1.14,1.03,0.72),smoothstep(0.50,0.80,nz(p/240.0).a)*0.8);
vC=mix(base,col,0.75*loinF);vH=mix(t,0.55,loinF);vCote=aBrin.x*(1.0-loinF);vW=w;gl_Position=H<0.6?vec4(2.0,2.0,2.0,1.0):uVP*vec4(w,1.0);}`

export const BRIN_FS = `
in vec3 vW;in vec3 vC;in float vH;in float vCote;out vec4 o;
void main(){if(uPasse==1){o=vec4(1.0);return;}
if(uPasse==2){o=vec4(0.0);return;}
float sh=ombre(vW,8.0)*nuages(vW.xz);
vec3 alb=vC*mix(0.70,1.20,vH)*(1.06-0.10*abs(vCote));
vec3 c=eclairer(alb,normalize(vec3(0.25*vCote,1.0,0.25)),sh,mix(0.62,1.12,vH));
// lumière qui traverse le bout des brins à contre-jour
c+=vC*vec3(0.9,1.0,0.35)*vH*vH*0.14*sh;
c*=mix(1.0,pieds(vW.xz),1.0-vH*0.5)*ombreMons(vW.xz);
o=vec4(brume(c,vW),1.0);}`

export const FEUILLE_VS = `
in vec3 aF;in vec4 aPos,aFace,aCol;out vec3 vW,vN,vC;out vec3 vF;
void main(){vec3 n=normalize(aFace.xyz);float tir=aFace.w,sorte=aCol.w;
vec3 u=normalize(cross(n,vec3(0.0,1.0,0.013))),v=cross(u,n);float an=tir*6.2832;
vec3 lg=cos(an)*u+sin(an)*v;if(sorte<0.5)lg=normalize(lg+vec3(0.0,-0.55,0.0));
if(sorte>1.5){lg=normalize(aFace.xyz);n=normalize(vec3(-aPos.x,0.0,-aPos.z)+(vec3(tir,fract(tir*7.0),fract(tir*13.0))-0.5)*0.9);}
lg=normalize(lg-n*dot(lg,n));vec3 la=cross(lg,n);
float T=aPos.w;vec3 q=aF;if(sorte>1.5){q.x*=0.30;q.z+=0.30;}else if(sorte>0.5){q.x*=0.95;q.z+=0.55;q*=0.85;}
vec3 w=aPos.xyz+(la*q.x+n*q.y+lg*q.z)*T;
float vent=sin(uT*1.4+aPos.x*0.011+aPos.z*0.009+tir*6.0);w+=vec3(0.9,0.25,0.3)*vent*T*0.07*(q.z+0.5);
vW=w;vF=vec3(aF.xz,sorte);vN=normalize(n-la*sign(aF.x)*0.45+vec3(0.0,0.35,0.0));vC=aCol.rgb;gl_Position=uVP*vec4(w,1.0);}`

export const FEUILLE_FS = `
in vec3 vW,vN,vC;in vec3 vF;out vec4 o;
void main(){if(uPasse==1){o=vec4(1.0);return;}
vec3 N=normalize(vN);float sh=ombre(vW,26.0)*nuages(vW.xz);vec3 c;
if(vF.z>0.5&&vF.z<1.5){c=vC*(0.62+0.42*sh)*mix(0.82,1.06,smoothstep(-0.4,0.3,vF.y));}
else{float nerv=smoothstep(0.050,0.0,abs(vF.x))+0.5*smoothstep(0.10,0.0,abs(fract(vF.y*5.0-abs(vF.x)*4.0)-0.5))*step(abs(vF.x),0.2);
vec3 alb=vC*(1.0+0.16*nerv)*(0.90+0.25*(vF.y+0.5));
float d=max((dot(N,uSoleil)+0.7)/1.7,0.0);
c=alb*(vec3(0.34,0.44,0.52)*(0.75+0.35*N.y)+vec3(1.0,0.90,0.62)*0.92*d*sh);
c+=vC*vec3(0.75,0.95,0.25)*pow(max(dot(normalize(vW-uOeil),uSoleil),0.0),2.0)*0.30*sh;}
o=vec4(brume(c,vW),1.0);}`

/** géométrie de la ROM animée par ses os (palmiers) */
export const PALME_VS = `
in vec3 aPos,aNormal,aTangent;in vec2 aUv;in vec4 aColor,aBones,aWeights;uniform vec4 uBones[96];
out vec3 vW,vN;out vec2 vUv;out vec4 vC;
void main(){vec3 p=vec3(0.0),n=vec3(0.0);for(int i=0;i<4;i++){float w=aWeights[i];if(w<=0.0)continue;int b=int(aBones[i])*3;vec4 q=vec4(aPos,1.0);
p+=w*vec3(dot(uBones[b],q),dot(uBones[b+1],q),dot(uBones[b+2],q));n+=w*vec3(dot(uBones[b].xyz,aNormal),dot(uBones[b+1].xyz,aNormal),dot(uBones[b+2].xyz,aNormal));}
vW=p;vN=n;vUv=aUv;vC=aColor;gl_Position=uVP*vec4(p,1.0);}`

export const PALME_FS = `
in vec3 vW,vN;in vec2 vUv;in vec4 vC;out vec4 o;uniform sampler2D uTex;
void main(){float cote=abs(vUv.x-0.25);float f=vUv.y*46.0-cote*80.0;float vis=smoothstep(0.55,0.2,fwidth(f));float fo=fract(f);
vec4 c=texture(uTex,vUv+(nz(vUv*vec2(3.0,2.0)).rg-0.5)*0.014);
// entre deux folioles le bord est entaillé
if(vUv.x<0.5&&c.g>c.r)c.a-=vis*smoothstep(0.045,0.15,cote)*smoothstep(0.26,0.5,abs(fo-0.5))*0.9;
float a=clamp((c.a-0.5)/max(fwidth(c.a),0.02)+0.5,0.0,1.0);if(a<=0.01)discard;
if(uPasse==1){if(c.a<0.5)discard;o=vec4(1.0);return;}
float vert=smoothstep(0.02,0.14,c.g-c.r);vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
float sh=ombre(vW,22.0)*nuages(vW.xz);vec3 col;
if(vert>0.5){
float fente=smoothstep(0.22,0.0,abs(fo-0.5)-0.28)*vis;float bom=sin(fo*3.14159)*vis;
vec3 alb=c.rgb*vC.rgb*(1.0-0.30*fente+0.16*(bom-0.6)*vis)*(1.0+(nz(vUv*vec2(9.0,3.0)).r-0.5)*0.30);
float d=max((dot(N,uSoleil)+0.5)/1.5,0.0);
col=alb*(vec3(0.36,0.46,0.56)+vec3(1.0,0.90,0.60)*0.85*d*sh);
col+=alb*vec3(0.8,0.9,0.2)*pow(max(dot(normalize(vW-uOeil),uSoleil),0.0),2.0)*0.45*sh;}
else{float an=atan(N.x,N.z);float an2=vUv.x;
float anneau=vW.y/17.0+(nz(vec2(an*0.7,vW.y/120.0)).r-0.5)*1.6;float fa=fract(anneau);float vis=smoothstep(0.7,0.25,fwidth(anneau));
float fibre=nz(vec2(an2*14.0,vW.y/230.0)).g;
vec3 alb=c.rgb*vC.rgb*(1.0+vis*(smoothstep(0.0,0.45,fa)*0.34-0.24))*(0.72+0.56*fibre);
vec3 M=normalize(N+vec3(0.0,(fa-0.55)*1.1*vis,0.0));
col=eclairer(alb,M,sh,0.9);}
o=vec4(brume(col,vW),a);}`

export const CAILLOU_VS = `
in vec3 aPos;in vec4 aInst;out vec3 vW,vN,vC;
void main(){float s=aInst.w*311.7;float herbe;vec3 col=albedoSol(aInst.xy,herbe);
float T=aInst.z;T=T*T*T*2.7*(aInst.w>0.975?2.3:1.0);
vec3 q=aPos;q*=1.0+(fract(sin(dot(aPos,vec3(12.9,78.2,37.7))+s)*43758.5)-0.5)*0.55;
float an=aInst.w*40.0;mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an));q.xz=R*(q.xz*vec2(1.0,0.72));
vec3 w=vec3(aInst.x,0.0,aInst.y)+q*vec3(T,T*0.55,T);
vec3 n=aPos;n.xz=R*n.xz;vN=normalize(n*vec3(1.0,1.6,1.0));vW=w;
vec3 gris=vec3(dot(col,vec3(0.4,0.45,0.15)));vC=mix(col,gris*vec3(1.12,1.02,0.92),0.3+0.5*fract(s))*(0.85+0.4*fract(s*3.0));
gl_Position=herbe>0.30||nz(aInst.xy/140.0).r<0.45?vec4(2.0,2.0,2.0,1.0):uVP*vec4(w,1.0);}`

export const CAILLOU_FS = `
in vec3 vW,vN,vC;out vec4 o;
void main(){if(uPasse==1){o=vec4(1.0);return;}
vec3 N=normalize(vN);float g=nz(vW.xz/19.0+vW.y/23.0).r;
vec3 c=eclairer(vC*(0.8+0.4*g),N,ombre(vW,5.0)*nuages(vW.xz),0.45+0.55*smoothstep(-0.5,0.8,N.y))*pieds(vW.xz);
o=vec4(brume(c,vW),1.0);}`
