// La prairie (btl_G_kusa), terrain le plus courant : son plateau est redessiné (herbe et terre de la ROM, relief),
// avec brins, feuilles en volume, rochers bosselés, cartes découpées, palmiers et mer.
import type { Program } from '../glcore'
import { MON_ATTRIBUTES } from '../shaders'
import type { FrameInput } from '../renderer'
import { bake, once } from './bakeClient'
import type { Detail } from './budget'
import { layerImage } from './detailStack'
import { frameState, type FrameState } from './frameState'
import { meadowFloor, romTexture, sortMeadow, texelSize, textureCache } from './meadowMeshes'
import { sowMeadow } from './meadowPlants'
import * as S from './shaders/meadow'
import * as P from './shaders/plants'
import { norme, SHADOW_MAP, sunMatrix } from './sun'
import type { Build, DrawItem, Painter } from './types'

/** soleil fixe dans le monde, du même côté que la lumière des combats */
const SUN = norme([-0.55, 0.66, 0.42])
const FOG = [0.66, 0.84, 0.95]
const LAWN_HEIGHT = 9

export async function buildMeadow(build: Build): Promise<Painter> {
  const { gl, bag, renderer, place } = build
  const entries = sortMeadow(build.layers)
  const texture = textureCache(build)
  const [herbe, terre, cime, noise] = await Promise.all([layerImage('herbe'), layerImage('terre'), layerImage('cime'), once('noise', () => bake('noise'))])
  await build.breathe()
  const repeat = (data: Uint8Array, size: number): WebGLTexture => romTexture(build, data, size, size, gl.REPEAT, gl.REPEAT)
  const tHerbe = repeat(herbe, 1024)
  await build.breathe()
  const tTerre = repeat(terre, 1024), tCime = repeat(cime, 1024), tNoise = repeat(noise, 256)
  await build.breathe()
  const floor = await meadowFloor(build, entries, texture)

  const programs: Program[] = []
  const make = (key: string, vs: string, fs: string, attrs: string[], ground = false): Program => {
    const p = build.program('meadow/' + key, S.TETE + (ground ? S.SOL : '') + vs, S.TETE + S.LUMIERE + (ground ? S.SOL : '') + fs, attrs)
    programs.push(p)
    return p
  }
  const q = {
    sol: make('sol', S.SOL_VS, S.SOL_FS, ['aPos', 'aUv', 'aColor'], true),
    brin: make('brin', P.BRIN_VS, P.BRIN_FS, ['aBrin', 'aInst'], true),
    feuille: make('feuille', P.FEUILLE_VS, P.FEUILLE_FS, ['aF', 'aPos', 'aFace', 'aCol']),
    carte: make('carte', S.CARTE_VS, S.CARTE_FS, ['aPos', 'aUv', 'aColor']),
    roche: make('roche', S.ROCHE_VS, S.ROCHE_FS, ['aPos', 'aNor', 'aUv', 'aColor']),
    palme: make('palme', P.PALME_VS, P.PALME_FS, MON_ATTRIBUTES),
    caillou: make('caillou', P.CAILLOU_VS, P.CAILLOU_FS, ['aPos', 'aInst'], true),
    mer: make('mer', S.MER_VS, S.MER_FS, ['aPos', 'aColor']),
    fond: make('fond', S.FOND_VS, S.FOND_FS, ['aPos', 'aUv', 'aColor'])
  }

  const colors = (c: Float32Array | null, count: number): Float32Array => c ?? new Float32Array(count * 4).fill(1)
  const plain = (e: (typeof entries)[number]) => ({ vao: bag.mesh([[0, e.sub.positions, 3], [1, e.sub.uvs[0], 2], [2, colors(e.sub.colors, e.sub.vertexCount), 4]], e.sub.indices as Uint16Array), n: e.sub.indices.length, type: e.sub.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT })
  const floors = entries.filter((e) => e.genre === 'sol').map((e) => ({ ...plain(e), t: texture(e), mode: !e.couche ? 0 : e.couche === 'N' ? 1 : 2 }))
  await build.breathe()
  const cards = entries.filter((e) => e.genre === 'feuillage' || e.genre === 'lointain').map((e) => ({ ...plain(e), t: texture(e), ech: texelSize(e), loin: e.genre === 'lointain' ? 1 : /yasi/.test(e.nom) ? 2 : 0, shade: !e.couche }))
  const rocks: { vao: WebGLVertexArrayObject; n: number; t: WebGLTexture }[] = []
  for (const [i, e] of entries.filter((x) => x.genre === 'roche').entries()) {
    const g = await once(`rock:${i}`, () => bake('rock', e.sub, e.image, 14), place)
    await build.breathe()
    rocks.push({ vao: bag.mesh([[0, g.pos, 3], [1, g.nor, 3], [2, g.uv, 2], [3, g.col, 4]]), n: g.pos.length / 3, t: texture(e) })
  }
  const palms = entries.filter((e) => e.genre === 'palme').map((e) => ({ e, t: texture(e) }))
  const seas = entries.filter((e) => e.genre === 'mer').map((e) => ({ vao: bag.mesh([[0, e.sub.positions, 3], [1, colors(e.sub.colors, e.sub.vertexCount), 4]], e.sub.indices as Uint16Array), n: e.sub.indices.length }))
  const sown = await sowMeadow(build, entries)
  while (!programs.every((p) => p.ready())) await build.breathe()
  await build.breathe()

  // ombres du soleil, calculées une fois ; `flat` sert quand on les coupe (tout est au soleil)
  gl.activeTexture(gl.TEXTURE0)
  const fb = bag.framebuffer()
  const depthMap = (size: number): WebGLTexture => {
    const t = bag.storage(size, size, gl.DEPTH_COMPONENT24, 1, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0)
    gl.drawBuffers([gl.NONE])
    gl.depthMask(true)
    gl.clearDepth(1)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return t
  }
  const shadow = depthMap(SHADOW_MAP), flat = depthMap(1), none = depthMap(1)
  const sun = sunMatrix(SUN)

  let state: FrameState
  let detail: Detail = { grass: 1, shadows: true }
  const use = (p: Program): void => {
    gl.useProgram(p.handle)
    gl.uniformMatrix4fv(p.u('uVP'), false, state.vp)
    gl.uniformMatrix4fv(p.u('uOmbreM'), false, sun)
    gl.uniform3fv(p.u('uSoleil'), SUN)
    gl.uniform3fv(p.u('uOeil'), state.oeil)
    gl.uniform3fv(p.u('uBrume'), FOG)
    gl.uniform1f(p.u('uT'), state.t)
    gl.uniform1f(p.u('uPix'), state.pix)
    gl.uniform1i(p.u('uPasse'), state.passe)
    gl.uniform4fv(p.u('uPieds'), state.pieds)
    gl.uniform4fv(p.u('uCase'), state.cases)
    gl.uniform1f(p.u('uDens'), detail.grass)
    const units: [string, number, WebGLTexture][] = [
      ['uOmbre', 1, state.passe === 1 ? none : detail.shadows ? shadow : flat], ['uBruit', 2, tNoise], ['uHerbe', 3, tHerbe], ['uTerre', 4, tTerre], ['uCtl', 5, floor.map],
      ['uT0', 6, floor.first], ['uT1', 7, floor.second], ['uCime', 8, tCime], ['uMons', 9, renderer.shadowTexture]
    ]
    for (const [name, unit, t] of units) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(p.u(name), unit)
    }
    gl.uniform3fv(p.u('uU0'), floor.u0)
    gl.uniform3fv(p.u('uV0'), floor.v0)
    gl.uniform3fv(p.u('uU1'), floor.u1)
    gl.uniform3fv(p.u('uV1'), floor.v1)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(p.u('uTex'), 0)
  }
  const image = (t: WebGLTexture): void => {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, t)
  }
  const done = (): void => {
    for (let unit = 1; unit <= 9; unit++) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, null)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindVertexArray(null)
  }
  const instanced = (s: { vao: WebGLVertexArrayObject; n: number; inst: number }): void => {
    gl.bindVertexArray(s.vao)
    gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, s.inst)
  }

  const grass = (): void => {
    use(q.brin)
    gl.uniform1i(q.brin.u('uMode'), 0)
    gl.uniform1f(q.brin.u('uHaut'), LAWN_HEIGHT)
    gl.uniform3fv(q.brin.u('uDroite'), state.droite)
    if (state.passe !== 1) sown.lawn.forEach(instanced)
    if (!sown.tufts) return
    gl.uniform1i(q.brin.u('uMode'), 1)
    gl.uniform3fv(q.brin.u('uVert'), sown.vert)
    gl.uniform3fv(q.brin.u('uDroite'), state.passe === 1 ? [1, 0, 0] : state.droite)
    instanced(sown.tufts)
  }

  const opaques = (): void => {
    const passe = state.passe
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    grass()
    use(q.feuille)
    for (const f of passe ? sown.leaves.slice(0, 1) : sown.leaves) instanced(f)
    use(q.palme)
    for (const p of palms) {
      image(p.t)
      p.e.mon.drawPiece(p.e.piece, q.palme, false)
    }
    if (!passe) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    use(q.roche)
    for (const r of rocks) {
      image(r.t)
      gl.bindVertexArray(r.vao)
      gl.drawArrays(gl.TRIANGLES, 0, r.n)
    }
    use(q.carte)
    for (const k of cards) {
      if (passe && !k.shade) continue
      image(k.t)
      gl.uniform1f(q.carte.u('uEch'), k.ech)
      gl.uniform1i(q.carte.u('uMode'), k.loin)
      gl.bindVertexArray(k.vao)
      gl.drawElements(gl.TRIANGLES, k.n, k.type, 0)
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    use(q.caillou)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    instanced(sown.pebbles)
    gl.disable(gl.CULL_FACE)
  }

  const begin = (): void => {
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.disable(gl.STENCIL_TEST)
  }

  state = frameState(build.frame, SHADOW_MAP, SHADOW_MAP)
  state.vp = sun
  state.passe = 1
  begin()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0)
  gl.viewport(0, 0, SHADOW_MAP, SHADOW_MAP)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  opaques()
  done()
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  return {
    draw(f: FrameInput, _list: DrawItem[], wanted: Detail): void {
      detail = wanted
      // taille de l'image connue du moteur, pas demandée à la carte (cela bloquait le JS)
      state = frameState(f, renderer.targets!.width, renderer.targets!.height)
      begin()
      gl.colorMask(true, true, true, false)
      opaques()
      // le sol après tout ce qui le cache ; le plateau lointain passe derrière, le proche reste sous les ombres
      use(q.sol)
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(2, 4)
      const floorsOf = (mode: number): void => {
        for (const s of floors) {
          if (s.mode !== mode) continue
          image(s.t)
          gl.bindVertexArray(s.vao)
          gl.drawElements(gl.TRIANGLES, s.n, s.type, 0)
        }
      }
      gl.uniform1i(q.sol.u('uMode'), 1)
      floorsOf(1)
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.FUNC_ADD)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.uniform1i(q.sol.u('uMode'), 0)
      floorsOf(0)
      gl.disable(gl.BLEND)
      use(q.fond)
      floorsOf(2)
      gl.enable(gl.BLEND)
      use(q.mer)
      gl.depthMask(false)
      for (const m of seas) {
        gl.bindVertexArray(m.vao)
        gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0)
      }
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      gl.depthFunc(gl.LEQUAL)
      done()
    },
    occlude(f: FrameInput, wanted: Detail): void {
      detail = wanted
      state = frameState(f, renderer.targets!.width, renderer.targets!.height)
      state.passe = 2
      gl.disable(gl.BLEND)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(true)
      gl.colorMask(true, true, true, true)
      grass()
      done()
    }
  }
}
