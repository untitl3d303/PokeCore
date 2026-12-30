// Un {#Mon} dans la scène : son état (mouvement, placement) et ses ressources sur la carte graphique.
import { Animator } from './animator'
import { stagesFrom } from '../../../shared/n3ds/gfShader'
import { Scope, type Program } from './glcore'
import { applyState, materialState, passOf, type MaterialState, type Pass } from './materialState'
import { anchorBone, centroid, posedBounds, smoothPart, type Bounds } from './monData'
import { placement } from './math3d'
import type { SmoothResult } from './subdivide'
import type { Smoother } from './smoother'
import { fragmentGlsl, usesLight } from './tevGlsl'
import { MON_ATTRIBUTES, MON_VS } from './shaders'
import type { FrameInput, Renderer } from './renderer'
import type { Anchor, DecorTexture, MonAssets, MonPlacement, PlayOptions, Vec3 } from './types'
import type { FragmentShader } from '../../../shared/n3ds/gfShader'
import type { Material, SubMesh, Texture } from '../../../shared/n3ds/types'

const WHITE: DecorTexture = { width: 1, height: 1, rgba: new Uint8Array([255, 255, 255, 255]) }
/** utilisé quand le paquet de shaders ne contient pas celui de la matière : texture 0 telle quelle */
const PLAIN: FragmentShader = {
  name: '',
  bufferUpdate: 0,
  bufferColor: [0, 0, 0, 0],
  stages: [{ src: [3, 3, 3], srcA: [3, 3, 3], op: [0, 0, 0], opA: [0, 0, 0], combine: 0, combineA: 0, color: [0, 0, 0, 0], scale: 1, scaleA: 1 }]
}

export interface GpuMaterial {
  /** découpe adoucie par alpha vers couverture (décor) */
  coverage: boolean
  name: string
  program: Program
  /** source du nuanceur de fragment (un décor refait la prolonge) */
  source: string
  state: MaterialState
  pass: Pass
  lit: boolean
  textures: WebGLTexture[]
  rest: number[][]
  colors: Float32Array
  buffer: number[]
  phong: [number, number]
  rim: [number, number]
}

export type Glow = { position: Vec3; color: Vec3 } | null

export interface Piece {
  mesh: string
  sub: SubMesh
  material: GpuMaterial
  palette: Float32Array
  base: { vao: WebGLVertexArrayObject; count: number; type: number }
  smooth: { vao: WebGLVertexArrayObject; count: number; type: number } | null
  /** plume ajoutée par les matières refaites */
  feather?: boolean
}

export interface MonHost {
  gl: WebGL2RenderingContext
  /** un programme par source de fragment, partagé entre les {#Mon} */
  program(key: string, vs: string, fs: string, attributes: string[]): Program
  smoother: Smoother
  changed(): void
}

export class Mon {
  animator: Animator
  assets: MonAssets
  place: Required<MonPlacement> = { position: [0, 0, 0], yaw: 0, scale: 1 }
  matrix: Float32Array = placement([0, 0, 0], 0, 1)
  bounds: Bounds
  pieces: Piece[] = []
  private scope: Scope
  private smoothed: { solid: SmoothResult | null; fx: SmoothResult | null } = { solid: null, fx: null }
  private gone = false
  visible = true
  /** cachés un instant, sans toucher à `visible` : par l'effet en cours, par le clignotement d'un coup reçu */
  masked = false
  blink = false
  get shown(): boolean {
    return this.visible && !this.masked && !this.blink
  }
  /** voile de couleur posé par un effet : rouge, vert, bleu, force */
  flash: number[] = [0, 0, 0, 0]
  /** vitesse des mouvements imposée par un effet */
  timeScale = 1

  constructor(
    protected host: MonHost,
    readonly id: string,
    assets: MonAssets,
    place: MonPlacement = {},
    /** couche d'un décor : matières lues dans leurs registres, ni lissage ni éclairage */
    readonly stage = false,
    /** modèle d'effet éclairé par une lampe neutre */
    private lamp = false
  ) {
    this.assets = assets
    this.animator = new Animator(assets.model, assets.motions)
    this.animator.play(0, { fade: 0 })
    this.animator.blink = !stage
    this.bounds = stage ? { center: [0, 0, 0], radius: 0, height: 0, bottom: 0 } : posedBounds(assets.model, this.animator, [0, 12, 24, 36])
    this.setPlacement(place)
    this.scope = new Scope(host.gl)
    this.upload()
    // un montage remis à plus tard (matière refaite) demande sa surface lisse lui-même
    if (!stage && this.pieces.length) void this.requestSmooth()
  }

  setPlacement(place: MonPlacement): void {
    this.place = { ...this.place, ...place }
    this.matrix = placement(this.place.position, this.place.yaw, this.place.scale)
  }

  play(slot: number, options?: PlayOptions): boolean {
    return this.animator.play(slot, options)
  }

  /** vrai quand la surface lisse est prête (ou jugée inutile) */
  get ready(): boolean {
    return !!this.smoothed.solid
  }

  /** résultat du lissage, pour le diagnostic */
  get smoothing(): SmoothResult | null {
    return this.smoothed.solid
  }

  /** textures chromatiques ou normales, sans recharger le modèle */
  setTextures(textures: Record<string, Texture>): void {
    this.assets = { ...this.assets, textures }
    this.restore()
  }

  /** recrée tout ce qui vit sur la carte graphique (textures changées, contexte perdu) */
  restore(): void {
    this.scope.dispose()
    this.scope = new Scope(this.host.gl)
    this.upload()
    this.applySmooth()
  }

  protected material(m: Material, cache: Map<string, WebGLTexture>): GpuMaterial {
    const shading = this.assets.shading
    const reg = m.registers
    const rom = this.stage
      ? { name: m.fragmentShader, stages: stagesFrom(reg), bufferUpdate: ((reg[0xe0] ?? 0) >>> 8) & 0xff, bufferColor: [0, 0, 0, 0] as [number, number, number, number] }
      : (shading.shaders.find((s) => s.name === m.fragmentShader) ?? PLAIN)
    const shader = rom
    const link = this.stage ? { bump: -1, assign: [0, 1, 2, 3, 4, 5] } : shading.materials[m.name]
    const state = materialState(m.registers)
    // rangées par unité de la puce (0 à 2)
    const units = [0, 1, 2].map((k) => m.textures.find((u) => u.unit === k) ?? (this.stage ? undefined : m.textures[k]))
    while (units.length && !units[units.length - 1]) units.pop()
    // Découpe d'une flamme (matière qui écrit le masque) : la console teste « alpha > 0 », mais aux bords de la forme
    // l'échantillonnage va chercher le bord opposé de la texture répétée (jusqu'à la moitié), ce qui dessinait des
    // pointillés le long du maillage. Seuil à la moitié (à nous) : le contour exact de la forme
    const flame = passOf(state) === 'mask' && this.assets.model.materials.some((x) => {
      const inside = materialState(x.registers)
      return passOf(inside) === 'masked' && inside.stencil?.ref === state.stencil?.ref
    })
    // un masque que personne ne relit (le corps de Matoufeu) reste une matière pleine : sinon sa couleur n'est pas écrite
    const pass = passOf(state) === 'mask' && !flame ? 'opaque' : passOf(state)
    // feuillages et grilles découpés : la console coupe net, « Amélioré » lisse le bord
    const coverage = this.stage && !state.blend && (state.alphaTest?.func === 6 || state.alphaTest?.func === 7)
    const source = fragmentGlsl(shader, { coverage, bump: link?.bump ?? -1, assign: link?.assign ?? null, alphaTest: flame ? { func: 6, ref: 128 } : state.alphaTest, textures: units.length, stage: this.stage, lamp: this.lamp })
    const wrap = (v: number): DecorTexture['wrapU'] => (v === 2 ? 'repeat' : v === 3 ? 'mirror' : 'clamp')
    const textures = units.map((u) => {
      if (!u) {
        let white = cache.get('')
        if (!white) cache.set('', (white = this.scope.texture(WHITE, false)))
        return white
      }
      const key = `${u.texture}/${u.wrapU}/${u.wrapV}`
      let t = cache.get(key)
      if (!t) {
        const image = this.assets.textures[u.texture]
        cache.set(key, (t = this.scope.texture(image ? { ...image, wrapU: wrap(u.wrapU), wrapV: wrap(u.wrapV) } : WHITE, !!image)))
      }
      return t
    })
    const colors = new Float32Array(24)
    m.colors.slice(0, 6).forEach((c, i) => c.forEach((v, k) => (colors[i * 4 + k] = v / 255)))
    return {
      name: m.name,
      program: this.programFor(source),
      source,
      state,
      pass,
      coverage,
      lit: usesLight(shader),
      textures,
      rest: units.map((u) => (u ? [u.scale[0], u.scale[1], u.rotation, u.translation[0], u.translation[1]] : [1, 1, 0, 0, 0])),
      colors,
      buffer: this.stage ? [0, 8, 16, 24].map((s) => (((reg[0xfd] ?? 0) >>> s) & 255) / 255) : (m.colors[9] ?? [0, 0, 0, 0]).map((v) => v / 255),
      phong: [m.phongPower, m.phongScale],
      rim: [m.rimPower, m.rimScale]
    }
  }

  protected programFor(source: string): Program {
    return this.host.program(source, MON_VS, source, MON_ATTRIBUTES)
  }

  // Points d’accroche des matières refaites (remaster/mons) : le rendu de la console ne fait rien ici.
  /** pas de trait de contour autour de lui */
  readonly noOutline: boolean = false
  visiblePieces(): Piece[] {
    return this.pieces.filter((p) => !this.animator.hidden(p.mesh))
  }
  beforeFrame(_f: FrameInput, _r: Renderer): void {}
  bindExtra(_f: FrameInput, _r: Renderer, _m: GpuMaterial, _mode: number): void {}
  beforeSolids(_f: FrameInput, _r: Renderer, _glow: Glow): void {}
  afterSolids(_f: FrameInput, _r: Renderer, _glow: Glow): void {}
  afterHalo(_f: FrameInput, _r: Renderer): void {}
  aura(_f: FrameInput, _r: Renderer): void {}

  /** un maillage de plus dans les ressources de ce modèle (décor refait) */
  vertexArray(s: { positions: Float32Array; normals: Float32Array | null; tangents: Float32Array | null; uv: Float32Array | null; colors: Float32Array | null; boneIndices: Uint8Array; boneWeights: Float32Array; indices: Uint16Array | Uint32Array }, uvs: (Float32Array | null)[] = []): Piece['base'] {
    const count = s.positions.length / 3
    const colors = s.colors ?? new Float32Array(count * 4).fill(1)
    const vao = this.scope.mesh(
      [
        [s.positions, 3],
        [s.normals ?? new Float32Array(count * 3), 3],
        s.tangents ? [s.tangents, 4] : [new Float32Array(count * 3), 3],
        [s.uv ?? new Float32Array(count * 2), 2],
        [colors, 4],
        [s.boneIndices, 4, this.host.gl.UNSIGNED_BYTE],
        [s.boneWeights, 4],
        uvs[1] ? [uvs[1], 2] : null,
        uvs[2] ? [uvs[2], 2] : null
      ],
      s.indices
    )
    return { vao, count: s.indices.length, type: s.indices instanceof Uint32Array ? this.host.gl.UNSIGNED_INT : this.host.gl.UNSIGNED_SHORT }
  }

  protected upload(): void {
    for (const _ of this.assemble());
  }

  /** le montage sur la carte, morceau par morceau : rend vrai après l'envoi d'une texture */
  protected *assemble(): Generator<boolean> {
    const cache = new Map<string, WebGLTexture>()
    const materials = new Map<string, GpuMaterial>()
    for (const m of this.assets.model.materials) {
      const before = cache.size
      materials.set(m.name, this.material(m, cache))
      yield cache.size !== before
    }
    this.pieces = []
    // un matériau qui écrit dans le masque sans que rien ne s'y dessine est un corps ordinaire
    const fire = [...materials.values()].some((m) => m.pass === 'masked')
    for (const m of materials.values()) if (m.pass === 'mask' && (!fire || this.stage)) m.pass = 'opaque'
    for (const mesh of this.assets.model.meshes)
      for (const sub of mesh.subMeshes) {
        const material = materials.get(sub.material)
        if (material) this.pieces.push({ mesh: mesh.name, sub, material, palette: new Float32Array(sub.bones.length * 12), base: this.vertexArray(smoothPart(sub), sub.uvs), smooth: null })
        yield false
      }
  }

  private groups(): { solid: Piece[]; fx: Piece[] } {
    return { solid: this.pieces.filter((p) => p.material.lit), fx: this.pieces.filter((p) => !p.material.lit) }
  }

  protected async requestSmooth(): Promise<void> {
    const groups = this.groups()
    for (const key of ['fx', 'solid'] as const) {
      const result = await this.host.smoother.run(groups[key].map((p) => smoothPart(p.sub)))
      if (this.gone) return
      this.smoothed[key] = result ?? { level: 1, parts: [], flipped: 0, fallback: 'none' }
    }
    this.applySmooth()
    this.host.changed()
  }

  private applySmooth(): void {
    const groups = this.groups()
    for (const key of ['solid', 'fx'] as const) {
      const result = this.smoothed[key]
      if (!result || result.level <= 1) continue
      groups[key].forEach((piece, i) => {
        piece.smooth = this.vertexArray(result.parts[i])
      })
    }
  }

  private palette(piece: Piece): Float32Array {
    const skin = this.animator.skin
    piece.sub.bones.forEach((bone, i) => piece.palette.set(skin.subarray(bone * 12, bone * 12 + 12), i * 12))
    return piece.palette
  }

  /** dessine la géométrie d'une pièce avec le programme en cours (les uniformes de la pièce compris) */
  drawPiece(piece: Piece, program: Program, smooth: boolean): number {
    const gl = this.host.gl
    const mesh = (smooth && piece.smooth) || piece.base
    gl.uniform4fv(program.u('uBones'), this.palette(piece))
    gl.bindVertexArray(mesh.vao)
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0)
    return mesh.count / 3
  }

  /** textures, constantes et état d'une matière */
  useMaterial(m: GpuMaterial): void {
    const gl = this.host.gl
    const p = m.program
    const a: number[] = [], b: number[] = []
    const t = new Float32Array(5)
    for (let k = 0; k < 3; k++) {
      if (m.textures[k]) {
        gl.activeTexture(gl.TEXTURE0 + k)
        gl.bindTexture(gl.TEXTURE_2D, m.textures[k])
        gl.uniform1i(p.u('uTex' + k), k)
        this.animator.textureTransform(m.name, k, m.rest[k], t)
      } else t.set([1, 1, 0, 0, 0])
      const [sx, sy, rot, tx, ty] = t
      const c = Math.cos(rot), s = Math.sin(rot)
      a.push(c * sx, -s * sy, -c * sx * tx + s * sy * ty)
      b.push(s * sx, c * sy, -s * sx * tx - c * sy * ty)
    }
    gl.uniform3fv(p.u('uUvA'), a)
    gl.uniform3fv(p.u('uUvB'), b)
    const colors = m.colors.slice()
    this.animator.colors(m.name, colors)
    gl.uniform4fv(p.u('uK'), colors)
    gl.uniform4fv(p.u('uBuffer'), m.buffer)
    gl.uniform2fv(p.u('uPhong'), m.phong)
    gl.uniform2fv(p.u('uRim'), m.rim)
    applyState(gl, m.state)
  }

  /** lueur des flammes : position (monde) et couleur, null sans flamme visible */
  glow(): { position: Vec3; color: Vec3 } | null {
    let x = 0, y = 0, z = 0, n = 0
    let color: Vec3 | null = null
    for (const piece of this.pieces) {
      if (this.animator.hidden(piece.mesh)) continue
      if (piece.material.pass === 'mask') centroid(piece.sub, this.animator.skin, 4, (a, b, c) => { x += a; y += b; z += c; n++ })
      if (piece.material.pass === 'masked' && !color) {
        const assign = this.assets.shading.materials[piece.material.name]?.assign ?? [0, 1]
        const k = piece.material.colors
        color = [0, 1, 2].map((i) => (k[assign[0] * 4 + i] + k[assign[1] * 4 + i]) / 2) as Vec3
      }
    }
    if (!n || !color) return null
    const m = this.matrix
    const p: Vec3 = [x / n, y / n, z / n]
    return { position: [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) as Vec3, color }
  }

  /** point d'ancrage dans le monde */
  anchorWorld(anchor: Anchor): Vec3 {
    const bone = anchorBone(this.assets.model, anchor)
    const m = this.matrix
    let p: Vec3 = this.bounds.center
    if (anchor === 'feet') p = [this.bounds.center[0], this.bounds.bottom, this.bounds.center[2]]
    else if (bone >= 0) p = [this.animator.world[bone * 12 + 3], this.animator.world[bone * 12 + 7], this.animator.world[bone * 12 + 11]]
    return [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) as Vec3
  }

  release(): void {
    this.scope.dispose()
    this.pieces = []
  }

  dispose(): void {
    this.gone = true
    this.scope.dispose()
    this.pieces = []
  }
}
