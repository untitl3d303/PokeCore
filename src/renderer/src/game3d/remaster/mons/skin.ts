// Un {#Mon} refait : un second exemplaire du modèle (matières, couleurs de sommets, textures nettes) qui suit
// l'original image par image. Le rendu de la console ne le voit jamais.
import type { Material } from '../../../../../shared/n3ds/types'
import type { Program } from '../../glcore'
import { Mon, type Glow, type GpuMaterial, type MonHost, type Piece } from '../../mon'
import type { FrameInput, Renderer } from '../../renderer'
import { MON_VS } from '../../shaders'
import type { MonAssets } from '../../types'
import { aura, fire } from './aura'
import { cuire } from './bake'
import { graft, type Surface, type Variants } from './glsl/graft'
import { drawShells, prepareSolids } from './passes'
import { SHELLS } from './shells'
import { drawShadow, type ShadowMap } from './shadow'
import type { Images, Prepared, Subject } from './types'
import { bind, recipe } from './uniforms'
import { feuilles, typeMatiere } from './zones'

export type SkinAssets = MonAssets & Subject

export interface Extra extends Variants {
  type: string
  cooked?: WebGLTexture[]
  mask?: WebGLTexture
  skinColour?: number[]
}

/** textures et plumes gardées à part : libérées avec le modèle */
export class SkinMon extends Mon {
  declare private extras?: Map<GpuMaterial, Extra>
  declare private info?: Surface
  declare private variants?: Variants | null
  private owned: WebGLTexture[] = []
  readonly noOutline = true
  /** couche de fourrure en cours de dessin (0 : le corps) */
  shell = 0
  /** allègement : part des couches gardées, ombre portée */
  detail = { shells: 1, shadow: true }
  shadow: ShadowMap | null = null
  /** chauffe : seul ce morceau est dessiné (undefined : tous) */
  only?: Piece | null
  /** mémoires des passes (lampes, foyers, attaches d'ailes, masques) */
  readonly memo: Record<string, unknown> = {}

  constructor(
    host: MonHost,
    id: string,
    assets: SkinAssets,
    readonly data: Prepared,
    /** textures de la ROM, telles quelles */
    readonly raw: Images
  ) {
    super(host, id, assets)
  }

  /** pas de montage d'un bloc : montage() le fait en étapes */
  protected upload(): void {}

  *montage(): Generator<boolean> {
    yield* this.assemble()
    // un masque que personne ne relit plus devient une matière pleine
    if (this.type !== 'spectre') for (const p of this.pieces) if (p.material.pass === 'mask' && p.material.lit) p.material.pass = 'opaque'
    if (this.type === 'spectre') for (const p of this.pieces) if (p.material.lit && !/iris/i.test(p.material.name)) p.material.pass = 'opaque'
    void this.requestSmooth()
  }

  get gl(): WebGL2RenderingContext {
    return this.host.gl
  }

  get subject(): SkinAssets {
    return this.assets as SkinAssets
  }

  get type(): string {
    return this.data.type
  }

  extra(m: GpuMaterial): Extra | undefined {
    return this.extras?.get(m)
  }

  protected programFor(source: string): Program {
    this.variants = null
    if (!this.info || !source.includes('color*=uTint;')) return super.programFor(source)
    this.variants = graft((k, v, f, a) => this.host.program(k, v, f, a), MON_VS, source, this.info)
    return this.variants.body
  }

  protected material(m: Material, cache: Map<string, WebGLTexture>): GpuMaterial {
    const a = this.subject
    const type = typeMatiere(a, m.name)
    const num = a.__num ?? 0
    const paras = /paras/i.test(m.name)
    this.info = {
      type,
      paras,
      eye: (/eye|iris/i.test(m.name) && !/^body/i.test(m.name)) || paras,
      mouth: /mouth|tongue/i.test(m.name),
      // pierre peinte sur le corps
      gem: type === 'peau' && [302, 480, 481, 482].includes(num) ? num : 0,
      bigGem: /diavco/i.test(m.name) && num === 302
    }
    const g = super.material(m, cache)
    const v = this.variants ?? { body: g.program, shell: null, back: null }
    ;(this.extras ??= new Map()).set(g, { ...v, type })
    return g
  }

  /** tous les programmes compilés et la surface lissée : on peut le montrer sans bloquer l'écran */
  get compiled(): boolean {
    return this.ready && [...(this.extras?.values() ?? [])].every((e) => e.body.ready() && (e.shell?.ready() ?? true) && (e.back?.ready() ?? true))
  }

  /** prépare une fois les textures relues à chaque point ; rend faux tant qu'il en reste */
  bakeNext(): boolean {
    for (const p of this.pieces) {
      const m = p.material
      const x = this.extra(m)
      if (!x || !m.lit || x.cooked) continue
      x.cooked = []
      const how = recipe(this, m, x)
      if (!how) continue
      const material = this.assets.model.materials.find((k) => k.name === m.name)!
      const unit = material.textures.find((k) => k.unit === 0) ?? material.textures[0]
      const image = unit && this.assets.textures[unit.texture]
      if (!image) continue
      x.cooked = cuire(this.gl, m.textures[0], how, image.width / 2, image.height / 2, this.owned)
      return false
    }
    return true
  }

  addFeathers(): void {
    for (const [at, mesh] of this.data.feathers) {
      const p = this.pieces[at]
      this.pieces.push({ mesh: p.mesh, material: p.material, palette: new Float32Array(p.sub.bones.length * 12), base: this.vertexArray(mesh, [mesh.uv]), smooth: null, feather: true, sub: { ...p.sub, ...mesh, indices: mesh.indices as unknown as Uint16Array, uvs: [mesh.uv], vertexCount: mesh.positions.length / 3 } })
    }
  }

  keep(t: WebGLTexture): WebGLTexture {
    this.owned.push(t)
    return t
  }

  /** suit l'original : même mouvement, même place */
  follow(of: Mon): void {
    this.animator = of.animator
    this.matrix = of.matrix
    this.place = of.place
    this.flash = of.flash
    this.bounds = of.bounds
  }

  visiblePieces(): Piece[] {
    const type = this.type
    const num = this.subject.__num ?? 0
    return super.visiblePieces().filter((p) => {
      const m = p.material
      if (this.only !== undefined && p !== this.only) return false
      if (p.feather && type !== 'plumes') return false
      if (m.pass === 'masked' || (m.pass === 'mask' && !(type === 'spectre' && m.lit))) return false
      if (/^Pokabu_Tail/.test(m.name) || (num === 796 && /^GlowInc/.test(m.name)) || (num === 189 && /^BodyB$/.test(m.name))) return false
      return !(num < 182 && num > 169 && /Chonchi?e?Non|ChoncheNon|^BodyInc|Pokabu_Tail/.test(m.name))
    })
  }

  drawPiece(piece: Piece, program: Program, smooth: boolean): number {
    const gl = this.gl
    const card = program.u('uCarte')
    if (card) gl.uniform1f(card, piece.feather ? 1 : 0)
    if (!piece.feather) return super.drawPiece(piece, program, smooth)
    // plume vue par son envers : cachée (sinon le dessous d'une aile mince traverse le dessus)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.FRONT)
    const n = super.drawPiece(piece, program, smooth)
    // l'état de la matière est remis sans interroger la carte (une question par morceau bloquait le JS) ;
    // les ombres, qui dessinent sans rien cacher, coupent avant chaque morceau
    const cull = piece.material.state.cull
    gl.cullFace(cull === 'front' ? gl.FRONT : gl.BACK)
    if (cull === 'none') gl.disable(gl.CULL_FACE)
    return n
  }

  beforeFrame(f: FrameInput, r: Renderer): void {
    if (this.detail.shadow) this.shadow = drawShadow(this, f, r, this.shadow)
  }

  bindExtra(f: FrameInput, r: Renderer, m: GpuMaterial, mode: number): void {
    const x = this.extra(m)
    if (x && m.lit) bind(this, f, r, m, x, mode)
  }

  beforeSolids(f: FrameInput, r: Renderer, glow: Glow): void {
    this.shell = 0
    prepareSolids(this, f, r, glow)
  }

  afterSolids(f: FrameInput, r: Renderer, glow: Glow): void {
    const fur = SHELLS[this.type] ? this.type : this.pieces.some((p) => this.extra(p.material)?.type === 'coton') ? 'coton' : ''
    if (fur) drawShells(this, fur, f, r, glow)
  }

  afterHalo(f: FrameInput, r: Renderer): void {
    fire(this, f, r)
  }

  aura(f: FrameInput): void {
    aura(this, f)
  }

  /** le corps d'un autre type que feuille garde sa recette */
  leafy(name: string): number {
    return feuilles(this.subject, name)
  }

  dispose(): void {
    for (const t of this.owned.splice(0)) this.gl.deleteTexture(t)
    if (this.shadow) {
      this.gl.deleteTexture(this.shadow.texture)
      this.gl.deleteFramebuffer(this.shadow.framebuffer)
      this.shadow = null
    }
    super.dispose()
  }
}
