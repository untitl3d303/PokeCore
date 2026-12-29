// Particules par lots : un carré répété par instance, tourné vers la caméra ou allongé selon sa direction.
import type { DrawnParticle, Effect } from '../../../../shared/n3ds/effectTypes'
import { Scope, type Program } from '../glcore'
import { transform } from '../math3d'
import type { MonHost } from '../mon'
import type { EffectContext } from '../types'

const VS = `#version 300 es
in vec2 aCorner;in vec3 aCentre,aAxis;in vec4 aShape;in vec4 aColor,aPart;in vec3 aEdge;in vec4 aMask;out vec2 vMask;out vec3 vEdge;uniform mat4 uView,uProj;out vec2 vUv,vCorner;out vec4 vColor;
void main(){vCorner=aCorner;vUv=aPart.xy+(aCorner*0.5+0.5)*aPart.zw;vColor=aColor;vEdge=aEdge;vMask=aMask.xy+(aCorner*0.5+0.5)*aMask.zw;
vec4 p=uView*vec4(aCentre,1.0);vec2 half_=aShape.xy*0.5,o=vec2(0.0);
if(dot(aAxis,aAxis)>2.25){float c=cos(aShape.z),s=sin(aShape.z);vec2 q=aCorner*half_;p=uView*vec4(aCentre+vec3(q.x*c-q.y*s,0.0,-q.x*s-q.y*c),1.0);}
else if(dot(aAxis,aAxis)>0.25){vec2 d=(mat3(uView)*aAxis).xy;float l=length(d);vec2 up=l>0.05?d/l:vec2(0.0,1.0);
o=vec2(up.y,-up.x)*aCorner.x*half_.x+up*aCorner.y*max(half_.y*l,half_.x);}
else{float c=cos(aShape.z),s=sin(aShape.z);vec2 q=aCorner*half_;o=vec2(q.x*c-q.y*s,q.x*s+q.y*c);}
p.xy+=o;
// avancée vers la caméra : le sol ne coupe pas les lueurs posées aux pieds
vec4 flat_=uProj*p,near_=uProj*(p+vec4(0.0,0.0,min(max(min(min(aShape.x,aShape.y)*0.25,12.0),aShape.w),-p.z*0.5),0.0));
gl_Position=vec4(flat_.xy,near_.z*flat_.w/near_.w,flat_.w);}`

const FS = `#version 300 es
precision mediump float;in vec2 vUv;in vec4 vColor;in vec3 vEdge;in vec2 vCorner;uniform int uSoft;uniform sampler2D uTex;uniform int uKind;in vec2 vMask;uniform sampler2D uMask;uniform int uMasked;out vec4 o;
// seconde couleur au bord, première au cœur, selon la texture (supposé) ; kind : 0 couleurs propres, 1 alpha seul, 2 gris
void main(){vec4 t=texture(uTex,vUv);vec3 rgb=uKind==0?t.rgb*vColor.rgb:mix(vEdge,vColor.rgb,uKind==1?t.a:t.r)*(uKind==1?vec3(1.0):mix(vec3(1.0),t.rgb,0.35));o=vec4(rgb,t.a*vColor.a);
// texture pleine jusqu'au bord (cônes et piliers de la console) : bords fondus, à nous, pour ne pas voir un rectangle
if(uSoft==1)o.a*=1.0-smoothstep(0.35,1.0,length(vCorner));if(uMasked==1)o.a*=texture(uMask,vMask).a;
if(o.a<0.004)discard;}`

const STRIDE = 25

/** 1 : texture d'opacité seule (blanche) ; 2 : grise ; 0 : en couleurs */
function kindOf(rgba: Uint8Array): number {
  let white = true
  for (let k = 0; k < rgba.length; k += 4) {
    if (Math.abs(rgba[k] - rgba[k + 1]) > 8 || Math.abs(rgba[k + 1] - rgba[k + 2]) > 8) return 0
    if (rgba[k] < 250) white = false
  }
  return white ? 1 : 2
}

/** côtés de l'image franchement opaques (en moyenne) : gauche, droite, première et dernière ligne */
function sidesOf({ width, height, rgba }: { width: number; height: number; rgba: Uint8Array }): boolean[] {
  const full = (x: number, y: number, dx: number, dy: number, n: number): boolean => {
    let sum = 0
    for (let i = 0; i < n; i++) sum += rgba[((y + dy * i) * width + x + dx * i) * 4 + 3]
    return sum > n * 90
  }
  return [full(0, 0, 0, 1, height), full(width - 1, 0, 0, 1, height), full(0, 0, 1, 0, width), full(0, height - 1, 1, 0, width)]
}

/** un bord du carré dessiné serait-il net ? Répété en miroir (au-delà de 1), les deux bords montrent le premier côté */
const hardEdge = ([l, r, first, last]: boolean[], [, , w, h]: number[]): boolean => l || (w <= 1 && r) || first || (h <= 1 && last)

/** seconde couleur laissée blanche : pas utilisée */
const white = (c: number[]): boolean => c[0] === 1 && c[1] === 1 && c[2] === 1

export class EffectParticles {
  private scope: Scope
  private program: Program
  private vao: WebGLVertexArrayObject
  private buffer: WebGLBuffer
  private textures = new Map<string, { handle: WebGLTexture; kind: number; sides: boolean[] }>()
  private masks = new Map<string, WebGLTexture>()
  private data = new Float32Array(STRIDE * 256)

  constructor(
    gl: WebGL2RenderingContext,
    host: MonHost,
    private effect: Effect
  ) {
    this.scope = new Scope(gl)
    this.program = host.program('effet-particules', VS, FS, ['aCorner', 'aCentre', 'aAxis', 'aShape', 'aColor', 'aPart', 'aEdge', 'aMask'])
    this.vao = this.scope.mesh([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]], new Uint16Array([0, 1, 2, 2, 1, 3]))
    this.buffer = gl.createBuffer()!
    this.scope.add(() => gl.deleteBuffer(this.buffer))
  }

  private texture(p: DrawnParticle): { key: string; handle: WebGLTexture; kind: number; sides: boolean[] } | null {
    const image = p.texture === null ? null : this.effect.particles[p.resource]?.textures[p.texture]
    if (!image) return null
    const key = `${p.resource}/${p.texture}`
    let t = this.textures.get(key)
    if (!t) this.textures.set(key, (t = { handle: this.scope.texture({ ...image, wrapU: 'mirror', wrapV: 'mirror' }, true), kind: kindOf(image.rgba), sides: sidesOf(image) }))
    return { key, ...t }
  }

  private mask(resource: number, name: string): WebGLTexture | null {
    const image = this.effect.particles[resource]?.textures[name]
    if (!image) return null
    const key = `${resource}/${name}`
    let handle = this.masks.get(key)
    if (!handle) this.masks.set(key, (handle = this.scope.texture({ ...image, wrapU: 'repeat', wrapV: 'repeat' }, true)))
    return handle
  }

  /** textures envoyées d'avance ; rend une particule par texture, pour le premier dessin */
  prepare(): DrawnParticle[] {
    return Object.entries(this.effect.particles).flatMap(([resource, set]) =>
      Object.keys(set.textures).map((texture): DrawnParticle => ({ resource: Number(resource), texture, blend: 'alpha', position: [0, 0, 0], size: [1, 1], rotation: 0, color: [1, 1, 1, 1], color2: [1, 1, 1, 1], axis: null, uv: [0, 0, 1, 1] }))
    )
  }

  draw(context: EffectContext, particles: DrawnParticle[]): void {
    const { gl, view } = context
    // fondus et soustraits du plus loin au plus proche ; les additifs ensuite, groupés par texture
    const list = particles.flatMap((p) => {
      const t = this.texture(p)
      return t && p.color[3] > 0.004 ? [{ p, t, z: transform(view, p.position)[2], add: p.blend === 'add' }] : []
    })
    if (!list.length) return
    list.sort((a, b) => Number(a.add) - Number(b.add) || (a.add ? a.t.key.localeCompare(b.t.key) : a.z - b.z))
    if (this.data.length < list.length * STRIDE) this.data = new Float32Array(list.length * STRIDE * 2)
    list.forEach(({ p }, i) => {
      this.data.set([...p.position, ...(p.axis ?? [0, 0, 0]), p.size[0], p.size[1], p.rotation, p.lift ?? 0, ...p.color, ...p.uv, ...(white(p.color2) ? p.color : p.color2).slice(0, 3), ...(p.mask?.uv ?? [0, 0, 0, 0])], i * STRIDE)
    })
    gl.useProgram(this.program.handle)
    gl.uniformMatrix4fv(this.program.u('uView'), false, view)
    gl.uniformMatrix4fv(this.program.u('uProj'), false, context.projection)
    gl.uniform1i(this.program.u('uTex'), 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, list.length * STRIDE), gl.STREAM_DRAW)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.STENCIL_TEST)
    gl.colorMask(true, true, true, false)
    gl.enable(gl.BLEND)
    let from = 0
    for (let i = 1; i <= list.length; i++) {
      const first = list[from]
      if (i < list.length && list[i].t.key === first.t.key && list[i].p.blend === first.p.blend && list[i].p.mask?.texture === first.p.mask?.texture) continue
      let offset = from * STRIDE * 4
      gl.uniform1i(this.program.u('uKind'), first.t.kind)
      gl.uniform1i(this.program.u('uSoft'), hardEdge(first.t.sides, first.p.uv) ? 1 : 0)
      ;const mask = first.p.mask && this.mask(first.p.resource, first.p.mask.texture)
      gl.uniform1i(this.program.u('uMasked'), mask ? 1 : 0)
      gl.uniform1i(this.program.u('uMask'), 1)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, mask || first.t.handle)
      gl.activeTexture(gl.TEXTURE0)
      ;[3, 3, 4, 4, 4, 3, 4].forEach((size, k) => {
        gl.enableVertexAttribArray(k + 1)
        gl.vertexAttribPointer(k + 1, size, gl.FLOAT, false, STRIDE * 4, offset)
        gl.vertexAttribDivisor(k + 1, 1)
        offset += size * 4
      })
      gl.blendEquation(first.p.blend === 'subtract' ? gl.FUNC_REVERSE_SUBTRACT : gl.FUNC_ADD)
      gl.blendFunc(gl.SRC_ALPHA, first.p.blend === 'alpha' ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE)
      gl.bindTexture(gl.TEXTURE_2D, first.t.handle)
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, i - from)
      from = i
    }
    gl.blendEquation(gl.FUNC_ADD)
    gl.depthMask(true)
    gl.bindVertexArray(null)
  }

  /** le programme est partagé entre les effets : vrai s'il n'a encore jamais servi */
  cold(seen: WeakSet<Program>): boolean {
    if (seen.has(this.program)) return false
    seen.add(this.program)
    return true
  }

  ready(): boolean {
    return this.program.ready()
  }

  dispose(): void {
    this.scope.dispose()
    this.textures.clear()
    this.masks.clear()
  }
}
