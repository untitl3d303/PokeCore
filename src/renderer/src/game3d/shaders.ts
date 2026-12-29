// Sources des shaders fixes : sommets des {#Mon}, ombre, contour, fond, décor, lueur.

export const MON_ATTRIBUTES = ['aPos', 'aNormal', 'aTangent', 'aUv', 'aColor', 'aBones', 'aWeights', 'aUv1', 'aUv2']

const SKIN = `#version 300 es
precision highp float;
in vec3 aPos,aNormal,aTangent;in vec2 aUv,aUv1,aUv2;in vec4 aColor,aBones,aWeights;uniform vec4 uBones[96];uniform mat4 uModel;
void skin(out vec3 p,out vec3 n,out vec3 t){p=vec3(0.0);n=vec3(0.0);t=vec3(0.0);
for(int i=0;i<4;i++){float w=aWeights[i];if(w<=0.0)continue;int b=int(aBones[i])*3;vec4 a=uBones[b],c=uBones[b+1],d=uBones[b+2];
p+=w*vec3(dot(a,vec4(aPos,1.0)),dot(c,vec4(aPos,1.0)),dot(d,vec4(aPos,1.0)));
n+=w*vec3(dot(a.xyz,aNormal),dot(c.xyz,aNormal),dot(d.xyz,aNormal));t+=w*vec3(dot(a.xyz,aTangent),dot(c.xyz,aTangent),dot(d.xyz,aTangent));}}
`

export const MON_VS = SKIN + `uniform mat4 uView,uProj;
out vec3 vPos,vNormal,vRestN,vRestT,vPoseT;out vec2 vUv,vUv1,vUv2;out vec4 vColor;
void main(){vec3 p,n,t;skin(p,n,t);mat4 mv=uView*uModel;vec4 q=mv*vec4(p,1.0);vPos=q.xyz;vNormal=normalize(mat3(mv)*n);vPoseT=mat3(mv)*t;
vRestN=aNormal;vRestT=aTangent;vUv=aUv;vUv1=aUv1;vUv2=aUv2;vColor=aColor;gl_Position=uProj*q;}
`

/** vue de dessus, pour l'ombre au sol */
export const SHADOW_VS = SKIN + `uniform vec3 uCentre;uniform float uHalf;
void main(){vec3 p,n,t;skin(p,n,t);vec3 w=(uModel*vec4(p,1.0)).xyz;gl_Position=vec4((w.x-uCentre.x)/uHalf,-(w.z-uCentre.z)/uHalf,0.0,1.0);}
`
export const WHITE_FS = `#version 300 es
precision mediump float;out vec4 o;void main(){o=vec4(1.0);}`

export const GROUND_VS = `#version 300 es
in vec2 aPos;uniform mat4 uViewProj;uniform vec3 uCentre;uniform float uHalf,uY;uniform vec4 uCell;out vec2 vUv;out vec2 vLocal;
void main(){vec3 w=vec3(uCentre.x+aPos.x*uHalf,uY,uCentre.z-aPos.y*uHalf);vLocal=aPos;vUv=uCell.xy+(aPos*0.5+0.5)*uCell.zw;gl_Position=uViewProj*vec4(w,1.0);}`
export const GROUND_FS = `#version 300 es
precision highp float;in vec2 vUv,vLocal;out vec4 o;uniform sampler2D uTex;uniform float uBlur,uStrength;uniform int uTaps;
void main(){float s=0.0;for(int i=0;i<uTaps;i++){float r=sqrt((float(i)+0.5)/float(uTaps)),a=float(i)*2.39996;s+=texture(uTex,vUv+r*uBlur*vec2(cos(a),sin(a))).r;}
o=vec4(0.0,0.0,0.0,s/float(uTaps)*uStrength*(1.0-smoothstep(0.75,1.0,length(vLocal))));}`

export const QUAD_VS = `#version 300 es
in vec2 aPos;out vec2 vUv;void main(){vUv=aPos*0.5+0.5;gl_Position=vec4(aPos,0.0,1.0);}`

export const BACKGROUND_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform vec3 uTop,uBottom;
void main(){vec3 c=mix(uBottom,uTop,smoothstep(0.0,1.0,vUv.y));c*=1.0-0.35*smoothstep(0.35,0.95,distance(vUv,vec2(0.5,0.55)));
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;o=vec4(c,1.0);}`

export const DECOR_VS = `#version 300 es
in vec3 aPos;in vec2 aUv;in vec4 aColor;uniform mat4 uViewProj;uniform vec3 uOffset;uniform vec2 uScroll;out vec2 vUv;out vec4 vColor;
void main(){vUv=aUv+uScroll;vColor=aColor;gl_Position=uViewProj*vec4(aPos+uOffset,1.0);}`
export const DECOR_FS = `#version 300 es
precision highp float;in vec2 vUv;in vec4 vColor;out vec4 o;uniform sampler2D uTex;uniform int uTextured,uCutout,uColored;
void main(){vec4 c=uTextured==1?texture(uTex,vUv):vec4(1.0);if(uColored==1)c*=vColor;if(uCutout==1&&c.a<0.5)discard;o=c;}`

export const HALO_VS = `#version 300 es
in vec2 aPos;uniform mat4 uProj;uniform vec3 uCentre;uniform float uRadius;out vec2 vUv;void main(){vUv=aPos;gl_Position=uProj*vec4(uCentre+vec3(aPos*uRadius,0.0),1.0);}`
export const HALO_FS = `#version 300 es
precision mediump float;in vec2 vUv;out vec4 o;uniform vec3 uColor;uniform float uStrength;
void main(){float a=pow(max(1.0-length(vUv),0.0),2.2)*uStrength;o=vec4(uColor*a,a*0.3);}`

/** dernière passe : image de la scène, plus un contour là où un {#Mon} passe nettement devant */
export const COMPOSE_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uColor,uDepth,uMask;uniform vec2 uTexel;uniform float uNear,uFar,uRadius,uLine,uThreshold,uBurn;
float depthAt(vec2 uv){float d=texture(uDepth,uv).r;return 2.0*uNear*uFar/(uFar+uNear-(2.0*d-1.0)*(uFar-uNear));}
void main(){vec3 c=texture(uColor,vUv).rgb;
if(uLine>0.0){float z=depthAt(vUv),hit=0.0;
for(int i=0;i<8;i++){float a=float(i)*0.785398;vec2 d=vec2(cos(a),sin(a))*uTexel*uRadius;
for(int k=1;k<=2;k++){vec2 q=vUv+d*(float(k)*0.5);if(texture(uMask,q).r<0.5)continue;float zq=depthAt(q),jump=z-zq,inside=abs(depthAt(q+d*0.5)-zq);
if(jump>uThreshold&&jump>inside*2.5+uThreshold*0.5){hit+=0.5;break;}}}
c=mix(c,c*vec3(0.2,0.17,0.2),clamp(hit*0.55,0.0,1.0)*uLine*(1.0-uBurn*smoothstep(0.72,0.95,min(c.r,min(c.g,c.b)))));}
o=vec4(c,1.0);}`
