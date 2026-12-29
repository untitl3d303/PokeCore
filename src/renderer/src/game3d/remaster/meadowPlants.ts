// Ce qui pousse et traîne sur la prairie : brins, touffes, feuilles, cailloux.
import { bake, once } from './bakeClient'
import type { Entry } from './meadowMeshes'
import { LEAF, pebble, tuft, type Shape } from './meshes'
import { texel, type Morceau } from './triangles'
import type { Build } from './types'

export interface Sown {
  vao: WebGLVertexArrayObject
  n: number
  inst: number
}

export async function sowMeadow(build: Build, entries: Entry[]) {
  const { bag, place } = build
  const morsels = (l: Entry[]): Morceau[] => l.map((e) => ({ sub: e.sub, image: e.image, nom: e.nom }))
  const leaves: Sown[] = []
  for (const [key, layer, budget] of [['near', '', 75000], ['far', 'N', 45000]] as const) {
    const list = entries.filter((e) => e.genre === 'feuillage' && e.couche === layer)
    if (!list.length) continue
    const data = await once(`leaves:${key}`, () => bake('foliage', morsels(list), budget), place)
    await build.breathe()
    if (data.length) leaves.push({ vao: bag.mesh([[0, LEAF.v, 3], [1, data, 4, 1, 48, 0], [2, data, 4, 1, 48, 16], [3, data, 4, 1, 48, 32]], LEAF.i), n: LEAF.i.length, inst: data.length / 12 })
  }
  const blades = (g: Shape, data: Float32Array): Sown => ({ vao: bag.mesh([[0, g.v, 3], [1, data, 4, 1]], g.i), n: g.i.length, inst: data.length / 4 })
  const close = await once('lawn:close', () => bake('sow', 0, 950, 13, 1), place)
  const far = await once('lawn:far', async () => (await bake('sow', 950, 1750, 22, 2)).map((v, i) => (i % 4 === 2 ? v * 1.5 : v)), place)
  await build.breathe()
  const lawn = [blades(tuft(9, 3), close), blades(tuft(6, 2), far)]
  const real = entries.filter((e) => e.genre === 'touffe')
  const vert = [0, 0, 0]
  let tufts: Sown | null = null
  if (real.length) {
    const data = await once('tufts', () => bake('tufts', morsels(real), 1500), place)
    await build.breathe()
    tufts = blades(tuft(11, 4), data)
    // vert des touffes : celui de la texture de la ROM
    let n = 0
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 64; x++) {
        const c = texel(real[0].image, (x + 0.5) / 64, (y + 0.5) / 32)
        if (c[3] <= 0.5) continue
        for (let k = 0; k < 3; k++) vert[k] += c[k]
        n++
      }
    vert.forEach((_, i) => (vert[i] /= n || 1))
  }
  const stones = await once('pebbles', () => bake('sow', 0, 1500, 30, 3), place)
  const ball = pebble()
  const pebbles = blades(ball, stones)
  return { leaves, lawn, tufts, vert, pebbles }
}
