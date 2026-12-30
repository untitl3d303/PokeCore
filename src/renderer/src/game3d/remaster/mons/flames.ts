import { smooth } from './noiseTables'
import { lieu, prog } from './sharpen'

type GL = WebGL2RenderingContext
import type { FrameInput as Frame } from '../../renderer'
/** semis de poils répété dans les trois sens : distance au poil, puis trois nombres au hasard */
export function* semis(gl: GL): Generator<void, WebGLTexture> {
  let since = performance.now()
  const n = 80, c = 16, s = n / c, pts = new Float32Array(c ** 3 * 6)
  let g = 12345
  const al = (): number => ((g = (g * 1103515245 + 12345) & 0x7fffffff) >>> 8) / 0x7fffff
  for (let i = 0; i < pts.length; i++) pts[i] = al()
  const d = new Uint8Array(n ** 3 * 4)
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const X = (x + 0.5) / s, Y = (y + 0.5) / s, Z = (z + 0.5) / s, a = X | 0, b = Y | 0, e = Z | 0
    let m = 9, q = 0
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const id = ((((e + k + c) % c) * c + ((b + j + c) % c)) * c + ((a + i + c) % c)) * 6; const u = a + i + pts[id] - X, v = b + j + pts[id + 1] - Y, w = e + k + pts[id + 2] - Z, r = u * u + v * v + w * w; if (r < m) { m = r; q = id } }
    d[o] = Math.max(0, 1 - Math.sqrt(m)) * 255; d[o + 1] = pts[q + 3] * 255; d[o + 2] = pts[q + 4] * 255; d[o + 3] = pts[q + 5] * 255
    if (x === n - 1 && y === n - 1 && performance.now() - since > 8) { yield; since = performance.now() }
  }
  yield
  gl.activeTexture(gl.TEXTURE0)
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_3D)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  return t
}

const feus = new WeakMap<GL, WebGLProgram>()
/** flamme en volume : un petit nuage chaud traversé pas à pas, aux deux couleurs de la ROM */
export function flamme(gl: GL, f: Frame, base: number[], h: number, l: number, chaud: number[], froid: number[]): void {
  const feu = feuDe(gl)
  gl.useProgram(feu)
  const u = (n: string): WebGLUniformLocation | null => lieu(gl, feu, n)
  gl.uniformMatrix4fv(u('V'), false, f.view); gl.uniformMatrix4fv(u('P'), false, f.projection)
  gl.uniform3fv(u('B'), base); gl.uniform1f(u('H'), h); gl.uniform1f(u('W'), l); gl.uniform1f(u('T'), f.time + 20)
  gl.uniform3fv(u('HOT'), chaud); gl.uniform3fv(u('COLD'), froid)
  gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, false)
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

function feuDe(gl: GL, attendre = true): WebGLProgram {
  let feu = feus.get(gl)
  if (!feu) feus.set(gl, (feu = prog(gl, `#version 300 es
uniform mat4 V,P;uniform vec3 B;uniform float H,W;out vec3 vP;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec4 c=V*vec4(B+vec3(0,H*0.55,0),1);vec3 p=c.xyz+vec3((q*2.0-1.0)*H*0.95,0);vP=p;gl_Position=P*vec4(p,1);}`, `#version 300 es
precision highp float;in vec3 vP;out vec4 o;uniform mat4 V;uniform vec3 B,HOT,COLD;uniform float H,W,T;
float h1(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.0-2.0*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*0.52+n3(p*2.03+3.1)*0.27+n3(p*4.1+7.7)*0.14+n3(p*8.3+1.3)*0.07;}
void main(){mat3 R=transpose(mat3(V));vec3 E=R*(-V[3].xyz),D=normalize(R*vP);vec3 C=B+vec3(0,H*0.55,0);float m=dot(C-E,D),r=H*0.62;vec3 a=vec3(0);float al=0.0;float j=h1(vec3(gl_FragCoord.xy,3.0));
for(int i=0;i<40;i++){vec3 q=(E+D*(m-r+(float(i)+j)/40.0*2.0*r)-B)/H;float y=q.y;if(y<-0.06||y>1.25)continue;
float sw=y*y*0.10;q.x+=sin(T*2.3+y*3.5)*sw+sin(T*5.1+y*7.0)*sw*0.35;q.z+=cos(T*1.9+y*4.0)*sw;
vec3 w=vec3(q.x*6.0,y*3.0-T*1.7,q.z*6.0);float n=fb(w+vec3(0,0,fb(w*0.7+9.0)*1.6));
float rd=length(q.xz)*H/W,yy=clamp(y,0.0,1.3);float R0=0.92*pow(clamp(yy*5.5+0.16,0.0,1.0),0.55)*pow(max(1.0-yy/1.18,0.0),1.05);
float d=R0-rd+(n-0.52)*(0.38+yy*1.25);d*=smoothstep(-0.06,0.03,y);if(d<=0.0)continue;
float t=clamp(d*1.9*(1.15-yy*0.55),0.0,1.0);vec3 c=mix(COLD*vec3(0.75,0.35,0.3),COLD,smoothstep(0.0,0.22,t));c=mix(c,mix(COLD,HOT,0.65)*1.1,smoothstep(0.18,0.45,t));c=mix(c,HOT*1.25,smoothstep(0.42,0.72,t));c=mix(c,vec3(1.35,1.25,0.95),smoothstep(0.7,1.0,t)*(1.0-yy*0.6));
float k=(1.0-exp(-d*5.5))*0.30;a+=(1.0-al)*c*k*1.25;al+=(1.0-al)*k;if(al>0.98)break;}
if(al<0.004)discard;o=vec4(a,al*0.86);}`, attendre)))
  return feu
}

const nuages = new WeakMap<GL, WebGLProgram>()
/** gaz en volume autour d'une boule (B centre, R rayon) : s'arrête à la surface de la boule, laisse voir le visage */
export function gaz(gl: GL, f: Frame, centre: number[], rayon: number, teinte: number[], face: number[]): void {
  const nuage = nuageDe(gl)
  gl.useProgram(nuage)
  const u = (n: string): WebGLUniformLocation | null => lieu(gl, nuage, n), l = Math.hypot(face[0], face[1], face[2]) || 1
  gl.uniformMatrix4fv(u('V'), false, f.view); gl.uniformMatrix4fv(u('P'), false, f.projection)
  gl.uniform3fv(u('B'), centre); gl.uniform1f(u('R'), rayon); gl.uniform1f(u('T'), f.time + 20); gl.uniform3fv(u('C'), teinte); gl.uniform3f(u('F'), face[0] / l, face[1] / l, face[2] / l)
  gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, false)
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_3D, smooth.get(gl)!); gl.uniform1i(u('H'), 8); gl.activeTexture(gl.TEXTURE0)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

/** compile d'avance la flamme (ou le gaz d'un spectre) : faite au premier dessin, elle arrêtait l'image */
export function preparer(gl: GL, spectre: boolean): WebGLProgram {
  return spectre ? nuageDe(gl, false) : feuDe(gl, false)
}

function nuageDe(gl: GL, attendre = true): WebGLProgram {
  let nuage = nuages.get(gl)
  if (!nuage) nuages.set(gl, (nuage = prog(gl, `#version 300 es
uniform mat4 V,P;uniform vec3 B;uniform float R;out vec3 vP;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec4 c=V*vec4(B,1);vec3 p=c.xyz+vec3((q*2.0-1.0)*R*2.9,0);p*=(length(c.xyz)-R*1.15)/length(c.xyz);vP=p;gl_Position=P*vec4(p,1);}`, `#version 300 es
precision highp float;in vec3 vP;out vec4 o;uniform mat4 V;uniform vec3 B,C,F;uniform float R,T;uniform highp sampler3D H;
float h1(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.0-2.0*f);return textureLod(H,(i+f+0.5)/64.0,0.0).r;}
float fb(vec3 p){return n3(p)*0.50+n3(p*2.03+3.1)*0.27+n3(p*4.1+7.7)*0.15+n3(p*8.3+1.3)*0.08;}
float dens(vec3 q,int fin){float r=length(q);if(r>2.6)return 0.0;vec3 u=q/r;float a=T*0.25;vec3 w=vec3(q.x*cos(a*0.3)-q.z*sin(a*0.3),q.y-T*0.32,q.x*sin(a*0.3)+q.z*cos(a*0.3))*1.5;float n=fin>0?fb(w+vec3(0,0,n3(w*1.1+9.0)*1.7)):n3(w+vec3(0,0,0.85))*0.62+0.21;
float haut=1.65+0.45*max(u.y,0.0)+0.12*sin(T*1.3+u.x*4.0);float d=(1.0-smoothstep(0.95,haut,r))*0.75+(n-0.56)*1.75;
return max(d,0.0)*mix(1.0,0.10,smoothstep(0.30,0.80,dot(u,F))*(1.0-smoothstep(1.35,1.9,r)))*smoothstep(2.6,1.9,r);}
void main(){mat3 M=transpose(mat3(V));vec3 E=(M*(-V[3].xyz)-B)/R,D=normalize(M*vP);float m=-dot(E,D),z=length(E+D*m);if(z>2.6)discard;float h=sqrt(2.6*2.6-z*z),t0=m-h,t1=z<0.93?m-sqrt(0.93*0.93-z*z):m+h;
vec3 a=vec3(0),L=normalize(vec3(-0.35,0.85,0.4));float al=0.0,j=h1(vec3(gl_FragCoord.xy,3.0)),st=2.0*h/24.0;
for(int i=0;i<24;i++){float t=t0+(float(i)+j)*st;if(t>t1)break;vec3 q=E+D*t;float d=dens(q,1);if(d<0.01)continue;float s=clamp(1.0-(dens(q+L*0.28,0))*0.9,0.15,1.0);
vec3 c=C*mix(0.42,1.25,s)+vec3(0.55,0.30,0.75)*pow(clamp(1.0-d,0.0,1.0),4.0)*0.18;float k=1.0-exp(-d*st*3.4);a+=(1.0-al)*c*k;al+=(1.0-al)*k;if(al>0.97)break;}
if(al<0.004)discard;o=vec4(a,al);}`, attendre)))
  return nuage
}
