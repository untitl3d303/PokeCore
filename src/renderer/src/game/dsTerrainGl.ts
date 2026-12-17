// Dessin WebGL du décor 3D de Blanc 2 (paysage + deux sols), vu par la caméra de combat DS.
// Même projection que les monstres (shared/dsStage) : pixel DS, puis réduction vers la scène 240x112 selon la
// profondeur. Le paysage est dessiné d'abord, puis les sols par-dessus (la réduction varie avec la profondeur :
// un grand triangle du paysage pourrait sinon passer devant un sol).
import { GROUND_Z, type DsBattleScene } from '@shared/ds3d/battleScene'
import type { DsMeshPart, DsModel } from '@shared/ds3d/mdl0'
import { dsCamFrame, DS_SCENE_WARP, type DsCamFrame } from '@shared/dsStage'

const VS = `#version 300 es
in vec3 aPos; in vec2 aUv; in vec3 aCol;
uniform vec3 uEye, uR, uU, uF; uniform vec2 uK; uniform float uDz;
uniform vec4 uWarp; uniform vec3 uView;
out vec2 vUv; out vec3 vCol;
void main() {
  vec3 w = aPos + vec3(0.0, 0.0, uDz);
  vec3 d = w - uEye;
  float vz = dot(d, uF);
  float k = mix(uWarp.z, uWarp.w, clamp((w.z - uWarp.x) / (uWarp.y - uWarp.x), 0.0, 1.0));
  // (pixel de la scène) x profondeur, écrit sans division : les points derrière la caméra sont coupés proprement
  float px = (128.0 * vz + uK.x * dot(d, uR)) * (240.0 / 256.0) + uView.z * vz;
  float py = (96.0 * vz - uK.y * dot(d, uU)) * k;
  // profondeur en perspective (proches 1, lointains 512, comme la caméra DS) : précise sur les grands triangles
  float zc = (513.0 * vz - 1024.0) / 511.0;
  gl_Position = vec4(px / uView.x * 2.0 - vz, vz - py / uView.y * 2.0, zc, vz);
  vUv = aUv; vCol = aCol;
}`

const FS = `#version 300 es
precision mediump float;
in vec2 vUv; in vec3 vCol;
uniform sampler2D uTex; uniform float uHasTex, uAlpha, uCut; uniform vec4 uFade;
out vec4 o;
void main() {
  vec4 t = uHasTex > 0.5 ? texture(uTex, vUv) : vec4(1.0);
  vec4 c = vec4(vCol, 1.0) * t;
  c.rgb = mix(c.rgb, uFade.rgb, uFade.a); // fondu de palette des animations (force / 16)
  c.a *= uAlpha;
  if (c.a < uCut) discard;
  o = uCut >= 0.5 ? vec4(c.rgb, 1.0) : c;
}`

interface GpuPart {
  vao: WebGLVertexArrayObject
  count: number
  tex: WebGLTexture | null
  alpha: number
  blend: boolean
  wrap: [number, number]
}

interface GpuModel {
  parts: GpuPart[]
  dz: number
  kind: 'field' | 0 | 1 // paysage, sol du joueur, sol de l'adversaire
}

/** Effets des animations DS sur le décor : parties cachées, fondus de couleur (force 0-16, couleur RGB555). */
export interface TerrainFx {
  hideField: boolean
  hideStage: [boolean, boolean]
  fieldFade: { evy: number; color: number } | null
  stageFade: { evy: number; color: number } | null
}

export interface TerrainView {
  sceneW: number // largeur dessinée, en pixels de la scène
  sceneH: number
  originX: number // place du bord gauche de la scène 240x112 dans le dessin
}

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
  return s
}

const WRAP = (gl: WebGL2RenderingContext, w: number): number => (w === 2 ? gl.MIRRORED_REPEAT : w === 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE)

export class TerrainRenderer {
  private gl: WebGL2RenderingContext
  private prog: WebGLProgram
  private models: GpuModel[] = []
  private loc: Record<string, WebGLUniformLocation | null> = {}
  private trash: (() => void)[] = []
  cam: DsCamFrame = dsCamFrame()

  constructor(canvas: HTMLCanvasElement, scene: DsBattleScene) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('WebGL2 indisponible')
    this.gl = gl
    const p = gl.createProgram()!
    gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, VS))
    gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, FS))
    gl.bindAttribLocation(p, 0, 'aPos')
    gl.bindAttribLocation(p, 1, 'aUv')
    gl.bindAttribLocation(p, 2, 'aCol')
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'programme')
    this.prog = p
    for (const n of ['uEye', 'uR', 'uU', 'uF', 'uK', 'uDz', 'uWarp', 'uView', 'uTex', 'uHasTex', 'uAlpha', 'uCut', 'uFade']) this.loc[n] = gl.getUniformLocation(p, n)
    const list: [DsModel | null, number, GpuModel['kind']][] = [[scene.field, 0, 'field'], [scene.stages[0], GROUND_Z[0], 0], [scene.stages[1], GROUND_Z[1], 1]]
    this.models = list.filter((e): e is [DsModel, number, GpuModel['kind']] => e[0] !== null).map(([m, dz, kind]) => this.upload(m, dz, kind))
  }

  private upload(m: DsModel, dz: number, kind: GpuModel['kind']): GpuModel {
    const gl = this.gl
    const texs = m.textures.map((t) => {
      const tex = gl.createTexture()!
      this.trash.push(() => gl.deleteTexture(tex))
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      let partial = false
      for (let i = 3; i < t.rgba.length && !partial; i += 4) partial = t.rgba[i] > 0 && t.rgba[i] < 255
      return { tex, partial }
    })
    const part = (p: DsMeshPart): GpuPart => {
      const vao = gl.createVertexArray()!
      gl.bindVertexArray(vao)
      ;[p.pos, p.uv, p.color].forEach((data, i) => {
        const buf = gl.createBuffer()!
        this.trash.push(() => gl.deleteBuffer(buf))
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, i === 1 ? 2 : 3, gl.FLOAT, false, 0, 0)
      })
      gl.bindVertexArray(null)
      this.trash.push(() => gl.deleteVertexArray(vao))
      const t = p.texture >= 0 ? texs[p.texture] : null
      return { vao, count: p.pos.length / 3, tex: t?.tex ?? null, alpha: p.alpha / 31, blend: p.alpha < 31 || Boolean(t?.partial), wrap: p.wrap }
    }
    return { parts: m.parts.map(part), dz, kind }
  }

  draw(view: TerrainView, width: number, height: number, fx?: TerrainFx): void {
    const gl = this.gl
    const L = this.loc
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0) // transparent : le fond d'attaque (BG 3) passe derrière le décor
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.prog)
    const c = this.cam
    gl.uniform3fv(L.uEye, c.eye)
    gl.uniform3fv(L.uR, c.r)
    gl.uniform3fv(L.uU, c.u)
    gl.uniform3fv(L.uF, c.f)
    gl.uniform2f(L.uK, c.kx, c.ky)
    gl.uniform4f(L.uWarp, DS_SCENE_WARP.zFoe, DS_SCENE_WARP.zPlayer, DS_SCENE_WARP.foe, DS_SCENE_WARP.player)
    gl.uniform3f(L.uView, view.sceneW, view.sceneH, view.originX)
    gl.uniform1i(L.uTex, 0)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    this.models.forEach((m, i) => {
      if (i === 1) gl.clear(gl.DEPTH_BUFFER_BIT) // les sols passent devant le paysage
      if (fx && (m.kind === 'field' ? fx.hideField : fx.hideStage[m.kind])) return
      const fade = m.kind === 'field' ? fx?.fieldFade : fx?.stageFade
      const c5 = (v: number, sh: number): number => ((v >> sh) & 31) / 31
      if (fade) gl.uniform4f(L.uFade, c5(fade.color, 0), c5(fade.color, 5), c5(fade.color, 10), fade.evy / 16)
      else gl.uniform4f(L.uFade, 0, 0, 0, 0)
      gl.uniform1f(L.uDz, m.dz)
      for (const pass of [false, true])
        for (const p of m.parts) {
          if (p.blend !== pass) continue
          if (pass) {
            gl.enable(gl.BLEND)
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            gl.depthMask(false)
          } else {
            gl.disable(gl.BLEND)
            gl.depthMask(true)
          }
          gl.uniform1f(L.uCut, pass ? 0.02 : 0.5)
          gl.uniform1f(L.uAlpha, p.alpha)
          gl.uniform1f(L.uHasTex, p.tex ? 1 : 0)
          if (p.tex) {
            const w = p.wrap // la répétition dépend du matériau
            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D, p.tex)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, WRAP(gl, w[0]))
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, WRAP(gl, w[1]))
          }
          gl.bindVertexArray(p.vao)
          gl.drawArrays(gl.TRIANGLES, 0, p.count)
        }
    })
    gl.bindVertexArray(null)
    gl.depthMask(true)
  }

  dispose(): void {
    for (const f of this.trash) f()
    this.gl.deleteProgram(this.prog)
    this.trash = []
  }
}
