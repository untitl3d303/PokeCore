// Une séquence 3D courte dessinée image par image : les modèles (caméra à 128, ouverture 40°) puis les particules
// (leur propre caméra, à 4, ouverture 90°), sur fond transparent. Le moteur de particules est celui des combats.
import { parseAnim } from '@shared/ds3d/anim'
import { drawParticles, type Quad } from '@shared/dsEffect/particleDraw'
import { ParticleSystem } from '@shared/dsEffect/particles'
import { parseSpa, type Spa } from '@shared/dsEffect/spa'
import { stillCamera, type CutinData } from '@shared/unysCutin'
import { demoViewProjection, type DemoData } from '@shared/unysDemo'
import { glProgram } from './glCompat'
import { UnysDemoGl } from './unysDemoGl'

export const CUTIN_FPS = 30
const MAX_FRAMES = 660
const TAIL = 150 // particules sans fin : pas plus longtemps après les modèles
const FAR = 828
const VS = `#version 300 es
in vec3 aPos; in vec2 aUv; in vec4 aColor; uniform mat4 uView; out vec2 vUv; out vec4 vColor;
void main() { vUv = aUv; vColor = aColor; gl_Position = uView * vec4(aPos, 1.0); }`
const FS = `#version 300 es
precision mediump float;
in vec2 vUv; in vec4 vColor; uniform sampler2D uTex; out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vUv) * vColor;
  if (c.a < 0.02) discard;
  outColor = c;
}`

export class UnysCutinGl {
  private models: UnysDemoGl
  private gl: WebGL2RenderingContext
  private program: WebGLProgram
  private buffer: WebGLBuffer
  private textures: WebGLTexture[] = []
  private spa: Spa | null
  private sys: ParticleSystem | null
  private done = -1
  /** Images que durent les modèles ; les particules peuvent finir après. */
  readonly length: number

  constructor(canvas: HTMLCanvasElement, private data: CutinData) {
    this.length = Math.max(1, ...data.units.flatMap((u) => u.anims.map((a) => parseAnim(a)?.frames ?? 0)))
    const demo: DemoData = {
      // entrée en combat : la console la voit sans perspective (128x96) ; ici de loin avec un angle étroit
      camera: stillCamera(this.length, data.flat ? FAR : 128),
      units: data.units,
      cmds: [], endCmds: [], fps: CUTIN_FPS, fovy: data.flat ? (2 * Math.atan(48 / FAR) * 180) / Math.PI : 40, near: data.flat ? 16 : 1, far: data.flat ? 4096 : 1024, clear: 0,
      swaps: data.swaps,
      fadeIn: { white: false, frames: 0 }, fadeOut: { white: false, frames: 0 }, light: null,
      over: true
    }
    this.models = new UnysDemoGl(canvas, demo)
    const gl = (this.gl = canvas.getContext('webgl2')!)
    this.program = glProgram({ gl, v2: true }, VS, FS, ['aPos', 'aUv', 'aColor'])
    this.buffer = gl.createBuffer()!
    this.spa = data.particles ? parseSpa(data.particles) : null
    this.sys = this.spa ? new ParticleSystem(this.spa) : null
  }

  /** Vrai quand les modèles et les particules ont fini. */
  over(f: number): boolean {
    if (f >= MAX_FRAMES || f >= this.length + TAIL) return true
    const emitted = !this.sys || f > Math.max(...this.data.particleDelay)
    return f >= this.length && emitted && !this.sys?.emitters.length
  }

  draw(f: number): void {
    this.models.draw(Math.min(f, this.length - 1))
    const { sys, spa } = this
    if (!sys || !spa) return
    while (this.done < f) {
      this.done++
      spa.resources.slice(0, 2).forEach((_, i) => {
        if (this.data.particleDelay[i] === this.done) sys.createEmitter(i, [0, 0, 0])
      })
      sys.update()
    }
    this.particles(spa, drawParticles(sys, [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -4]]))
  }

  private texture(spa: Spa, i: number): void {
    const { gl } = this
    if (this.textures[i]) return gl.bindTexture(gl.TEXTURE_2D, this.textures[i])
    const t = spa.textures[i]
    gl.bindTexture(gl.TEXTURE_2D, (this.textures[i] = gl.createTexture()!))
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    const wrap = (rep: boolean, flip: boolean): number => (flip ? gl.MIRRORED_REPEAT : rep ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(t.repeatS, t.flipS))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(t.repeatT, t.flipT))
  }

  private particles(spa: Spa, quads: Quad[]): void {
    const { gl } = this
    gl.useProgram(this.program)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uView'), false, demoViewProjection([0, 0, 4], [0, 0, 0], 90, 4 / 3, 1, 900))
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (const [i, n, at] of [[0, 3, 0], [1, 2, 3], [2, 4, 5]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at * 4)
    }
    for (const q of quads) {
      if (!spa.textures[q.texture]?.w) continue
      this.texture(spa, q.texture)
      const [r, g, b] = q.color
      const data = [0, 1, 2, 0, 2, 3].flatMap((k) => [...q.v[k], ...q.uv[k], r / 31, g / 31, b / 31, q.alpha / 31])
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }
  }

  dispose(): void {
    for (const t of this.textures) if (t) this.gl.deleteTexture(t)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.program)
    this.models.dispose()
  }
}
