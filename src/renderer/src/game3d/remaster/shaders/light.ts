// Lumière, ombres, brume et sol vu d'au-dessus : communs aux nuanceurs des terrains refaits.

export const TETE2 = `
uniform mat4 uVP,uOmbreM;uniform vec3 uSoleil,uOeil,uBrume,uLs,uLh,uLb;uniform sampler2DShadow uOmbre;uniform sampler2D uBruit;
uniform float uT,uPix,uOmbreOn,uBrumeF;uniform int uPasse;uniform vec4 uPieds[4];
vec4 nz(vec2 p){return texture(uBruit,p);}
uniform sampler2D uMons;uniform vec4 uCase[4];
`
export const LUMIERE2 = `
float ombre(vec3 w,float biais){if(uOmbreOn<0.5)return 1.0;vec4 q=uOmbreM*vec4(w+uSoleil*biais,1.0);vec3 p=q.xyz*0.5+0.5;if(any(greaterThan(abs(q.xyz),vec3(0.999))))return 1.0;
vec2 e=vec2(0.8,0.6)*(2.4/4096.0);
return 0.40+0.15*(texture(uOmbre,p+vec3(e,0.0))+texture(uOmbre,p-vec3(e,0.0))+texture(uOmbre,p+vec3(-e.y,e.x,0.0)*1.8)+texture(uOmbre,p-vec3(-e.y,e.x,0.0)*1.8));}
float nuages(vec2 p){return 1.0-0.18*uBrumeF*smoothstep(0.52,0.78,nz(p/3400.0+vec2(uT*0.004,0.0)).r);}
vec3 eclat(vec3 N,float sh,float ao){return uLs*max(dot(N,uSoleil),0.0)*sh+mix(uLb,uLh,N.y*0.5+0.5)*ao;}
vec3 eclairer(vec3 alb,vec3 N,float sh,float ao){return alb*eclat(N,sh,ao);}
vec3 brume(vec3 c,vec3 w){float d=distance(w,uOeil);float f=1.0-exp(-max(d-1300.0,0.0)/9500.0);return mix(c,uBrume,f*0.55*uBrumeF);}
float ombreMons(vec2 p){float o=1.0;for(int i=0;i<4;i++){vec4 q=uCase[i];if(q.z<=0.0)continue;vec2 l=vec2(p.x-q.x,q.y-p.y)/q.z;if(max(abs(l.x),abs(l.y))>0.98)continue;
vec2 uv=(vec2(float(i%2),float(i/2))+l*0.5+0.5)*0.5;float e=0.006;float s=0.25*(texture(uMons,uv+vec2(e,e)).r+texture(uMons,uv-vec2(e,e)).r+texture(uMons,uv+vec2(e,-e)).r+texture(uMons,uv+vec2(-e,e)).r);
o*=1.0-s*q.w*(1.0-smoothstep(0.75,1.0,length(l)));}return o;}
float pieds(vec2 p){float o=1.0;for(int i=0;i<4;i++){vec4 q=uPieds[i];if(q.z<=0.0)continue;o*=1.0-q.w*(1.0-smoothstep(q.z*0.15,q.z*1.15,distance(p,q.xy)));}return o;}
`
/** couleur et hauteur du sol vues d'au-dessus : ce que lisent les brins et les cailloux */
export const SOL2 = `
uniform sampler2D uCarte,uHautM;uniform float uTout;
vec3 nature(vec3 c){float s=smoothstep(0.55,0.95,(c.g-max(c.r,c.b))/max(c.g,0.2)+max(c.g-0.8,0.0));return mix(c,vec3(c.r+0.16*c.g,c.g*0.80,c.b+0.05*c.g),s*0.8);}
float verdure(vec3 c){float m=max(max(c.r,c.g),max(c.b,0.16));return smoothstep(-0.02,0.13,(c.g-c.r)/m*0.55)*smoothstep(-0.16,0.02,(c.g-c.b)/m);}
vec3 albedoSol(vec2 p,out float herbe){vec3 c=textureLod(uCarte,p/3600.0+0.5,1.0).rgb;herbe=max(verdure(textureLod(uCarte,p/3600.0+0.5,2.5).rgb),uTout);return nature(c);}
float solY(vec2 p){float d=textureLod(uHautM,p/3600.0+0.5,0.0).r;return (1.0-2.0*d)*3000.0;}
`
