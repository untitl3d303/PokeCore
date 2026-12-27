// Particules de Platine en WebGL, sur une toile de 192 lignes, plus large que l'écran de la console (GL_PAD de chaque
// côté : en 16/9 les gerbes ne sont pas coupées à l'ancien bord), posée par-dessus l'image composée
// (mêmes pixels, donc tous égaux ; bien plus rapide que le dessin logiciel quand elles couvrent l'écran).
import { particleQuads } from '@shared/gen4Effect/draw'
import type { SpaTexture } from '@shared/dsEffect/spa'
import type { G4BallState } from '@shared/gen4Effect/ball'

const VERT = `attribute vec2 p; attribute vec2 t; attribute vec4 c; varying vec2 vt; varying vec4 vc;
void main() { vt = t; vc = c; gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `precision mediump float; uniform sampler2D s; varying vec2 vt; varying vec4 vc;
void main() { vec4 x = texture2D(s, vt) * vc; gl_FragColor = vec4(x.rgb * x.a, x.a); }`
const STRIDE = 8
export const GL_PAD = 128
const SCALE = 4096 / 172

/** Toiles rendues, prêtes à resservir : le navigateur limite le nombre de contextes WebGL vivants. */
const free: Gen4ParticleGl[] = []

/** Une toile de particules (à rendre par `release`). */
export function takeParticleGl(): Gen4ParticleGl {
  for (let old = free.pop(); old; old = free.pop()) if (!old.lost) return old
  const canvas = document.createElement('canvas')
  canvas.width = 256 + 2 * GL_PAD
  canvas.height = 192
  return new Gen4ParticleGl(canvas)
}

export class Gen4ParticleGl {
  private readonly gl: WebGLRenderingContext
  private readonly buffer: WebGLBuffer
  private readonly textures = new Map<SpaTexture, WebGLTexture>()
  private data = new Float32Array(6 * STRIDE * 256)

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('WebGL indisponible')
    this.gl = gl
    const program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, source)
      gl.compileShader(sh)
      gl.attachShader(program, sh)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('programme WebGL refusé')
    gl.useProgram(program)
    this.buffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    let offset = 0
    for (const [name, size] of [['p', 2], ['t', 2], ['c', 4]] as const) {
      const at = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4)
      offset += size
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  private texture(t: SpaTexture): WebGLTexture {
    let out = this.textures.get(t)
    if (out) return out
    const gl = this.gl
    out = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, out)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
    const wrap = (repeat: boolean, mirror: boolean): number => (!repeat ? gl.CLAMP_TO_EDGE : mirror ? gl.MIRRORED_REPEAT : gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(t.repeatS, t.flipS))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(t.repeatT, t.flipT))
    this.textures.set(t, out)
    return out
  }

  draw(systems: G4BallState['particles']): void {
    const gl = this.gl
    gl.clear(gl.COLOR_BUFFER_BIT)
    for (const { sys, flip } of systems) {
      const side = flip ? -1 : 1
      const quads = particleQuads(sys)
      if (quads.length * 6 * STRIDE > this.data.length) this.data = new Float32Array(quads.length * 6 * STRIDE * 2)
      let n = 0
      let bound: SpaTexture | null = null
      const flush = (): void => {
        if (!n || !bound) return
        gl.bindTexture(gl.TEXTURE_2D, this.texture(bound))
        gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, n), gl.STREAM_DRAW)
        gl.drawArrays(gl.TRIANGLES, 0, n / STRIDE)
        n = 0
      }
      for (const q of quads) {
        const tex = sys.spa.textures[q.texture]
        if (!tex) continue
        if (tex !== bound) flush()
        bound = tex
        for (const i of [0, 1, 2, 0, 2, 3]) {
          this.data.set(
            [(q.v[i][0] * SCALE * side) / (128 + GL_PAD), (q.v[i][1] * SCALE * side) / 96, q.uv[i][0], q.uv[i][1], q.color[0] / 31, q.color[1] / 31, q.color[2] / 31, q.alpha / 31],
            n
          )
          n += STRIDE
        }
      }
      flush()
    }
  }

  get lost(): boolean {
    return this.gl.isContextLost()
  }

  /** Rend la toile : textures libérées, image effacée, contexte gardé pour l'animation suivante. */
  release(): void {
    for (const t of this.textures.values()) this.gl.deleteTexture(t)
    this.textures.clear()
    this.gl.clear(this.gl.COLOR_BUFFER_BIT)
    this.canvas.remove()
    free.push(this)
  }
}
