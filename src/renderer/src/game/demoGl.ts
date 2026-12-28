// Dessin commun des cinématiques 3D DS (Unys, Colonnes Lances) : contexte, textures gardées, et une liste de morceaux
// dessinée avec sa matrice, le plein d'abord puis ce qui laisse voir derrière.
import { g3dBlocks } from '@shared/ds3d/g3d'
import type { DsMeshPart, DsTextureImage } from '@shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '@shared/ds3d/tex0'
import { glProgram } from './glCompat'

const VS = `#version 300 es
in vec3 aPos; in vec2 aUv; in vec3 aColor; uniform mat4 uView; out vec2 vUv; out vec3 vColor;
void main() { vUv = aUv; vColor = aColor; gl_Position = uView * vec4(aPos, 1.0); }`
const FS = `#version 300 es
precision mediump float;
in vec2 vUv; in vec3 vColor; uniform sampler2D uTex; uniform float uAlpha; uniform float uTextured; out vec4 outColor;
void main() {
  vec4 t = uTextured > 0.5 ? texture(uTex, vUv) : vec4(1.0);
  float a = t.a * uAlpha;
  if (a < 0.02) discard;
  outColor = vec4(t.rgb * vColor, a);
}`
const STRIDE = 8

export interface DemoPart {
  p: DsMeshPart
  t: DsTextureImage | null
  alpha: number // 0-31
  uv: number[] | null // glissement de la texture : su, sv, du, dv
  view?: Float32Array // matrice propre à ce morceau, sinon celle de la scène
}

/** Les textures d'un modèle décodées une seule fois pour toute la scène. */
export function demoTextures(model: Uint8Array): Tex0 | undefined {
  const at = g3dBlocks(model).get('TEX0')
  if (at === undefined) return undefined
  const tex = parseTex0(model, at)
  const done = new Map<number, Uint8Array | null>()
  return {
    ...tex,
    decode: (t, p) => {
      const key = t * 4096 + p
      let got = done.get(key)
      if (got === undefined) done.set(key, (got = tex.decode(t, p)))
      return got
    }
  }
}

export class DemoGl {
  private gl: WebGL2RenderingContext
  private program: WebGLProgram
  private buffer: WebGLBuffer
  private data = new Float32Array(1 << 16)
  private made = new WeakMap<Uint8Array, WebGLTexture>()
  private all: WebGLTexture[] = []

  /** `over` : fond transparent, la scène se pose sur le terrain. */
  constructor(readonly canvas: HTMLCanvasElement, private over = false) {
    const gl = canvas.getContext('webgl2', { alpha: over, antialias: false, depth: true, preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 indisponible')
    this.gl = gl
    this.program = glProgram({ gl, v2: true }, VS, FS, ['aPos', 'aUv', 'aColor'])
    this.buffer = gl.createBuffer()!
  }

  private texture(t: DsTextureImage, wrap: [number, number]): void {
    const { gl } = this
    let tex = this.made.get(t.rgba)
    if (!tex) {
      this.made.set(t.rgba, (tex = gl.createTexture()!))
      this.all.push(tex)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    } else gl.bindTexture(gl.TEXTURE_2D, tex)
    const mode = [gl.CLAMP_TO_EDGE, gl.REPEAT, gl.MIRRORED_REPEAT]
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mode[wrap[0]])
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mode[wrap[1]])
  }

  /** Une image entière : `clear` est la couleur du fond (15 bits). */
  draw(parts: DemoPart[], view: Float32Array, clearColor: number): void {
    const { gl } = this
    const c = clearColor
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.depthMask(true)
    gl.clearColor((c & 31) / 31, ((c >> 5) & 31) / 31, ((c >> 10) & 31) / 31, this.over ? 0 : 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.useProgram(this.program)
    const uView = gl.getUniformLocation(this.program, 'uView')
    const uAlpha = gl.getUniformLocation(this.program, 'uAlpha')
    const uTextured = gl.getUniformLocation(this.program, 'uTextured')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (const [i, n, at] of [[0, 3, 0], [1, 2, 3], [2, 3, 5]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, at * 4)
    }
    const list = parts.filter((x) => x.alpha > 0 && x.p.pos.length)
    // d'abord ce qui est plein, puis ce qui laisse voir derrière (sans écrire la profondeur)
    const clear = (x: DemoPart): boolean => x.alpha < 31 || (!!x.t && partial(x.t.rgba))
    for (const soft of [false, true]) {
      gl.depthMask(!soft)
      if (soft) {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      } else gl.disable(gl.BLEND)
      for (const { p, t, alpha, uv, view: own } of list.filter((x) => clear(x) === soft)) {
        const count = p.pos.length / 3
        if (this.data.length < count * STRIDE) this.data = new Float32Array(count * STRIDE * 2)
        const [su, sv, du, dv] = uv ?? [1, 1, 0, 0]
        for (let k = 0; k < count; k++) {
          const o = k * STRIDE
          this.data[o] = p.pos[k * 3]
          this.data[o + 1] = p.pos[k * 3 + 1]
          this.data[o + 2] = p.pos[k * 3 + 2]
          this.data[o + 3] = p.uv[k * 2] * su + du
          this.data[o + 4] = p.uv[k * 2 + 1] * sv + dv + (uv ? 1 - sv : 0)
          this.data[o + 5] = p.color[k * 3]
          this.data[o + 6] = p.color[k * 3 + 1]
          this.data[o + 7] = p.color[k * 3 + 2]
        }
        gl.uniformMatrix4fv(uView, false, own ?? view)
        gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, count * STRIDE), gl.STREAM_DRAW)
        if (t) this.texture(t, p.wrap)
        gl.uniform1f(uTextured, t ? 1 : 0)
        gl.uniform1f(uAlpha, alpha / 31)
        if (p.cull === 3) gl.disable(gl.CULL_FACE)
        else {
          gl.enable(gl.CULL_FACE)
          gl.cullFace(p.cull === 1 ? gl.FRONT : gl.BACK)
        }
        gl.drawArrays(gl.TRIANGLES, 0, count)
      }
    }
    gl.disable(gl.CULL_FACE)
  }

  dispose(): void {
    for (const t of this.all) this.gl.deleteTexture(t)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.program)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

const soft = new WeakMap<Uint8Array, boolean>()
/** Une texture avec des pixels à moitié transparents. */
export function partial(rgba: Uint8Array): boolean {
  let v = soft.get(rgba)
  if (v === undefined) {
    v = false
    for (let i = 3; i < rgba.length && !v; i += 4) v = rgba[i] > 0 && rgba[i] < 255
    soft.set(rgba, v)
  }
  return v
}
