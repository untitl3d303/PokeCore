import type { FrameInput as Frame } from '../../renderer'
import { lieu } from './sharpen'
// Maquette : lueur douce, éclairs et vapeur dessinés autour d'un {#Mon} (rien n'est lu ni écrit dans le jeu)
type GL = WebGL2RenderingContext
function prog(gl: GL, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram()!
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)!); gl.attachShader(p, h) }
  gl.linkProgram(p); return p
}
const debut = (gl: GL, p: WebGLProgram, f: Frame, ajoute: boolean): ((n: string) => WebGLUniformLocation | null) => {
  gl.useProgram(p); const u = (n: string): WebGLUniformLocation | null => lieu(gl, p, n)
  gl.uniformMatrix4fv(u('V'), false, f.view); gl.uniformMatrix4fv(u('P'), false, f.projection); gl.uniform1f(u('T'), f.time + 20)
  gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, false)
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, ajoute ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
  return u
}
const attributs = new WeakMap<WebGLProgram, number[]>()
const pls = new WeakMap<GL, WebGLProgram>()
const pes = new WeakMap<GL, WebGLProgram>()
const pvs = new WeakMap<GL, WebGLProgram>()
/** halo d'une partie qui brille */
export function lueur(gl: GL, f: Frame, centre: number[], rayon: number, teinte: number[]): void {
  let pl = pls.get(gl)
  if (!pl) pls.set(gl, (pl = prog(gl, `#version 300 es
uniform mat4 V,P;uniform vec3 B;uniform float R;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0;vec4 c=V*vec4(B,1);vec3 p=c.xyz+vec3(q*R*2.9,0);p*=(length(c.xyz)-R*1.05)/length(c.xyz);gl_Position=P*vec4(p,1);}`, `#version 300 es
precision highp float;in vec2 q;out vec4 o;uniform vec3 C;uniform float T;void main(){float r=length(q);if(r>1.0)discard;float b=(1.0-r)*(1.0-r),h=exp(-r*r*14.0)*0.34+b*b*0.62;h*=0.88+0.12*sin(T*2.4);o=vec4(C*h,0);}`)))
  const u = debut(gl, pl, f, true); gl.uniform3fv(u('B'), centre); gl.uniform1f(u('R'), rayon); gl.uniform3fv(u('C'), teinte)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}
/** petits arcs électriques entre deux points de la peau ; pts = points de la peau dans le monde, H = taille */
export function eclairs(gl: GL, f: Frame, pts: number[][], milieu: number[], H: number, n: number): void {
  const h = (x: number): number => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }, d: number[] = [], t = f.time + 20
  for (let k = 0; k < n; k++) {
    const per = 0.34 + 0.2 * h(k + 0.5), x = t / per + h(k) * 9, i = Math.floor(x), v = x - i; if (h(i * 3.1 + k * 17) < 0.25) continue
    const g = i * 31 + k * 7, a = pts[Math.floor(h(g) * pts.length)]; let b = a, m = 1e9
    for (let e = 0; e < 14; e++) { const c = pts[Math.floor(h(g + e * 5.3 + 1) * pts.length)], l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), z = Math.abs(l - H * 0.24); if (z < m) { m = z; b = c } }
    if (m > H * 0.2) continue
    const N = 14, sort = [0, 1, 2].map((q) => (a[q] + b[q]) / 2 - milieu[q]), ls = Math.hypot(...sort) || 1, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), force = (1 - v) * (0.6 + 0.4 * h(g + Math.floor(v * 5)))
    const P: number[][] = []; for (let j = 0; j <= N; j++) { const s = j / N, bo = Math.sin(s * Math.PI); P.push([0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * s + (sort[q] / ls) * (bo * L * 0.30 + H * 0.012) + (j && j < N ? (h(g + j * 3.7 + q * 11 + Math.floor(v * 4) * 0.37) - 0.5) * L * 0.24 : 0))) }
    for (let j = 0; j < N; j++) for (const [e, c] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) d.push(...P[j], ...P[j + 1], e, c, force * (0.35 + 0.65 * Math.sin(((j + e) / N) * Math.PI)), H)
  }
  if (!d.length) return
  let pe = pes.get(gl)
  if (!pe) pes.set(gl, (pe = prog(gl, `#version 300 es
uniform mat4 V,P;in vec3 a,b;in vec4 c;out vec2 q;void main(){vec3 x=(V*vec4(a,1)).xyz,y=(V*vec4(b,1)).xyz;vec2 d=normalize(y.xy-x.xy+1e-6);vec3 p=mix(x,y,c.x)+vec3(-d.y,d.x,0)*c.y*c.w*0.016+vec3(d,0)*(c.x*2.0-1.0)*c.w*0.0015;q=vec2(c.y,c.z);gl_Position=P*vec4(p,1);}`, `#version 300 es
precision highp float;in vec2 q;out vec4 o;void main(){float r=abs(q.x),c=smoothstep(0.20,0.04,r),g=pow(1.0-r,2.6);o=vec4((vec3(1.0,0.98,0.85)*c*1.25+vec3(1.0,0.74,0.16)*g*0.55)*q.y,0);}`)))
  debut(gl, pe, f, true); const buf = gl.createBuffer(), va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STREAM_DRAW)
  let places = attributs.get(pe)
  if (!places) attributs.set(pe, (places = ['a', 'b', 'c'].map((x) => gl.getAttribLocation(pe!, x))))
  for (const [i, s, o] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]] as const) { const l = places[i];gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 40, o) }
  gl.drawArrays(gl.TRIANGLES, 0, d.length / 10); gl.bindVertexArray(null); gl.deleteBuffer(buf); gl.deleteVertexArray(va)
}
/** bouffées de gaz qui sortent d'un trou */
export function vapeur(gl: GL, f: Frame, base: number[], dir: number[], H: number, teinte: number[], graine: number): void {
  let pv = pvs.get(gl)
  if (!pv) pvs.set(gl, (pv = prog(gl, `#version 300 es
uniform mat4 V,P;uniform vec3 B,D;uniform float H,T,G;out vec2 q;out float a;out float s;void main(){float i=float(gl_InstanceID),v=fract(T*0.42+i/9.0+G),n=i+floor(T*0.42+i/9.0+G)*9.0+G*37.0;q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0;s=n;a=smoothstep(0.0,0.12,v)*pow(1.0-v,1.4);
vec3 w=B+(D*(v*1.15)+vec3(sin(n*5.1),cos(n*3.7),sin(n*7.9))*0.16*v+vec3(0,0.25*v*v,0))*H;vec4 c=V*vec4(w,1);gl_Position=P*(c+vec4(q*H*mix(0.10,0.46,sqrt(v)),0,0));}`, `#version 300 es
precision highp float;in vec2 q;in float a,s;out vec4 o;uniform vec3 C;
float h1(vec2 p){p=fract(p*vec2(0.1031,0.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float n2(vec2 x){vec2 i=floor(x),f=x-i;f=f*f*(3.0-2.0*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.0),f.x),f.y);}
void main(){float r=length(q);if(r>1.0)discard;vec2 p=q*1.7+s*7.3;float n=n2(p)*0.55+n2(p*2.1+3.0)*0.29+n2(p*4.3+8.0)*0.16;float d=smoothstep(0.15,0.75,(1.0-r)*0.95+(n-0.5)*0.9)*a*0.42;o=vec4(C*(0.72+0.5*n+q.y*0.16)*d,d);}`)))
  const u = debut(gl, pv, f, false); gl.uniform3fv(u('B'), base); gl.uniform3fv(u('D'), dir); gl.uniform1f(u('H'), H); gl.uniform1f(u('G'), graine); gl.uniform3fv(u('C'), teinte)
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 9)
}
