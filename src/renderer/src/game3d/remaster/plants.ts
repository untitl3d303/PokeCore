// Ce qu'on plante sur un terrain : brins et touffes, feuilles en volume, cailloux. Semé dans le fil à part.
import type { Program } from '../glcore'
import { bake, once } from './bakeClient'
import type { Detail } from './budget'
import type { FrameState } from './frameState'
import type { Bit } from './pieces'
import type { Lieu } from './places'
import { LEAF, pebble, tuft, type Shape } from './meshes'
import { texel, type Morceau } from './triangles'
import type { Build } from './types'

interface Instanced {
  vao: WebGLVertexArrayObject
  /** indices par copie */
  n: number
  inst: number
}
export interface Plants {
  lawn: Instanced[]
  tufts: (Instanced & { vert: number[] })[]
  leaves: Instanced[]
  pebbles: Instanced | null
}

export interface PlantPrograms {
  brin: Program
  feuille: Program
  caillou: Program
}

/** les images de la ROM répétées ou décalées par la matière : coordonnées ramenées à l'image */
function placed(bit: Bit): Morceau['sub'] {
  const u = bit.unit!, uv = bit.sub.uvs[0]!
  const out = new Float32Array(uv.length)
  for (let i = 0; i < uv.length; i += 2) {
    out[i] = u.scale[0] * (uv[i] - u.translation[0])
    out[i + 1] = u.scale[1] * (uv[i + 1] - u.translation[1])
  }
  const { positions, colors, indices, vertexCount } = bit.sub
  return { positions, colors, indices, vertexCount, uvs: [out] }
}

const morsels = (bits: Bit[]): Morceau[] =>
  bits.filter((b) => b.image && b.sub.uvs[0]).map((b) => ({ sub: placed(b), image: b.image!, nom: /N_kusa_yasi01/.test(b.unit!.texture) ? 'yasi' : /kusa_ueki|kusa_mori/.test(b.unit!.texture) ? '' : 'sansfleur' }))

/** près de l'arène : au-delà on ne verrait pas les feuilles */
const near = (bit: Bit): boolean => {
  let m = 0
  const p = bit.sub.positions
  for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.hypot(p[i], p[i + 2]))
  return m < 5200
}

export async function sowPlants(build: Build, bits: Bit[], lieu: Lieu): Promise<Plants> {
  const { bag, place } = build
  const green = bits.filter((b) => b.fam === 'feuille' && !lieu.nu?.test(b.nom) && !b.anime && b.couche !== 'F' && near(b))
  const leaves: Instanced[] = []
  for (const [key, list, budget] of [['near', green.filter((b) => b.couche === 'G'), 80000], ['far', green.filter((b) => b.couche !== 'G'), 50000]] as const) {
    if (!list.length) continue
    const data = await once(`leaves:${key}`, () => bake('foliage', morsels(list), budget, lieu.toutes), place)
    if (!data.length) continue
    await build.breathe()
    leaves.push({ vao: bag.mesh([[0, LEAF.v, 3], [1, data, 4, 1, 48, 0], [2, data, 4, 1, 48, 16], [3, data, 4, 1, 48, 32]], LEAF.i), n: LEAF.i.length, inst: data.length / 12 })
  }
  const blades = (g: Shape, data: Float32Array): Instanced => ({ vao: bag.mesh([[0, g.v, 3], [1, data, 4, 1]], g.i), n: g.i.length, inst: data.length / 4 })
  const lawn: Instanced[] = []
  if (lieu.herbe) {
    const close = await once('lawn:close', () => bake('sow', 0, 950, 13, 1), place)
    const far = await once('lawn:far', async () => (await bake('sow', 950, 1750, 22, 2)).map((v, i) => (i % 4 === 2 ? v * 1.5 : v)), place)
    await build.breathe()
    lawn.push(blades(tuft(9, lieu.herbe[0] > 12 ? 4 : 3), close), blades(tuft(6, 2), far))
  }
  const byImage = new Map<string, Bit[]>()
  for (const b of bits) if (b.fam === 'touffe' && b.image && b.unit) (byImage.get(b.unit.texture) ?? byImage.set(b.unit.texture, []).get(b.unit.texture)!).push(b)
  const tufts: Plants['tufts'] = []
  for (const [name, list] of byImage) {
    // le vert des touffes est celui de la texture de la ROM
    const image = list[0].image!, c = [0, 0, 0]
    let n = 0
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 64; x++) {
        const q = texel(image, (x + 0.5) / 64, (y + 0.5) / 32)
        if (q[3] <= 0.5) continue
        for (let k = 0; k < 3; k++) c[k] += q[k]
        n++
      }
    const budget = Math.min(5200, 900 + list.reduce((s, b) => s + b.sub.indices.length * 9, 0))
    const data = await once(`tufts:${name}`, () => bake('tufts', morsels(list), budget), place)
    await build.breathe()
    const capped = data.map((v, i) => (i % 4 === 2 ? Math.min(v, 95) : v))
    tufts.push({ ...blades(tuft(11, 4), capped), vert: c.map((v) => v / (n || 1)) })
  }
  let pebbles: Instanced | null = null
  if (lieu.cailloux) {
    const data = await once('pebbles', () => bake('sow', 0, 1500, 30, 3), place)
    const ball = pebble()
    pebbles = { vao: bag.mesh([[0, ball.v, 3], [1, data, 4, 1]], ball.i), n: ball.i.length, inst: data.length / 4 }
  }
  return { lawn, tufts, leaves, pebbles }
}

export interface PlantDraw {
  gl: WebGL2RenderingContext
  plants: Plants
  programs: PlantPrograms
  lieu: Lieu
  use(p: Program): void
}

/** `state.passe` : 0 image, 1 ombre du soleil (vue de dessus), 2 profondeur pour le contour (brins seulement) */
export function drawPlants(d: PlantDraw, state: FrameState, detail: Detail): void {
  const { gl, plants, programs: q } = d
  const passe = state.passe
  gl.disable(gl.BLEND)
  gl.disable(gl.CULL_FACE)
  gl.disable(gl.STENCIL_TEST)
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LESS)
  gl.depthMask(true)
  gl.colorMask(true, true, true, passe === 2)
  const blades = (mode: number, list: Instanced[]): void => {
    d.use(q.brin)
    gl.uniform1i(q.brin.u('uMode'), mode)
    gl.uniform1f(q.brin.u('uDens'), detail.grass)
    gl.uniform3fv(q.brin.u('uDroite'), passe === 1 ? [1, 0, 0] : state.droite)
    for (const b of list) {
      gl.bindVertexArray(b.vao)
      gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0, b.inst)
    }
  }
  if (passe !== 1 && plants.lawn.length) {
    d.use(q.brin)
    gl.uniform1f(q.brin.u('uHaut'), d.lieu.herbe![0])
    blades(0, plants.lawn)
  }
  for (const t of plants.tufts) {
    d.use(q.brin)
    gl.uniform3fv(q.brin.u('uVert'), t.vert)
    blades(1, [t])
  }
  if (passe === 2) return
  if (plants.leaves.length) {
    d.use(q.feuille)
    for (const f of passe ? plants.leaves.slice(0, 1) : plants.leaves) {
      gl.bindVertexArray(f.vao)
      gl.drawElementsInstanced(gl.TRIANGLES, f.n, gl.UNSIGNED_SHORT, 0, f.inst)
    }
  }
  if (plants.pebbles) {
    d.use(q.caillou)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    gl.bindVertexArray(plants.pebbles.vao)
    gl.drawElementsInstanced(gl.TRIANGLES, plants.pebbles.n, gl.UNSIGNED_SHORT, 0, plants.pebbles.inst)
    gl.disable(gl.CULL_FACE)
  }
}
