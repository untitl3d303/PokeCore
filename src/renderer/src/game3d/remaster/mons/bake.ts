// Prépare une fois ce que le nuanceur relisait 25 à 65 fois par point : couleur adoucie, traits effacés, relief des traits.
type GL = WebGL2RenderingContext
const L = 'vec3(0.3,0.59,0.11)'
const FS = `#version 300 es
precision highp float;uniform sampler2D T;uniform vec2 S;uniform int M;uniform float uPeau,uGros,uRond,uFeuille;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;
vec3 K(vec2 u){return textureLod(T,u,0.0).rgb;}
void main(){vec2 uv=gl_FragCoord.xy/S;float px=1.0/float(textureSize(T,0).x);vec3 c0=K(uv);float l0=dot(c0,${L}),ls=uPeau;o1=vec4(0);o2=vec4(0);
if(M==0){vec2 p2=1.5/vec2(textureSize(T,0));vec3 d=vec3(0);float t=0.0;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){float w=exp(-float(x*x+y*y)*0.3);d+=K(uv+vec2(x,y)*p2)*w;t+=w;}o0=vec4(d/t,1.0);return;}
if(M==2)ls=l0>0.0?max(l0,uPeau*0.8):uPeau;
if(M==3){float vF=smoothstep(1.06,1.16,c0.g/max(c0.r,0.02))*smoothstep(1.04,1.14,c0.g/max(c0.b,0.02)),vP=uRond*(1.0-smoothstep(1.0,1.1,c0.g/max(c0.r,0.02)));
float vE=(1.0-vF)*(1.0-vP)*smoothstep(1.35,1.75,c0.r/max(c0.b,0.02))*smoothstep(1.0,1.12,c0.r/max(c0.g,0.02))*step(c0.g,c0.r)*smoothstep(1.1,1.4,c0.g/max(c0.b,0.02));ls=vF>0.5?uFeuille:vE>0.5?0.58:uPeau;}
vec3 d=vec3(0),au=vec3(0);float t=0.0,cl=0.0;vec2 pe=vec2(0);
for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){float w=exp(-float(x*x+y*y)*0.22);vec3 k=K(uv+vec2(x,y)*px*uGros);d+=k*w;pe+=vec2(x,y)*w*dot(k,${L});t+=w;}d/=t;
bool ro=M==4;float r2=ro?uRond:uRond>0.0?uRond*2.0:44.0,r1=ro?uRond*0.55:uRond>0.0?uRond*1.3:24.0,s0=ro?0.62:0.66,s1=ro?0.82:0.86;
for(int k=0;k<16;k++){float an=float(k)*0.3927+(k>7?0.196:0.0);vec3 q=K(uv+vec2(cos(an),sin(an))*px*(k>7?r2:r1));float w=smoothstep(s0,s1,dot(q,${L})/ls);au+=q*w;cl+=w;}
pe*=0.44/(t*px*uGros*ls);
if(ro){o0=vec4(d,cl/16.0);o1=vec4(pe,0,0);o2=vec4(au/max(cl,0.01),1.0);return;}
float g=smoothstep(0.10,0.28,cl/16.0),tr=smoothstep(0.90,0.50,dot(d,${L})/ls);
float n=0.0;vec2 tx=1.0/vec2(textureSize(T,0));for(int k=0;k<12;k++){float a=float(k)*0.5236;n+=smoothstep(0.64,0.52,dot(K(uv+vec2(cos(a),sin(a))*tx*(uRond>0.0?uRond:5.0)),${L})/ls);}
o0=vec4(mix(d,au/max(cl,0.01),smoothstep(0.02,0.35,tr)*g),tr*g);o1=vec4(pe*g,cl/16.0,smoothstep(0.26,0.42,n/12.0));}`
interface Baker { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
const bakers = new WeakMap<GL, Baker>()
const faits = new WeakMap<WebGLTexture, Record<string, WebGLTexture[]>>()
export interface Recette { mode: number; peau: number; gros: number; rond?: number; feuille?: number }
export function cuire(gl: GL, src: WebGLTexture, r: Recette, W: number, H: number, owned: WebGLTexture[]): WebGLTexture[] {
  const cle = JSON.stringify(r), deja = faits.get(src) ?? {}
  if (deja[cle]) return deja[cle]
  let prog = bakers.get(gl)
  if (!prog) {
    gl.getExtension('EXT_color_buffer_float')
    const p = gl.createProgram()!
    for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID==1?3.0:-1.0,gl_VertexID==2?3.0:-1.0),0.0,1.0);}'], [gl.FRAGMENT_SHADER, FS]] as const) { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error('cuisson ' + gl.getShaderInfoLog(x)); gl.attachShader(p, x) }
    gl.linkProgram(p)
    prog = { p, u: Object.fromEntries(['T', 'S', 'M', 'uPeau', 'uGros', 'uRond', 'uFeuille'].map((n) => [n, gl.getUniformLocation(p, n)])) }
    bakers.set(gl, prog)
  }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src)
  const par = (p: number): number => gl.getTexParameter(gl.TEXTURE_2D, p), ws = par(gl.TEXTURE_WRAP_S), wt = par(gl.TEXTURE_WRAP_T)
  // moitié de la taille suffit : tout ici est déjà adouci
  const fmt = r.mode === 0 ? [gl.RGBA8] : r.mode === 4 ? [gl.RGBA8, gl.RGBA16F, gl.RGBA8] : [gl.RGBA8, gl.RGBA16F]
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), n = Math.floor(Math.log2(Math.max(W, H))) + 1
  const out = fmt.map((f) => { const x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, n, f, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, ws); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return x })
  const fb = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  out.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0))
  gl.drawBuffers(out.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
  gl.viewport(0, 0, W, H); gl.colorMask(true, true, true, true); gl.bindVertexArray(null)
  for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE]) gl.disable(c)
  gl.useProgram(prog.p); gl.bindTexture(gl.TEXTURE_2D, src)
  gl.uniform1i(prog.u.T, 0); gl.uniform2f(prog.u.S, W, H); gl.uniform1i(prog.u.M, r.mode); gl.uniform1f(prog.u.uPeau, r.peau); gl.uniform1f(prog.u.uGros, r.gros); gl.uniform1f(prog.u.uRond, r.rond ?? 0); gl.uniform1f(prog.u.uFeuille, r.feuille ?? 0)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb)
  for (const x of out) { gl.bindTexture(gl.TEXTURE_2D, x); gl.generateMipmap(gl.TEXTURE_2D) }
  owned.push(...out)
  faits.set(src, { ...deja, [cle]: out })
  return out
}
