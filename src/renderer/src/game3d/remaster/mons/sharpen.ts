import type { Image } from './types'
// Maquette : textures nettes sur la carte graphique, flamme calculée, fourrure en couches.
type GL = WebGL2RenderingContext
export function prog(gl: GL, vs: string, fs: string, attendre = true): WebGLProgram {
  const p = gl.createProgram()!
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (attendre && !gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)!); gl.attachShader(p, h) }
  gl.linkProgram(p)
  // sans attendre : la puce compile à côté, l'appelant guette la fin avant de s'en servir
  if (attendre && !gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)!)
  return p
}
const connus = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
/** place d'un réglage, demandée une seule fois par programme (les dessins de chaque image) */
export function lieu(gl: GL, p: WebGLProgram, name: string): WebGLUniformLocation | null {
  let m = connus.get(p)
  if (!m) connus.set(p, (m = new Map()))
  if (!m.has(name)) m.set(name, gl.getUniformLocation(p, name))
  return m.get(name)!
}
const TRI = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`
const TETE = `#version 300 es
precision highp float;uniform sampler2D T;uniform vec2 S;out vec4 o;
`
const agrandirs = new WeakMap<GL, WebGLProgram>()
const chocs = new WeakMap<GL, WebGLProgram>()
/** agrandit une texture en aplats : bords suivis dans leur sens (pas d'escalier) puis resserrés */
export function* nette<T extends Image>(gl: GL, t: T, F: number): Generator<void, T> {
  gl.getExtension('EXT_color_buffer_float')
  let agrandir = agrandirs.get(gl)
  if (!agrandir) agrandirs.set(gl, (agrandir = prog(gl, TRI, TETE + `vec4 w(float x){float a=x*x,b=a*x;return vec4(-b+3.0*a-3.0*x+1.0,3.0*b-6.0*a+4.0,-3.0*b+3.0*a+3.0*x+1.0,b)/6.0;}
void main(){vec2 q=gl_FragCoord.xy/S*vec2(textureSize(T,0))-0.5,i=floor(q),f=q-i;vec4 X=w(f.x),Y=w(f.y);ivec2 m=textureSize(T,0)-1;o=vec4(0);
for(int y=0;y<4;y++)for(int x=0;x<4;x++)o+=X[x]*Y[y]*texelFetch(T,clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),m),0);}`)))
  let choc = chocs.get(gl)
  if (!choc) chocs.set(gl, (choc = prog(gl, TRI, TETE + `vec4 C(vec2 p){return texture(T,clamp(p,vec2(0.5),S-0.5)/S);}float L(vec2 p){return dot(C(p).rgb,vec3(0.3,0.59,0.11));}
void main(){vec2 p=gl_FragCoord.xy;float r=2.0;vec2 g=vec2(L(p+vec2(r,0))-L(p-vec2(r,0)),L(p+vec2(0,r))-L(p-vec2(0,r)))+0.5*vec2(L(p+vec2(r,r))-L(p+vec2(-r,r))+L(p+vec2(r,-r))-L(p-vec2(r,r)),L(p+vec2(r,r))-L(p+vec2(r,-r))+L(p+vec2(-r,r))-L(p-vec2(r,r)));
float n=length(g);vec4 c=C(p);if(n<0.004){o=c;return;}g/=n;vec2 k=vec2(-g.y,g.x);
vec4 s=(c*2.0+C(p+k*1.5)*1.5+C(p-k*1.5)*1.5+C(p+k*3.0)+C(p-k*3.0))/7.0;float a=3.5,d=L(p+g*a)+L(p-g*a)-2.0*L(p);
float e=clamp(abs(d)*90.0,0.0,1.0);o=mix(s,C(p-g*sign(d)*0.9),e*0.8);}`)))
  const w = t.width * F, h = t.height * F
  const tex = (i: number, W: number, H: number, d: ArrayBufferView | null, lin: boolean): WebGLTexture => { const x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, W, H, 0, gl.RGBA, i === gl.RGBA8 ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, d); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, lin ? gl.LINEAR : gl.NEAREST); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); return x }
  gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null)
  const src = tex(gl.RGBA8, t.width, t.height, t.rgba, false), ab = [0, 1].map(() => tex(gl.RGBA16F, w, h, null, true)), fin = tex(gl.RGBA8, w, h, null, false)
  const fb = gl.createFramebuffer()!
  // entre deux tranches la scène se dessine : tout l'état est reposé à chaque passe
  const passe = (p: WebGLProgram, de: WebGLTexture, vers: WebGLTexture): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.colorMask(true, true, true, true); for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(c); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, vers, 0); gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, de); gl.uniform1i(gl.getUniformLocation(p, 'T'), 0); gl.uniform2f(gl.getUniformLocation(p, 'S'), w, h); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  passe(agrandir, src, ab[0])
  const N = F * 5
  for (let i = 0; i < N; i++) {
    if (i % 10 === 0) yield
    passe(choc, ab[i & 1], i === N - 1 ? fin : ab[(i + 1) & 1])
  }
  // relue seulement quand la puce a fini : lire tout de suite arrêtait l'image le temps des passes
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!
  gl.flush()
  do yield
  while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
  gl.deleteSync(fence)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  const rgba = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); for (const x of [src, fin, ...ab]) gl.deleteTexture(x)
  return { ...t, width: w, height: h, rgba }
}
