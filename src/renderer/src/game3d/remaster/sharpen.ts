// Image de la ROM agrandie sans escaliers, bords resserrés, directement sur la carte graphique.
import { Scope, type Program } from '../glcore'
import type { Bag } from './gpu'
import type { Image } from './triangles'

const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`
const HEAD = `#version 300 es
precision highp float;uniform sampler2D T;uniform vec2 S;uniform ivec2 R;uniform float K;out vec4 o;`
/** agrandissement bicubique */
const ENLARGE = `vec4 w(float x){float a=x*x,b=a*x;return vec4(-b+3.0*a-3.0*x+1.0,3.0*b-6.0*a+4.0,-3.0*b+3.0*a+3.0*x+1.0,b)/6.0;}
ivec2 q2(ivec2 p,ivec2 m){for(int k=0;k<2;k++){if(R[k]==1)p[k]=(p[k]%m[k]+m[k])%m[k];else p[k]=clamp(p[k],0,m[k]-1);}return p;}
void main(){ivec2 m=textureSize(T,0);vec2 q=gl_FragCoord.xy/S*vec2(m)-0.5,i=floor(q),f=q-i;vec4 X=w(f.x),Y=w(f.y);o=vec4(0);
for(int y=0;y<4;y++)for(int x=0;x<4;x++)o+=X[x]*Y[y]*texelFetch(T,q2(ivec2(i)+ivec2(x-1,y-1),m),0);}`
/** une passe de resserrement le long des bords */
const TIGHTEN = `vec4 C(vec2 p){return texture(T,p/S);}float L(vec2 p){vec4 c=C(p);return dot(c.rgb,vec3(0.3,0.59,0.11))+c.a;}
void main(){vec2 p=gl_FragCoord.xy;float r=2.0;vec2 g=vec2(L(p+vec2(r,0))-L(p-vec2(r,0)),L(p+vec2(0,r))-L(p-vec2(0,r)))+0.5*vec2(L(p+vec2(r,r))-L(p+vec2(-r,r))+L(p+vec2(r,-r))-L(p-vec2(r,r)),L(p+vec2(r,r))-L(p+vec2(r,-r))+L(p+vec2(-r,r))-L(p-vec2(r,r)));
float n=length(g);vec4 c=C(p);if(n<0.004){o=c;return;}g/=n;vec2 k=vec2(-g.y,g.x);
vec4 s=(c*2.0+C(p+k*1.5)*1.5+C(p-k*1.5)*1.5+C(p+k*3.0)+C(p-k*3.0))/7.0;float a=3.5,d=L(p+g*a)+L(p-g*a)-2.0*L(p);
float e=clamp(abs(d)*90.0,0.0,1.0);o=mix(s,C(p-g*sign(d)*0.9),e*K);}`

export class Sharpener {
  private scope: Scope
  private enlarge: Program
  private tighten: Program

  constructor(private gl: WebGL2RenderingContext, bag: Bag) {
    gl.getExtension('EXT_color_buffer_float')
    this.scope = new Scope(gl)
    bag.add(() => this.scope.dispose())
    this.enlarge = this.scope.program(VS, HEAD + ENLARGE)
    this.tighten = this.scope.program(VS, HEAD + TIGHTEN)
  }

  ready(): boolean {
    return this.enlarge.ready() && this.tighten.ready()
  }

  /** `soft` : matières floues (terre, eau, lointain), à peine resserrées */
  run(bag: Bag, image: Image, wrapU: number, wrapV: number, soft: boolean): WebGLTexture {
    const gl = this.gl
    const F = Math.max(1, Math.min(8, Math.floor(1024 / Math.max(image.width, image.height))))
    const w = image.width * F, h = image.height * F
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1
    const set = (filter: number): void => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapU)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapV)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
    const source = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, source)
    set(gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, image.width, image.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, image.rgba)
    const work = [0, 1].map(() => {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, t)
      set(gl.LINEAR)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h)
      return t
    })
    const out = bag.texture()
    set(gl.LINEAR_MIPMAP_LINEAR)
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.viewport(0, 0, w, h)
    gl.colorMask(true, true, true, true)
    for (const cap of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(cap)
    const pass = (p: Program, from: WebGLTexture, to: WebGLTexture): void => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0)
      gl.useProgram(p.handle)
      gl.bindTexture(gl.TEXTURE_2D, from)
      gl.uniform1i(p.u('T'), 0)
      gl.uniform2f(p.u('S'), w, h)
      gl.uniform1f(p.u('K'), soft ? 0.15 : 0.75)
      gl.uniform2i(p.u('R'), wrapU === gl.REPEAT ? 1 : 0, wrapV === gl.REPEAT ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    pass(this.enlarge, source, work[0])
    const n = soft ? 3 : Math.max(2, Math.round(F * 4))
    for (let i = 0; i < n; i++) pass(this.tighten, work[i & 1], i === n - 1 ? out : work[(i + 1) & 1])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.deleteFramebuffer(fb)
    gl.deleteTexture(source)
    work.forEach((t) => gl.deleteTexture(t))
    gl.bindTexture(gl.TEXTURE_2D, out)
    gl.generateMipmap(gl.TEXTURE_2D)
    bag.anisotropy(gl.TEXTURE_2D)
    return out
  }
}
