// Dessin WebGL des particules d'une animation DS, avec la projection du décor 3D (dsTerrainGl) : pixel DS, puis
// réduction vers la scène 240x112 selon la profondeur. Particules « écran » (caméra 8x6) : pixel DS direct.
// Ordre du jeu, sans profondeur (par-dessus les monstres), mélange par transparence.
import { drawParticles, type Mat43, type Quad } from '@shared/dsEffect/particleDraw'
import type { Spa } from '@shared/dsEffect/spa'
import type { VmParticles } from '@shared/dsEffect/vmEmitters'
import { dsCamFrame, dsSceneGround, DS_SCENE_WARP, type DsCamFrame } from '@shared/dsStage'
import type { TerrainView } from './dsTerrainGl'
import { NO_REMAP, type SceneRemap } from './monPlace'

const VS = `#version 300 es
in vec3 aPos; in vec2 aUv; in vec4 aCol;
uniform vec3 uEye, uR, uU, uF; uniform vec2 uK;
uniform vec4 uWarp; uniform vec4 uFlat; uniform vec3 uView; uniform float uOrtho; uniform vec4 uRemap;
out vec2 vUv; out vec4 vCol;
void main() {
  vUv = aUv; vCol = aCol;
  if (uOrtho > 0.5) {
    float dx = 128.0 + aPos.x * 32.0;
    float dy = 96.0 - aPos.y * 32.0;
    float k = mix(uFlat.z, uFlat.w, clamp((dy - uFlat.x) / (uFlat.y - uFlat.x), 0.0, 1.0));
    float px = uRemap.x * dx * (240.0 / 256.0) + uRemap.y + uView.z;
    float py = uRemap.z * dy * k + uRemap.w;
    gl_Position = vec4(px / uView.x * 2.0 - 1.0, 1.0 - py / uView.y * 2.0, 0.0, 1.0);
    return;
  }
  float vz = -aPos.z;
  float wz = uEye.z + uR.z * aPos.x + uU.z * aPos.y + uF.z * vz;
  float k = mix(uWarp.z, uWarp.w, clamp((wz - uWarp.x) / (uWarp.y - uWarp.x), 0.0, 1.0));
  float px = uRemap.x * (128.0 * vz + uK.x * aPos.x) * (240.0 / 256.0) + (uRemap.y + uView.z) * vz;
  float py = uRemap.z * (96.0 * vz - uK.y * aPos.y) * k + uRemap.w * vz;
  gl_Position = vec4(px / uView.x * 2.0 - vz, vz - py / uView.y * 2.0, 0.0, vz);
}`

const FS = `#version 300 es
precision mediump float;
in vec2 vUv; in vec4 vCol;
uniform sampler2D uTex;
out vec4 o;
void main() {
  vec4 c = texture(uTex, vUv) * vCol;
  if (c.a < 0.004) discard;
  o = vec4(c.rgb * c.a, c.a);
}`

const FLOATS = 9 // x y z u v r g b a

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
  return s
}

/** Caméra -> matrice de vue des particules (repère caméra, -z devant). */
function viewMatrix(c: DsCamFrame): Mat43 {
  const d = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const { r: R, u: U, f: F, eye } = c
  return [[R[0], U[0], -F[0]], [R[1], U[1], -F[1]], [R[2], U[2], -F[2]], [-d(eye, R), -d(eye, U), d(eye, F)]]
}
const IDENTITY: Mat43 = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]]

export class ParticleRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly prog: WebGLProgram
  private readonly vao: WebGLVertexArrayObject
  private readonly buf: WebGLBuffer
  private readonly loc: Record<string, WebGLUniformLocation | null> = {}
  private readonly textures = new Map<Spa, (WebGLTexture | null)[]>()
  private data = new Float32Array(FLOATS * 6 * 256)

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('WebGL2 absent')
    this.gl = gl
    const p = gl.createProgram()!
    gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, VS))
    gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'programme')
    this.prog = p
    for (const n of ['uEye', 'uR', 'uU', 'uF', 'uK', 'uWarp', 'uFlat', 'uView', 'uOrtho', 'uRemap', 'uTex']) this.loc[n] = gl.getUniformLocation(p, n)
    this.vao = gl.createVertexArray()!
    this.buf = gl.createBuffer()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    const attr = (name: string, size: number, off: number): void => {
      const l = gl.getAttribLocation(p, name)
      if (l < 0) return
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, FLOATS * 4, off * 4)
    }
    attr('aPos', 3, 0)
    attr('aUv', 2, 3)
    attr('aCol', 4, 5)
    gl.bindVertexArray(null)
  }

  private texture(spa: Spa, i: number): WebGLTexture | null {
    let list = this.textures.get(spa)
    if (!list) this.textures.set(spa, (list = []))
    if (list[i] !== undefined) return list[i]
    const t = spa.textures[i]
    const gl = this.gl
    let tex: WebGLTexture | null = null
    if (t && t.w > 0 && t.h > 0) {
      tex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      const wrap = (rep: boolean, flip: boolean): number => (flip ? gl.MIRRORED_REPEAT : rep ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(t.repeatS, t.flipS))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(t.repeatT, t.flipT))
    }
    list[i] = tex
    return tex
  }

  /** `cam` : caméra du moment (caméra mobile), sinon caméra au repos. */
  draw(parts: VmParticles, view: TerrainView, width: number, height: number, cam: DsCamFrame = dsCamFrame(), remap: SceneRemap = NO_REMAP): void {
    const gl = this.gl
    const L = this.loc
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.prog)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    const c = cam
    const vm = viewMatrix(c)
    gl.uniform3fv(L.uEye, c.eye)
    gl.uniform3fv(L.uR, c.r)
    gl.uniform3fv(L.uU, c.u)
    gl.uniform3fv(L.uF, c.f)
    gl.uniform2f(L.uK, c.kx, c.ky)
    gl.uniform4f(L.uWarp, DS_SCENE_WARP.zFoe, DS_SCENE_WARP.zPlayer, DS_SCENE_WARP.foe, DS_SCENE_WARP.player)
    // particules « écran » : réduction selon la hauteur, du sol de l'adversaire à celui du joueur
    const foeY = (dsSceneGround(1, 0, false).y / DS_SCENE_WARP.foe)
    const playerY = (dsSceneGround(0, 0, false).y / DS_SCENE_WARP.player)
    gl.uniform4f(L.uFlat, foeY, playerY, DS_SCENE_WARP.foe, DS_SCENE_WARP.player)
    gl.uniform3f(L.uView, view.sceneW, view.sceneH, view.originX)
    gl.uniform4f(L.uRemap, remap.ax, remap.bx, remap.ay, remap.by) // plus ancienne génération : places GBA
    gl.uniform1i(L.uTex, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    for (const sl of parts.slots) {
      if (!sl) continue
      gl.uniform1f(L.uOrtho, sl.ortho ? 1 : 0)
      this.batch(drawParticles(sl.sys, sl.ortho ? IDENTITY : vm), sl.sys.spa)
    }
    gl.bindVertexArray(null)
  }

  // Quadrilatères consécutifs de même texture : un seul appel de dessin.
  private batch(quads: Quad[], spa: Spa): void {
    const gl = this.gl
    let i = 0
    while (i < quads.length) {
      const tex = quads[i].texture
      let j = i
      while (j < quads.length && quads[j].texture === tex) j++
      const t = this.texture(spa, tex)
      if (t) {
        const n = (j - i) * 6 * FLOATS
        if (this.data.length < n) this.data = new Float32Array(n * 2)
        let o = 0
        for (let q = i; q < j; q++) {
          const { v, uv, color, alpha } = quads[q]
          for (const k of [0, 1, 2, 0, 2, 3]) {
            const d = this.data
            d[o++] = v[k][0]
            d[o++] = v[k][1]
            d[o++] = v[k][2]
            d[o++] = uv[k][0]
            d[o++] = uv[k][1]
            d[o++] = color[0] / 31
            d[o++] = color[1] / 31
            d[o++] = color[2] / 31
            d[o++] = alpha / 31
          }
        }
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, n), gl.STREAM_DRAW)
        gl.drawArrays(gl.TRIANGLES, 0, (j - i) * 6)
      }
      i = j
    }
  }

  dispose(): void {
    const gl = this.gl
    for (const list of this.textures.values()) for (const t of list) if (t) gl.deleteTexture(t)
    gl.deleteBuffer(this.buf)
    gl.deleteVertexArray(this.vao)
    gl.deleteProgram(this.prog)
  }
}
