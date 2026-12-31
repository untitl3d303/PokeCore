// Nuanceur de la Ball refaite (sommets : ceux des {#Mon}). Tout se calcule dans le repère de la caméra.
// La place du bouton et des bandes dans l'image se lit sur les 26 textures de la ROM (même découpage partout).
export const BALL_FS = `#version 300 es
precision highp float;
in vec3 vPos,vNormal,vRestN,vRestT,vPoseT;in vec2 vUv,vUv1,vUv2;in vec4 vColor;
layout(location=0) out vec4 o;
uniform sampler2D uTex0,uTex1;uniform vec3 uUvA[3],uUvB[3];uniform mat4 uView;uniform vec4 uFlash;uniform vec3 uTint;
const vec3 LIGHT=vec3(-0.334,0.525,0.783);
float spot(vec3 r,vec3 d,float edge,float soft){return smoothstep(edge-soft,edge+soft,dot(r,d));}
void main(){
vec3 h=vec3(vUv,1.0);vec2 uv=vec2(dot(uUvA[0],h),dot(uUvB[0],h));
// uTex0 : l'image agrandie ; uTex1 : celle de la ROM, gardée dans les dégradés (l'agrandissement les mettait en paliers)
vec3 soft0=texture(uTex1,uv).rgb,hard=texture(uTex0,uv).rgb;
vec3 base=mix(soft0,hard,smoothstep(0.025,0.09,distance(soft0,hard)));vec2 at=fract(uv);
vec3 N=normalize(vNormal),V=normalize(-vPos);
// bouton : un dôme et sa gorge, relief tiré de sa place dans l'image
vec2 c=at-vec2(0.533,0.5);float r=length(c)/0.142;float button=1.0-smoothstep(0.92,1.02,r);
if(button>0.0){vec3 dp1=dFdx(vPos),dp2=dFdy(vPos);vec2 du1=dFdx(uv),du2=dFdy(uv);
vec3 p2=cross(dp2,N),p1=cross(N,dp1);vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y;
float k=max(dot(T,T),dot(B,B));
if(k>0.0){vec2 d=c/0.142;float dome=(1.0-smoothstep(0.34,0.46,r))*r*1.7;float lip=sin(clamp((r-0.5)/0.32,0.0,1.0)*6.2832)*-0.55;
vec2 s=r>0.001?d/r*(dome+lip):vec2(0.0);N=normalize(N+(T*s.x+B*s.y)*inversesqrt(k)*button);}}
float nv=clamp(dot(N,V),0.0,1.0),nl=dot(N,LIGHT),nh=max(dot(N,normalize(LIGHT+V)),0.0);
vec3 up=normalize(mat3(uView)*vec3(0.0,1.0,0.0));
// bandes : les gris sombres des bandes de l'image, mats
float hi=max(base.r,max(base.g,base.b)),lo=min(base.r,min(base.g,base.b));
float strip=max(step(0.485,at.x)*(1.0-step(0.075,abs(at.y-0.5))),1.0-step(0.045,abs(at.x-0.533)));
float matte=strip*(1.0-button)*(1.0-smoothstep(0.42,0.52,hi))*(1.0-smoothstep(0.06,0.14,hi-lo));
float gloss=1.0-0.88*matte;
// lumière douce : soleil enveloppant, ciel froid au-dessus, sol chaud dessous
float wrap=smoothstep(-0.45,0.95,nl),sky=dot(N,up)*0.5+0.5;
vec3 amb=mix(vec3(0.68,0.66,0.67),vec3(0.66,0.70,0.80),smoothstep(0.1,0.9,sky));
vec3 color=base*(amb*0.93+vec3(0.40,0.38,0.34)*wrap);
// les couleurs gardent leur force dans l'ombre
color=mix(color,color*base*1.25,(1.0-wrap)*0.35*smoothstep(0.08,0.3,hi-lo));
// reflet du décor : ciel en haut, horizon clair, sol sombre
vec3 R=reflect(-V,N);float ry=dot(R,up);
vec3 env=mix(vec3(0.20,0.16,0.12),vec3(0.46,0.38,0.28),smoothstep(-0.7,-0.05,ry));
env=mix(env,vec3(1.0,0.99,0.97),smoothstep(-0.06,0.1,ry));
env=mix(env,vec3(0.56,0.70,0.95),smoothstep(0.12,0.75,ry));
float fres=0.045+0.6*pow(1.0-nv,4.0);
color=mix(color,env,fres*gloss);
// reflets nets : la grande fenêtre en haut à gauche, son petit éclat, et un rappel en bas à droite
float window=spot(R,normalize(vec3(-0.50,0.62,0.60)),0.952,0.038);
float dot2=spot(R,normalize(vec3(-0.22,0.40,0.89)),0.992,0.005);
float back=spot(R,normalize(vec3(0.72,-0.30,0.62)),0.955,0.04);
float soft=pow(nh,18.0)*0.16;
color=mix(color,vec3(1.0),clamp((window*(0.34+0.3*smoothstep(0.93,0.99,dot(R,normalize(vec3(-0.56,0.70,0.45)))))+dot2*0.62)*gloss,0.0,1.0));
color+=vec3(1.0,0.97,0.92)*(soft*(0.3+0.7*gloss)+back*0.14*gloss);
color+=vec3(1.0)*pow(nh,160.0)*0.9*button;
// liseré clair sur le bord
color+=pow(1.0-nv,3.0)*mix(vec3(0.20,0.18,0.15),vec3(0.55,0.68,1.0)*0.34,sky)*(1.0-0.6*matte);
color*=uTint;
o=vec4(mix(clamp(color,0.0,1.0),uFlash.rgb,uFlash.a),1.0);}
`
