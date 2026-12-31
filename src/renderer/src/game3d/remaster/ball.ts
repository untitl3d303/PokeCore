// Ball en « Amélioré » : l'image de la ROM agrandie à bords nets sur la surface lissée, sous une laque
// (lumière douce, reflet net, ciel et sol). Couleurs et motifs restent ceux de la ROM ; la lumière est à nous.
import type { GpuMaterial, Mon, MonHost, Piece } from '../mon'
import { MON_ATTRIBUTES, MON_VS } from '../shaders'
import { BALL_FS } from './ballGlsl'
import { Bag } from './gpu'
import { Sharpener } from './sharpen'

/** états de la puce que l'agrandissement change : il a lieu au milieu d'une image de la scène */
function keeping<T>(gl: WebGL2RenderingContext, run: () => T): T {
  const frame = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null
  const view = gl.getParameter(gl.VIEWPORT) as Int32Array
  const mask = gl.getParameter(gl.COLOR_WRITEMASK) as boolean[]
  const caps = [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.SCISSOR_TEST]
  const on = caps.map((c) => gl.isEnabled(c))
  gl.disable(gl.SCISSOR_TEST)
  try {
    return run()
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.viewport(view[0], view[1], view[2], view[3])
    gl.colorMask(mask[0], mask[1], mask[2], mask[3])
    caps.forEach((c, i) => (on[i] ? gl.enable(c) : gl.disable(c)))
  }
}

export class BallFinish {
  private bag: Bag
  private sharp: Sharpener | null = null
  private images = new Map<object, WebGLTexture>()
  private made = new Map<Mon, Map<GpuMaterial, GpuMaterial>>()
  /** la matière refaite ne marche pas sur cette puce : celle d'origine */
  private failed = false

  constructor(private host: MonHost) {
    this.bag = new Bag(host.gl)
  }

  /** les matières refaites d'un exemplaire ; null tant que la puce compile, ou si elle n'en veut pas */
  private of(mon: Mon): Map<GpuMaterial, GpuMaterial> | null {
    const known = this.made.get(mon)
    if (known) return known
    if (this.failed || !mon.pieces.length) return null
    try {
      const program = this.host.program(BALL_FS, MON_VS, BALL_FS, MON_ATTRIBUTES)
      this.sharp ??= new Sharpener(this.host.gl, this.bag)
      if (!program.ready() || !this.sharp.ready()) return null
      program.u('uView') // lève ici si la puce refuse le programme
      const out = new Map<GpuMaterial, GpuMaterial>()
      for (const piece of mon.pieces) {
        const source = piece.material
        if (out.has(source)) continue
        const rom = mon.assets.model.materials.find((m) => m.name === source.name)
        const image = mon.assets.textures[rom?.textures.find((t) => t.unit === 0)?.texture ?? '']
        if (!image) continue
        let texture = this.images.get(image)
        if (!texture) {
          const gl = this.host.gl
          const sharp = this.sharp
          texture = keeping(gl, () => sharp.run(this.bag, image, gl.REPEAT, gl.REPEAT, false))
          this.images.set(image, texture)
        }
        out.set(source, { ...source, program, source: BALL_FS, textures: [texture, source.textures[0]], rest: [source.rest[0], source.rest[0]] })
      }
      this.made.set(mon, out)
      return out
    } catch (error) {
      console.warn('Ball : matière refaite abandonnée', error)
      this.failed = true
      return null
    }
  }

  /** matière à employer pour cette pièce, ou null : celle d'origine */
  material(mon: Mon, piece: Piece): GpuMaterial | null {
    return this.of(mon)?.get(piece.material) ?? null
  }

  /** vrai quand la surface lisse et les matières refaites sont là (ou abandonnées) */
  ready(mons: Iterable<Mon>): boolean {
    let ready = true
    for (const mon of mons) if (!this.failed && (!this.of(mon) || !mon.ready)) ready = false
    return ready
  }

  forget(): void {
    this.bag.dispose()
    this.sharp = null
    this.images.clear()
    this.made.clear()
  }
}
