// Une cinématique 3D d'Unys dessinée image par image (commande 340) : à chaque image de la caméra, les modèles sont relus
// dans leur pose (morceaux, visibilité, images et glissement des textures, transparence) puis envoyés à la carte.
import { alphaOf } from './unysDemoAlpha'
import { parseAnim, type ModelAnim } from '@shared/ds3d/anim'
import { g3dBlocks } from '@shared/ds3d/g3d'
import { parseBmd, type DsMeshPart, type DsTextureImage } from '@shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '@shared/ds3d/tex0'
import { demoViewProjection, parseDemoCurve, parseDemoVisibility, type DemoCurve, type DemoData } from '@shared/unysDemo'
import { demoShade } from '@shared/unysDemoLight'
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

interface Unit {
  model: Uint8Array
  tex: Tex0 | undefined
  joint?: Extract<ModelAnim, { kind: 'joint' }>
  uv?: Extract<ModelAnim, { kind: 'uv' }>
  pattern?: Extract<ModelAnim, { kind: 'pattern' }>
  alpha?: { frames: number; at: (f: number) => Map<string, number> }
  seen?: { frames: number; hidden: (f: number) => Set<number> }
}

/** Les textures d'un modèle décodées une seule fois pour toute la scène. */
function textures(model: Uint8Array): Tex0 | undefined {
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

/** Textures remplacées par leur nom (portraits et noms des entrées en combat). */
function swapped(tex: Tex0, swaps: Record<string, Uint8Array>): Tex0 {
  return { ...tex, decode: (t, p) => swaps[tex.textures[t]?.name] ?? tex.decode(t, p) }
}

function unit(model: Uint8Array, anims: Uint8Array[], screen?: Uint8Array, swaps?: Record<string, Uint8Array>): Unit {
  let tex = textures(model)
  if (tex && swaps) tex = swapped(tex, swaps)
  // transition de combat : la capture de l'écran remplace les textures du modèle
  const out: Unit = { model, tex: tex && screen ? { ...tex, decode: () => screen } : tex }
  for (const a of anims) {
    const seen = parseDemoVisibility(a)
    const alpha = alphaOf(a)
    const anim = parseAnim(a)
    if (seen) out.seen = seen
    else if (alpha) out.alpha = alpha
    else if (anim?.kind === 'joint') out.joint = anim
    else if (anim?.kind === 'uv') out.uv = anim
    else if (anim?.kind === 'pattern') out.pattern = anim
  }
  return out
}

export class UnysDemoGl {
  private gl: WebGL2RenderingContext
  private program: WebGLProgram
  private buffer: WebGLBuffer
  private data = new Float32Array(1 << 16)
  private units: Unit[]
  private made = new WeakMap<Uint8Array, WebGLTexture>()
  private all: WebGLTexture[] = []
  readonly curve: DemoCurve
  fovy: number

  constructor(readonly canvas: HTMLCanvasElement, private demo: DemoData) {
    const gl = canvas.getContext('webgl2', { alpha: !!demo.over, antialias: false, depth: true, preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 indisponible')
    this.gl = gl
    this.program = glProgram({ gl, v2: true }, VS, FS, ['aPos', 'aUv', 'aColor'])
    this.buffer = gl.createBuffer()!
    this.units = demo.units.map((u) => unit(u.model, u.anims, demo.screen, demo.swaps))
    this.curve = parseDemoCurve(demo.camera)
    this.fovy = demo.fovy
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

  /** Les morceaux de tous les modèles à l'image f de la caméra. */
  private parts(f: number): { p: DsMeshPart; t: DsTextureImage | null; alpha: number; uv: number[] | null }[] {
    const light = this.demo.light
    return this.units.flatMap((u) => {
      const names = u.pattern?.at(f % u.pattern.frames)
      const model = parseBmd(u.model, {
        textures: u.tex,
        pose: u.joint?.at(f % u.joint.frames),
        hidden: u.seen?.hidden(f % u.seen.frames),
        swap: names,
        listScale: true,
        unit0: true,
        shade: light ? (n, mask, own) => demoShade(light, n, mask, own) : undefined
      })
      if (!model) return []
      const shift = u.uv?.at(f % u.uv.frames)
      const faded = u.alpha?.at(f % u.alpha.frames)
      return model.parts.map((p) => ({ p, t: p.texture >= 0 ? model.textures[p.texture] : null, alpha: faded?.get(p.material) ?? p.alpha, uv: shift?.get(p.material) ?? null }))
    })
  }

  draw(f: number): void {
    const { gl } = this
    const cam = this.curve.at(f)
    const view = demoViewProjection(cam.position, cam.rotation, this.fovy, 4 / 3, this.demo.near, this.demo.far)
    const c = this.demo.clear
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.depthMask(true)
    gl.clearColor((c & 31) / 31, ((c >> 5) & 31) / 31, ((c >> 10) & 31) / 31, this.demo.over ? 0 : 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.useProgram(this.program)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uView'), false, view)
    const uAlpha = gl.getUniformLocation(this.program, 'uAlpha')
    const uTextured = gl.getUniformLocation(this.program, 'uTextured')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (const [i, n, at] of [[0, 3, 0], [1, 2, 3], [2, 3, 5]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, at * 4)
    }
    const list = this.parts(Math.floor(f)).filter((x) => x.alpha > 0 && x.p.pos.length)
    // d'abord ce qui est plein, puis ce qui laisse voir derrière (sans écrire la profondeur)
    const clear = (x: (typeof list)[number]): boolean => x.alpha < 31 || (!!x.t && partial(x.t.rgba))
    for (const soft of [false, true]) {
      gl.depthMask(!soft)
      if (soft) {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      } else gl.disable(gl.BLEND)
      for (const { p, t, alpha, uv } of list.filter((x) => clear(x) === soft)) {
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
function partial(rgba: Uint8Array): boolean {
  let v = soft.get(rgba)
  if (v === undefined) {
    v = false
    for (let i = 3; i < rgba.length && !v; i += 4) v = rgba[i] > 0 && rgba[i] < 255
    soft.set(rgba, v)
  }
  return v
}
