// Une image de la scène : ombres, profondeur pour le contour, scène antialiasée, composition.
import { Decor } from './decor'
import { Scope, type Program } from './glcore'
import { mul, transform } from './math3d'
import type { GpuMaterial, Mon, MonHost, Piece } from './mon'
import { applyState, materialState } from './materialState'
import { BACKGROUND_FS, COMPOSE_FS, GROUND_FS, GROUND_VS, HALO_FS, HALO_VS, MON_ATTRIBUTES, MON_VS, QUAD_VS, SHADOW_VS, WHITE_FS } from './shaders'
import { createShadowTarget, createTargets, shadowCell, SHADOW_SIZE, type Targets } from './targets'
import type { StageView } from './stageView'
import type { Lighting, Quality, Vec3 } from './types'

export interface FrameInput {
  mons: Mon[]
  decor: Decor | null
  stage: StageView | null
  view: Float32Array
  projection: Float32Array
  eye: Vec3
  near: number
  far: number
  /** distance de la caméra à sa cible */
  distance: number
  time: number
  quality: Quality
  background: [Vec3, Vec3]
  lighting: Lighting
  groundY: number
  effects: () => void
  veil?: [number, number, number, number]
  /** un effet joue : pas de contour sur ce qu'il blanchit */
  burn?: boolean
}

/** opaque sans rien d'autre : sert aux passes d'ombre et de profondeur */
const DEPTH_STATE = materialState({ 0x40: 2, 0x107: 0x1f51 })

export class Renderer implements Pick<MonHost, 'gl' | 'program'> {
  private scope: Scope
  private targetScope: Scope
  targets: Targets | null = null
  private programs = new Map<string, Program>()
  private shadow!: { framebuffer: WebGLFramebuffer; texture: WebGLTexture }
  /** petite cible aux formats de la vraie, pour la chauffe d'un modèle */
  private spare: Targets | null = null
  private quad!: WebGLVertexArrayObject
  fixed!: { shadow: Program; mask: Program; ground: Program; background: Program; compose: Program; halo: Program }
  triangles = 0

  constructor(readonly gl: WebGL2RenderingContext) {
    this.scope = new Scope(gl)
    this.targetScope = new Scope(gl)
    this.create()
  }

  private create(): void {
    const s = this.scope
    this.shadow = createShadowTarget(s)
    this.quad = s.mesh([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]], new Uint16Array([0, 1, 2, 2, 1, 3]))
    this.fixed = {
      shadow: s.program(SHADOW_VS, WHITE_FS, MON_ATTRIBUTES),
      mask: s.program(MON_VS, WHITE_FS, MON_ATTRIBUTES),
      ground: s.program(GROUND_VS, GROUND_FS, ['aPos']),
      background: s.program(QUAD_VS, BACKGROUND_FS, ['aPos']),
      compose: s.program(QUAD_VS, COMPOSE_FS, ['aPos']),
      halo: s.program(HALO_VS, HALO_FS, ['aPos'])
    }
  }

  /** contexte perdu : tout oublier */
  release(): void {
    this.dispose()
    this.targets = null
    this.spare = null
  }

  /** contexte retrouvé : tout est à refaire */
  restore(): void {
    this.create()
  }

  /** ombres des {#Mon} de l'image en cours */
  get shadowTexture(): WebGLTexture {
    return this.shadow.texture
  }

  get programCount(): number {
    return this.programs.size
  }

  program(key: string, vs: string, fs: string, attributes: string[]): Program {
    let p = this.programs.get(key)
    if (!p) this.programs.set(key, (p = this.scope.program(vs, fs, attributes)))
    return p
  }

  private size(width: number, height: number): Targets {
    if (!this.targets || this.targets.width !== width || this.targets.height !== height) {
      this.targetScope.dispose()
      this.targets = createTargets(this.targetScope, width, height)
    }
    return this.targets
  }

  private drawQuad(): void {
    this.gl.bindVertexArray(this.quad)
    this.gl.drawElements(this.gl.TRIANGLES, 6, this.gl.UNSIGNED_SHORT, 0)
  }


  private shadows(f: FrameInput): { centre: Vec3; half: number; cell: number }[] {
    const gl = this.gl
    const p = this.fixed.shadow
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.framebuffer)
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE)
    gl.colorMask(true, true, true, true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(p.handle)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    gl.disable(gl.STENCIL_TEST)
    return f.mons.slice(0, 4).map((mon, cell) => {
      const c = transform(mon.matrix, mon.bounds.center)
      const centre: Vec3 = [c[0], f.groundY, c[2]]
      const half = mon.bounds.radius * mon.place.scale * 1.4
      const [x, y, side] = shadowCell(cell)
      gl.viewport(x + 2, y + 2, side - 4, side - 4)
      gl.uniformMatrix4fv(p.u('uModel'), false, mon.matrix)
      gl.uniform3fv(p.u('uCentre'), centre)
      gl.uniform1f(p.u('uHalf'), half)
      for (const piece of mon.visiblePieces()) {
        if (piece.material.pass === 'blend') continue
        // une plume d'un {#Mon} refait laisse le tri des faces en marche
        gl.disable(gl.CULL_FACE)
        this.triangles += mon.drawPiece(piece, p, false)
      }
      return { centre, half, cell }
    })
  }

  private prepass(f: FrameInput, t: Targets, viewProj: Float32Array): void {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.edges)
    gl.viewport(0, 0, t.width, t.height)
    gl.colorMask(true, true, true, true)
    gl.depthMask(true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // le décor cache les {#Mon} (profondeur seule)
    if (f.decor) {
      f.decor.draw('solid', viewProj, f.eye, f.time)
      gl.colorMask(true, true, true, true)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    const p = this.fixed.mask
    gl.useProgram(p.handle)
    gl.uniformMatrix4fv(p.u('uView'), false, f.view)
    gl.uniformMatrix4fv(p.u('uProj'), false, f.projection)
    for (const mon of f.mons) {
      gl.uniformMatrix4fv(p.u('uModel'), false, mon.matrix)
      for (const piece of mon.visiblePieces()) {
        if (piece.material.pass !== 'opaque') continue
        applyState(gl, { ...DEPTH_STATE, cull: piece.material.state.cull })
        gl.colorMask(true, true, true, true)
        this.triangles += mon.drawPiece(piece, p, true)
      }
    }
    // les flammes cachent le contour de ce qui est derrière elles (profondeur seule, masque à zéro)
    for (const mon of f.mons)
      for (const piece of mon.visiblePieces()) {
        if (piece.material.pass !== 'mask') continue
        this.material(f, mon, piece.material, null, 2)
        gl.disable(gl.STENCIL_TEST)
        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        gl.colorMask(true, true, true, true)
        this.triangles += mon.drawPiece(piece, piece.material.program, true)
      }
    // ce qui pousse sur un terrain refait cache aussi le contour
    f.stage?.art?.occlude(f)
  }

  material(f: FrameInput, mon: Mon, m: GpuMaterial, glow: ReturnType<Mon['glow']>, mode: number): void {
    const gl = this.gl
    const p = m.program
    gl.useProgram(p.handle)
    mon.useMaterial(m)
    gl.uniformMatrix4fv(p.u('uView'), false, f.view)
    gl.uniformMatrix4fv(p.u('uProj'), false, f.projection)
    gl.uniformMatrix4fv(p.u('uModel'), false, mon.matrix)
    const l = f.lighting.direction
    const length = Math.hypot(...l) || 1
    gl.uniform3f(p.u('uLight'), l[0] / length, l[1] / length, l[2] / length)
    gl.uniform3fv(p.u('uTint'), f.lighting.tint)
    gl.uniform1i(p.u('uEnhanced'), f.quality === 'enhanced' ? 1 : 0)
    gl.uniform1i(p.u('uMode'), mode)
    gl.uniform4fv(p.u('uFlash'), mon.flash)
    const radius = glow && m.lit && f.quality === 'enhanced' ? mon.bounds.height * mon.place.scale * 0.55 : 0
    gl.uniform1f(p.u('uGlow'), radius)
    if (glow && radius) {
      gl.uniform3fv(p.u('uGlowPos'), transform(f.view, glow.position).slice(0, 3))
      gl.uniform3fv(p.u('uGlowColor'), glow.color)
    }
    mon.bindExtra(f, this, m, mode)
  }

  /** corps opaques puis flammes et autres dessins dans un masque */
  solids(f: FrameInput, mon: Mon, glow: ReturnType<Mon['glow']>): void {
    const gl = this.gl
    const pieces = mon.visiblePieces()
    const draw = (piece: Piece): void => {
      this.triangles += mon.drawPiece(piece, piece.material.program, f.quality === 'enhanced')
    }
    for (const piece of pieces)
      if (piece.material.pass === 'opaque') {
        this.material(f, mon, piece.material, glow, 0)
        draw(piece)
      }
    const masks = pieces.filter((p) => p.material.pass === 'mask')
    const masked = pieces.filter((p) => p.material.pass === 'masked')
    if (!masks.length && !masked.length) return
    // « Amélioré » : le masque est gardé en transparence dans le canal alpha, pour des bords doux
    const soft = f.quality === 'enhanced' && masks.length > 0 && masked.length > 0
    if (soft) {
      gl.colorMask(false, false, false, true)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    } else {
      gl.stencilMask(255)
      gl.clear(gl.STENCIL_BUFFER_BIT)
    }
    for (const piece of masks) {
      this.material(f, mon, piece.material, glow, soft ? 1 : 0)
      if (soft) {
        gl.disable(gl.STENCIL_TEST)
        gl.depthMask(false)
        gl.colorMask(false, false, false, true)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.MAX)
        gl.blendFunc(gl.ONE, gl.ONE)
      }
      draw(piece)
    }
    for (const piece of masked) {
      this.material(f, mon, piece.material, glow, 0)
      if (soft) {
        gl.disable(gl.STENCIL_TEST)
        gl.depthMask(false)
        gl.enable(gl.BLEND)
        gl.blendEquation(gl.FUNC_ADD)
        gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_DST_ALPHA, gl.ZERO, gl.ONE)
      }
      draw(piece)
    }
    gl.disable(gl.STENCIL_TEST)
  }

  /** un {#Mon} entier : son corps, avec ce qu’une matière refaite ajoute avant et après */
  private body(f: FrameInput, mon: Mon, glow: ReturnType<Mon['glow']>): void {
    mon.beforeSolids(f, this, glow)
    this.solids(f, mon, glow)
    mon.afterSolids(f, this, glow)
  }

  private scenery(f: FrameInput, list: ReturnType<StageView['pieces']>): void {
    const gl = this.gl
    for (const { mon, piece } of list) {
      this.material(f, mon, piece.material, null, 0)
      if (piece.material.coverage && f.quality === 'enhanced') gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      this.triangles += mon.drawPiece(piece, piece.material.program, false)
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.disable(gl.STENCIL_TEST)
    gl.depthMask(true)
  }

  private halo(f: FrameInput, mon: Mon, glow: NonNullable<ReturnType<Mon['glow']>>): void {
    const gl = this.gl
    const p = this.fixed.halo
    const c = transform(f.view, glow.position)
    const radius = mon.bounds.height * mon.place.scale * 0.22
    const flicker = 0.9 + 0.07 * Math.sin(f.time * 9) + 0.05 * Math.sin(f.time * 23)
    gl.useProgram(p.handle)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.STENCIL_TEST)
    gl.colorMask(true, true, true, false)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniformMatrix4fv(p.u('uProj'), false, f.projection)
    gl.uniform3f(p.u('uCentre'), c[0], c[1], c[2] + radius * 0.35)
    gl.uniform1f(p.u('uRadius'), radius * flicker)
    gl.uniform3fv(p.u('uColor'), glow.color)
    gl.uniform1f(p.u('uStrength'), 0.32 * flicker)
    this.drawQuad()
  }

  /** fond assombri ou coloré d'une attaque : par-dessus le décor, sous les {#Mon} */
  private veil([r, g, b, a]: [number, number, number, number]): void {
    const gl = this.gl
    const p = this.fixed.background
    gl.useProgram(p.handle)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.colorMask(true, true, true, false)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendColor(0, 0, 0, Math.min(1, a))
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
    gl.uniform3f(p.u('uTop'), r, g, b)
    gl.uniform3f(p.u('uBottom'), r, g, b)
    this.drawQuad()
    gl.enable(gl.DEPTH_TEST)
  }

  /** dessine un {#Mon} seul, hors de l'écran, par les mêmes chemins qu'une image (mêmes formats : rien ne se recompile) */
  rehearse(f: FrameInput, mon: Mon): void {
    const gl = this.gl
    const size = 64
    const t = (this.spare ??= createTargets(this.scope, size, size))
    const own = this.targets
    this.targets = t
    const g: FrameInput = { ...f, mons: [mon], decor: null, stage: null }
    try {
      mon.beforeFrame(g, this)
      this.shadows(g)
      if (g.quality === 'enhanced') this.prepass(g, t, mul(g.projection, g.view))
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.scene)
      gl.viewport(0, 0, size, size)
      gl.colorMask(true, true, true, false)
      gl.depthMask(true)
      gl.stencilMask(255)
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
      const glow = mon.glow()
      this.body(g, mon, glow)
      for (const piece of mon.visiblePieces()) {
        if (piece.material.pass !== 'blend') continue
        this.material(g, mon, piece.material, glow, 0)
        gl.depthMask(false)
        mon.drawPiece(piece, piece.material.program, true)
      }
      if (glow) {
        this.halo(g, mon, glow)
        mon.afterHalo(g, this)
      }
      gl.depthMask(true)
      gl.colorMask(true, true, true, false)
      mon.aura(g, this)
    } finally {
      this.targets = own
      gl.depthMask(true)
      gl.colorMask(true, true, true, true)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindVertexArray(null)
      gl.activeTexture(gl.TEXTURE0)
    }
  }

  frame(f: FrameInput, width: number, height: number): void {
    const gl = this.gl
    this.triangles = 0
    const t = this.size(width, height)
    const viewProj = mul(f.projection, f.view)
    for (const mon of f.mons) mon.beforeFrame(f, this)
    const enhanced = f.quality === 'enhanced'
    const cells = this.shadows(f)
    if (enhanced) this.prepass(f, t, viewProj)

    gl.bindFramebuffer(gl.FRAMEBUFFER, t.scene)
    gl.viewport(0, 0, width, height)
    gl.colorMask(true, true, true, true)
    gl.depthMask(true)
    gl.stencilMask(255)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)

    gl.useProgram(this.fixed.background.handle)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    gl.disable(gl.STENCIL_TEST)
    gl.uniform3fv(this.fixed.background.u('uTop'), f.background[0])
    gl.uniform3fv(this.fixed.background.u('uBottom'), f.background[1])
    this.drawQuad()
    if (f.stage?.sky.length) {
      this.scenery(f, f.stage.pieces(f.stage.sky))
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
    if (f.stage) {
      const list = f.stage.pieces(f.stage.layers)
      if (!f.stage.art?.draw(f, list)) this.scenery(f, list)
    }
    gl.colorMask(true, true, true, false)
    f.decor?.draw('sky', viewProj, f.eye, f.time)
    f.decor?.draw('solid', viewProj, f.eye, f.time)

    const ground = this.fixed.ground
    gl.useProgram(ground.handle)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.colorMask(true, true, true, false)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.texture)
    gl.uniform1i(ground.u('uTex'), 0)
    gl.uniformMatrix4fv(ground.u('uViewProj'), false, viewProj)
    for (const { centre, half, cell } of cells) {
      const mon = f.mons[cell]
      const above = Math.max(0, (mon.bounds.bottom * mon.place.scale + mon.place.position[1] - f.groundY) / (mon.bounds.height || 1))
      const [x, y, side] = shadowCell(cell)
      gl.uniform3fv(ground.u('uCentre'), centre)
      gl.uniform1f(ground.u('uHalf'), half)
      gl.uniform1f(ground.u('uY'), f.groundY + 0.4)
      gl.uniform4f(ground.u('uCell'), (x + 2) / SHADOW_SIZE, (y + 2) / SHADOW_SIZE, (side - 4) / SHADOW_SIZE, (side - 4) / SHADOW_SIZE)
      gl.uniform1f(ground.u('uBlur'), ((enhanced ? 0.022 : 0.004) + above * 0.02) * 0.5)
      gl.uniform1i(ground.u('uTaps'), enhanced ? 32 : 6)
      gl.uniform1f(ground.u('uStrength'), (enhanced ? 0.55 : 0.4) * Math.max(0.35, 1 - above * 0.6))
      this.drawQuad()
    }

    if (f.veil && f.veil[3] > 0) this.veil(f.veil)

    const glows = f.mons.map((mon) => mon.glow())
    f.mons.forEach((mon, i) => this.body(f, mon, glows[i]))
    f.decor?.draw('clear', viewProj, f.eye, f.time)
    // transparences des {#Mon}, du plus loin au plus proche
    const far = f.mons.map((mon, i) => ({ mon, i, z: transform(mul(f.view, mon.matrix), mon.bounds.center)[2] })).sort((a, b) => a.z - b.z)
    for (const { mon, i } of far) {
      for (const piece of mon.visiblePieces()) {
        if (piece.material.pass !== 'blend') continue
        this.material(f, mon, piece.material, glows[i], 0)
        gl.depthMask(false)
        this.triangles += mon.drawPiece(piece, piece.material.program, enhanced)
      }
      const glow = glows[i]
      if (glow && enhanced) {
        this.halo(f, mon, glow)
        mon.afterHalo(f, this)
      }
    }
    gl.depthMask(true)
    gl.stencilMask(255)
    gl.colorMask(true, true, true, false)
    for (const mon of f.mons) mon.aura(f, this)
    gl.depthMask(true)
    gl.colorMask(true, true, true, false)
    gl.enable(gl.DEPTH_TEST)
    f.effects()

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.scene)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.resolved)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.colorMask(true, true, true, true)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.STENCIL_TEST)
    const c = this.fixed.compose
    gl.useProgram(c.handle)
    ;[t.color, t.depth, t.mask].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    })
    gl.uniform1i(c.u('uColor'), 0)
    gl.uniform1i(c.u('uDepth'), 1)
    gl.uniform1i(c.u('uMask'), 2)
    gl.uniform2f(c.u('uTexel'), 1 / width, 1 / height)
    gl.uniform1f(c.u('uNear'), f.near)
    gl.uniform1f(c.u('uFar'), f.far)
    gl.uniform1f(c.u('uRadius'), Math.max(1.1, height / 700))
    gl.uniform1f(c.u('uThreshold'), Math.max(1.5, f.distance * 0.011))
    gl.uniform1f(c.u('uLine'), enhanced && !f.mons.some((m) => m.noOutline) ? 0.85 : 0)
    gl.uniform1f(c.u('uBurn'), f.burn ? 1 : 0)
    this.drawQuad()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
  }

  dispose(): void {
    this.targetScope.dispose()
    this.scope.dispose()
    this.spare = null
    this.programs.clear()
  }
}
