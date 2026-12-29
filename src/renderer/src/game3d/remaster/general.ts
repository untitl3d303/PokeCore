// Un terrain de la ROM, quel qu'il soit, dessiné avec ses matières enrichies, ses plantes et ses ombres.
import { MON_ATTRIBUTES } from '../shaders'
import type { Program } from '../glcore'
import type { FrameInput } from '../renderer'
import { bake, once } from './bakeClient'
import type { Detail } from './budget'
import { detailStack } from './detailStack'
import { frameState, type FrameState } from './frameState'
import { enrich, sortPieces, surfacesNeeded, type Bit } from './pieces'
import { DEFAUT, LIEUX } from './places'
import { drawPlants, sowPlants, type PlantPrograms, type Plants } from './plants'
import { Mirror } from './reflection'
import { LUMIERE2, SOL2, TETE2 } from './shaders/light'
import { BRIN_FS, BRIN_VS, CAILLOU_FS, CAILLOU_VS, FEUILLE_FS, FEUILLE_VS, PALME_FS, PALME_VS } from './shaders/plants'
import { LUMS, SHADOW_MAP, sunMatrix } from './sun'
import { drawTopMap } from './topMap'
import type { Build, DrawItem, Painter } from './types'

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
` + TETE2
const FOG = [0.66, 0.84, 0.95]
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
const SAMPLERS = [['uOmbre', 4], ['uBruit', 5], ['uMat', 6], ['uMiroir', 7], ['uCarte', 8], ['uHautM', 9], ['uMons', 10]] as const

export async function buildGeneral(build: Build): Promise<Painter> {
  const { gl, bag, renderer, place } = build
  const lieu = LIEUX[place] ?? DEFAUT
  const light = LUMS[lieu.lum ?? 'jour']
  const fog = lieu.brume ?? FOG
  const bits = sortPieces(build.layers, place, lieu)
  const byPiece = new Map(bits.map((b) => [b.piece, b]))

  gl.activeTexture(gl.TEXTURE0)
  const noise = bag.storage(256, 256, gl.RGBA8, 9, gl.LINEAR)
  const noiseImage = await once('noise', () => bake('noise'))
  await build.breathe()
  gl.bindTexture(gl.TEXTURE_2D, noise)
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, noiseImage)
  gl.generateMipmap(gl.TEXTURE_2D)
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.REPEAT)
  const stack = await detailStack(bag, surfacesNeeded(bits, lieu, place), () => build.breathe())

  const programs: Program[] = await enrich(build, bits, lieu)
  const make = (key: string, vs: string, fs: string, attrs: string[], ground = false): Program => {
    const p = build.program('decor2/' + key, HEAD + (ground ? SOL2 : '') + vs, HEAD + LUMIERE2 + (ground ? SOL2 : '') + fs, attrs)
    programs.push(p)
    return p
  }
  const q: PlantPrograms & { palme: Program } = {
    brin: make('brin', BRIN_VS.replace('vec3(p.x,-0.5,p.y)', 'vec3(p.x,solY(p)-0.5,p.y)').replace('gl_Position=H<0.6', 'gl_Position=H<0.6||w.y<-400.0'), BRIN_FS, ['aBrin', 'aInst'], true),
    feuille: make('feuille', FEUILLE_VS, FEUILLE_FS.replace('vec3(0.34,0.44,0.52)*(0.75+0.35*N.y)+vec3(1.0,0.90,0.62)*0.92*d*sh', '(uLh*0.88+uLb*0.12)*(0.75+0.35*N.y)+uLs*0.94*d*sh'), ['aF', 'aPos', 'aFace', 'aCol']),
    caillou: make('caillou', CAILLOU_VS.replace('vec3(aInst.x,0.0,aInst.y)', 'vec3(aInst.x,solY(aInst.xy),aInst.y)'), CAILLOU_FS, ['aPos', 'aInst'], true),
    palme: make('palme', PALME_VS, PALME_FS, MON_ATTRIBUTES)
  }
  const plants: Plants = await sowPlants(build, bits, lieu)
  while (!programs.every((p) => p.ready())) await build.breathe()

  await build.breathe()
  const fb = bag.framebuffer()
  const top = drawTopMap(build, bits, fb)
  gl.activeTexture(gl.TEXTURE0)
  const shadow = bag.storage(light.ombre ? SHADOW_MAP : 1, light.ombre ? SHADOW_MAP : 1, gl.DEPTH_COMPONENT24, 1, gl.LINEAR)
  const none = bag.storage(1, 1, gl.DEPTH_COMPONENT24, 1, gl.LINEAR)
  for (const t of [shadow, none]) {
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  }
  const sun = sunMatrix(light.s)
  const reflet = lieu.reflet ?? 0, y0 = lieu.y ?? 0
  const mirror = reflet ? new Mirror(build, bag, bits, y0) : null

  let state: FrameState
  let detail: Detail = { grass: 1, shadows: true }
  const uniforms = (p: Program): void => {
    gl.uniformMatrix4fv(p.u('uVP'), false, state.vp)
    gl.uniformMatrix4fv(p.u('uOmbreM'), false, sun)
    gl.uniform3fv(p.u('uSoleil'), light.s)
    gl.uniform3fv(p.u('uOeil'), state.oeil)
    gl.uniform3fv(p.u('uBrume'), fog)
    gl.uniform3fv(p.u('uLs'), light.ls)
    gl.uniform3fv(p.u('uLh'), light.lh)
    gl.uniform3fv(p.u('uLb'), light.lb)
    gl.uniform1f(p.u('uT'), state.t)
    gl.uniform1f(p.u('uPix'), state.pix)
    gl.uniform1i(p.u('uPasse'), state.passe)
    gl.uniform1f(p.u('uOmbreOn'), light.ombre && !lieu.sansOmbre && !state.passe && detail.shadows ? 1 : 0)
    gl.uniform1f(p.u('uBrumeF'), lieu.sansBrume ? 0 : light.brume)
    gl.uniform4fv(p.u('uPieds'), state.pieds)
    gl.uniform4fv(p.u('uCase'), state.cases)
    gl.uniform1f(p.u('uTout'), lieu.herbe?.[1] === 'tout' ? 1 : 0)
    gl.uniform1f(p.u('uReflet'), state.reflet)
    gl.uniform1f(p.u('uY0'), y0)
    gl.uniform2f(p.u('uTaille'), state.w, state.h)
    for (const [name, unit] of SAMPLERS) gl.uniform1i(p.u(name), unit)
    gl.uniform1i(p.u('uTex'), 0)
  }
  const bind = (): void => {
    const list: [number, number, WebGLTexture | null][] = [
      [4, gl.TEXTURE_2D, state.passe ? none : shadow], [5, gl.TEXTURE_2D, noise], [6, gl.TEXTURE_2D_ARRAY, stack], [7, gl.TEXTURE_2D, state.reflet ? mirror!.texture : noise],
      [8, gl.TEXTURE_2D, top.color], [9, gl.TEXTURE_2D, top.height], [10, gl.TEXTURE_2D, renderer.shadowTexture]
    ]
    for (const [unit, target, t] of list) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(target, t)
    }
    gl.activeTexture(gl.TEXTURE0)
  }
  const unbind = (): void => {
    for (const unit of [4, 7, 9, 10]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, null)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
  }
  const use = (p: Program): void => {
    gl.useProgram(p.handle)
    uniforms(p)
  }
  const sow = (): void => drawPlants({ gl, plants, programs: q, lieu, use }, state, detail)

  const palm = (e: Bit): void => {
    use(q.palme)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, e.piece.material.textures[0])
    if (!state.passe) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    e.mon.drawPiece(e.piece, q.palme, false)
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
  }

  /** ombres du soleil, calculées une fois */
  const castShadows = (): void => {
    state = frameState(build.frame, SHADOW_MAP, SHADOW_MAP)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0)
    gl.drawBuffers([gl.NONE])
    gl.viewport(0, 0, SHADOW_MAP, SHADOW_MAP)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    state.vp = sun
    state.passe = 1
    bind()
    const fromSun: FrameInput = { ...build.frame, view: IDENTITY, projection: sun }
    for (const e of bits) {
      if (!['mur', 'roche', 'feuille', 'net', 'palme'].includes(e.fam) || e.couche === 'F' || e.piece.material.state.blend || !e.piece.material.state.depthWrite) continue
      if (e.fam === 'palme') {
        palm(e)
        continue
      }
      renderer.material(fromSun, e.mon, e.piece.material, null, 0)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.STENCIL_TEST)
      e.mon.drawPiece({ ...e.piece, base: e.rich.base }, e.piece.material.program, false)
    }
    sow()
    unbind()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  if (light.ombre) {
    await build.breathe()
    castShadows()
  }

  return {
    draw(f: FrameInput, list: DrawItem[], wanted: Detail): void {
      detail = wanted
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null
      const view = gl.getParameter(gl.VIEWPORT) as Int32Array
      state = frameState(f, view[2], view[3])
      if (mirror && detail.shadows) {
        mirror.draw(f, view[2], view[3])
        state.reflet = reflet
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.viewport(view[0], view[1], view[2], view[3])
      bind()
      let planted = false
      for (const { mon, piece } of list) {
        const e = byPiece.get(piece)
        if (!e) continue
        if (piece.material.state.blend && !planted) {
          sow()
          planted = true
        }
        if (e.fam === 'touffe') continue
        if (e.fam === 'palme') {
          palm(e)
          continue
        }
        renderer.material(f, mon, e.rich.material, null, 0)
        if (e.fam !== 'non') uniforms(e.rich.material.program)
        if (piece.material.coverage) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        mon.drawPiece(e.rich, e.rich.material.program, false)
      }
      if (!planted) sow()
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      gl.disable(gl.STENCIL_TEST)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      gl.depthFunc(gl.LEQUAL)
      unbind()
    },
    occlude(f: FrameInput, wanted: Detail): void {
      if (!plants.lawn.length && !plants.tufts.length) return
      detail = wanted
      const view = gl.getParameter(gl.VIEWPORT) as Int32Array
      state = frameState(f, view[2], view[3])
      state.passe = 2
      bind()
      sow()
      gl.depthFunc(gl.LEQUAL)
      unbind()
    }
  }
}
