// Couche WebGL2 de la vue en 3D d'Unys : elle garde sur la carte graphique les modèles et textures du décor, et dessine ce que
// shared/ds3d/fieldView et fieldPanels ont calculé. Aucune décision ici. Sans WebGL2, le constructeur échoue : image à plat.
import { FieldAtlas, type AtlasSpot } from '@shared/ds3d/fieldAtlas'
import { ANIM_SLOTS, trackAt } from '@shared/ds3d/fieldAnim'
import { actorTint, dayPart, fogStep, L_AMBIENT, L_CLEAR, L_COLOR, L_DIFFUSE, L_DIR, L_EMISSION, L_FOG, L_SPECULAR, type FieldAir } from '@shared/ds3d/fieldLight'
import { AT_COLOR, AT_EXTRA, AT_TEX, AT_UV, FIELD_STRIDE, type FieldModel, type FieldTexture } from '@shared/ds3d/fieldPack'
import { PANEL_FLOATS, type FieldPanels } from '@shared/ds3d/fieldPanels'
import type { FieldFrame, FieldWorld } from '@shared/ds3d/fieldView'
import { glProgram } from './glCompat'
import { UnysFieldEdges } from './unysFieldEdges'
import { FIELD_FS as FS, FIELD_VS as VS, PANEL_FS as PFS, PANEL_VS as PVS } from './unysFieldShaders'

const SIDE = 1024
const LAYERS = 12

export interface GpuModel {
  vao: WebGLVertexArrayObject
  buffer: WebGLBuffer
  textures: string[]
}

/** L'air du moment : lumière (L_FLOATS valeurs), brouillard de la zone, heure. */
export interface FieldSky {
  light: Float32Array
  air: FieldAir | null
  hour: number
}

export class UnysFieldGl {
  readonly gl: WebGL2RenderingContext
  private world: WebGLProgram
  private panel: WebGLProgram
  private uView: WebGLUniformLocation | null
  private uSolid: WebGLUniformLocation | null
  private u: Record<'uLight' | 'uDir' | 'uMat' | 'uFog' | 'uFogColor' | 'uShift' | 'uSpot', WebGLUniformLocation | null>
  private shift = new Float32Array(4 * (ANIM_SLOTS + 1))
  private spot = new Int32Array(4 * (ANIM_SLOTS + 1))
  private poses: WebGLBuffer
  private posesSize = 0
  private panelVao: WebGLVertexArrayObject
  private panelBuffer: WebGLBuffer
  private panelSize = 0
  private atlas = new FieldAtlas(SIDE, LAYERS)
  private atlasTex: WebGLTexture
  private spots = new Map<string, { spot: AtlasSpot; uses: number }>()
  /** Textures des panneaux, par rang. */
  readonly images: (WebGLTexture | null)[] = []
  private edges: UnysFieldEdges
  private uIds: WebGLUniformLocation | null
  private p: Record<'uTint' | 'uFog' | 'uFogColor', WebGLUniformLocation | null>
  private tint = new Float32Array(3)
  private fog = new Float32Array(4)

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 indisponible')
    this.gl = gl
    this.world = glProgram({ gl, v2: true }, VS, FS)
    this.panel = glProgram({ gl, v2: true }, PVS, PFS)
    this.uView = gl.getUniformLocation(this.world, 'uView')
    this.uSolid = gl.getUniformLocation(this.world, 'uSolid')
    const at = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(this.world, n)
    this.edges = new UnysFieldEdges(gl)
    this.uIds = at('uIds')
    const on = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(this.panel, n)
    this.p = { uTint: on('uTint'), uFog: on('uFog'), uFogColor: on('uFogColor') }
    this.u = { uLight: at('uLight'), uDir: at('uDir'), uMat: at('uMat'), uFog: at('uFog'), uFogColor: at('uFogColor'), uShift: at('uShift'), uSpot: at('uSpot') }
    this.poses = gl.createBuffer()!
    this.panelVao = gl.createVertexArray()!
    this.panelBuffer = gl.createBuffer()!
    gl.bindVertexArray(this.panelVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.panelBuffer)
    for (const [i, n, at] of [[0, 4, 0], [1, 2, 4], [2, 4, 6]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, PANEL_FLOATS * 4, at * 4)
    }
    gl.bindVertexArray(null)
    this.atlasTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlasTex)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, SIDE, SIDE, LAYERS)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  }

  hasTexture = (id: string): boolean => this.spots.has(id)
  textures = (): string[] => [...this.spots.keys()]

  addTexture(t: FieldTexture): void {
    if (this.spots.has(t.id)) return
    const { gl } = this
    const spot = this.atlas.take(t.w, t.h)
    if (!spot) throw new Error('planche des textures pleine')
    this.spots.set(t.id, { spot, uses: 0 })
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlasTex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, spot.x, spot.y, spot.layer, t.w, t.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, t.rgba)
  }

  /** Envoie un modèle, une fois pour toutes ; ses textures sont déjà là. */
  addModel(m: FieldModel): GpuModel {
    const { gl } = this
    const v = new DataView(m.vertices.buffer, m.vertices.byteOffset, m.vertices.byteLength)
    for (const t of m.textures) {
      const known = this.spots.get(t.id)
      if (!known) throw new Error(`texture ${t.id} absente`)
      for (let i = t.first; i < t.first + t.count; i++) {
        const o = i * FIELD_STRIDE + AT_TEX
        v.setUint16(o, known.spot.x, true)
        v.setUint16(o + 2, known.spot.y, true)
        v.setUint16(o + 4, known.spot.layer, true)
      }
    }
    // images des animations comprises : gardées tant que le modèle l'est
    const textures = [...new Set([...m.textures.map((t) => t.id), ...m.anims.flatMap((a) => a.flatMap((t) => t.textures ?? []))])]
    for (const id of textures) {
      const known = this.spots.get(id)
      if (!known) throw new Error(`texture ${id} absente`)
      known.uses++
    }
    const vao = gl.createVertexArray()!
    const buffer = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW)
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FIELD_STRIDE, 0)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FIELD_STRIDE, AT_UV)
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, FIELD_STRIDE, AT_COLOR)
    gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_SHORT, FIELD_STRIDE, AT_TEX)
    gl.vertexAttribDivisor(4, 1)
    gl.vertexAttribIPointer(5, 3, gl.UNSIGNED_BYTE, FIELD_STRIDE, AT_EXTRA)
    gl.bindVertexArray(null)
    return { vao, buffer, textures }
  }

  dropModel(m: GpuModel): void {
    const { gl } = this
    gl.deleteVertexArray(m.vao)
    gl.deleteBuffer(m.buffer)
    for (const id of m.textures) {
      const t = this.spots.get(id)
      if (!t || --t.uses > 0) continue
      this.atlas.give(t.spot)
      this.spots.delete(id)
    }
  }

  /** Image d'un panneau ; `rank` déjà pris : la nouvelle image la remplace. */
  setImage(rank: number, source: TexImageSource, smooth: boolean): void {
    const { gl } = this
    const tex = (this.images[rank] ??= gl.createTexture()!)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    const filter = smooth ? gl.LINEAR : gl.NEAREST
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  dropImage(rank: number): void {
    this.gl.deleteTexture(this.images[rank])
    this.images[rank] = null
  }

  draw(f: FieldFrame, world: FieldWorld<GpuModel>, panels: FieldPanels | null, sky: FieldSky): void {
    const { gl } = this
    const edges = sky.air?.edges ?? null
    this.edges.begin(edges, f.w, f.h)
    gl.viewport(0, 0, f.w, f.h)
    gl.disable(gl.CULL_FACE)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    const l = sky.light
    gl.clearColor(l[L_CLEAR] / 31, l[L_CLEAR + 1] / 31, l[L_CLEAR + 2] / 31, edges ? 0 : 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.activeTexture(gl.TEXTURE0)

    gl.bindBuffer(gl.ARRAY_BUFFER, this.poses)
    if (world.poses.length > this.posesSize) gl.bufferData(gl.ARRAY_BUFFER, (this.posesSize = world.poses.length) * 4, gl.DYNAMIC_DRAW)
    if (world.stats.poses) gl.bufferSubData(gl.ARRAY_BUFFER, 0, world.poses, 0, world.stats.poses * 3)
    this.air(sky)
    this.decor(f, world, sky, true)
    // contours : l'alpha garde l'identifiant ; le mélange ne le touche plus, un personnage plein le remet à 0
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, edges ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (panels?.vertices) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.panelBuffer)
      if (panels.data.length > this.panelSize) gl.bufferData(gl.ARRAY_BUFFER, (this.panelSize = panels.data.length) * 4, gl.DYNAMIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, panels.data, 0, panels.vertices * PANEL_FLOATS)
      this.dress(sky, f, true)
      this.runs(panels, 0, panels.over)
    }
    gl.depthMask(false)
    if (edges) gl.colorMask(true, true, true, false)
    this.decor(f, world, sky, false)
    gl.colorMask(true, true, true, true)
    this.edges.end(edges)
    if (panels && panels.size > panels.over) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.DEPTH_TEST)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.panelBuffer)
      this.dress(sky, f, false)
      this.runs(panels, panels.over, panels.size)
    }
    gl.depthMask(true)
    gl.bindVertexArray(null)
  }

  /** Lumière et brouillard, une fois par image. */
  private air({ light, air }: FieldSky): void {
    const { gl, u } = this
    gl.useProgram(this.world)
    gl.uniform3fv(u.uLight, light, L_COLOR, 12)
    gl.uniform3fv(u.uDir, light, L_DIR, 12)
    // diffus, ambiant, reflet, émission se suivent
    gl.uniform3fv(u.uMat, light, L_DIFFUSE, L_EMISSION + 3 - L_DIFFUSE)
    gl.uniform3f(u.uFogColor, light[L_FOG] / 31, light[L_FOG + 1] / 31, light[L_FOG + 2] / 31)
    const fog = air?.fog
    this.fog[0] = fog?.offset ?? 0
    this.fog[1] = fog ? fogStep(fog.slope) : 0
    this.fog[2] = air?.wBuffer ? 1 : 0
    gl.uniform4fv(u.uFog, this.fog)
  }

  /** Personnages (dans le décor) : teinte et brouillard ; noms et bulles : ni l'un ni l'autre. */
  private dress({ light, air }: FieldSky, f: FieldFrame, actors: boolean): void {
    const { gl, p, tint } = this
    gl.useProgram(this.panel)
    if (actors) actorTint(light, air?.actor, f.front, tint)
    else tint.fill(1)
    gl.uniform3fv(p.uTint, tint)
    if (actors) gl.uniform4fv(p.uFog, this.fog)
    else gl.uniform4f(p.uFog, 0, 0, 0, 0)
    gl.uniform3f(p.uFogColor, light[L_FOG] / 31, light[L_FOG + 1] / 31, light[L_FOG + 2] / 31)
  }

  /** Ce que montre chaque animation du modèle à cette image. */
  private animate(model: FieldModel, frame: number, part: number): void {
    const { shift, spot } = this
    for (let n = 0; n < model.anims.length; n++) {
      const tracks = model.anims[n]
      const t = tracks[tracks.length > 1 ? part : 0]
      const i = trackAt(t, frame)
      const o = (n + 1) * 4
      for (let k = 0; k < 4; k++) shift[o + k] = t.uv[i * 4 + k]
      const image = t.textures && this.spots.get(t.textures[i])
      spot[o] = image ? image.spot.x : 0
      spot[o + 1] = image ? image.spot.y : 0
      spot[o + 2] = image ? image.spot.layer : 0
      spot[o + 3] = image ? 1 : 0
    }
    this.gl.uniform4fv(this.u.uShift, shift, 0, (model.anims.length + 1) * 4)
    this.gl.uniform4iv(this.u.uSpot, spot, 0, (model.anims.length + 1) * 4)
  }

  private decor(f: FieldFrame, world: FieldWorld<GpuModel>, sky: FieldSky, solid: boolean): void {
    const { gl } = this
    gl.useProgram(this.world)
    gl.uniformMatrix4fv(this.uView, false, f.matrix)
    gl.uniform1f(this.uSolid, solid ? 1 : 0)
    gl.uniform1f(this.uIds, sky.air?.edges ? 1 : 0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlasTex)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.poses)
    const part = sky.air ? dayPart(sky.air.hours, sky.hour) : 1
    for (let i = 0; i < world.size; i++) {
      const lot = world.batches[i]
      const range = solid ? lot.model.solid : lot.model.clear
      if (!range.count) continue
      if (lot.model.anims.length) this.animate(lot.model, world.frame, part)
      gl.bindVertexArray(lot.gpu.vao)
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 12, lot.first * 12)
      gl.drawArraysInstanced(gl.TRIANGLES, range.first + lot.pose * (lot.model.poses?.vertices ?? 0), range.count, lot.count)
    }
  }

  private runs(panels: FieldPanels, from: number, to: number): void {
    const { gl } = this
    gl.useProgram(this.panel)
    gl.bindVertexArray(this.panelVao)
    for (let i = from; i < to; i++) {
      const run = panels.runs[i]
      const tex = this.images[run.texture]
      if (!tex) continue
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.drawArrays(gl.TRIANGLES, run.first, run.count)
    }
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
