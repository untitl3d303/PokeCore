// Labo d'Orme : le modèle de la Ball posée sur la machine, redessiné à chacune de ses trois places.
import { encodePngRgba } from '../../png'
import { drawScene, type Instance } from '../gen4/gen4AnimBlock'
import { posedModel } from '../gen4/gen4Area'
import { LIFT, blockAltitude } from '../gen4/gen4Heights'
import { readMatrix, readZoneHeaders } from '../gen4/gen4Maps'
import { makeCanvas } from '../gen4/gen4Raster'
import { zoneBlocks } from '../gen4/gen4Zone'
import type { JohtoLabBalls } from '../../../shared/johtoLabBalls'
import type { NdsRom } from '../ndsRom'

const LAB = 'T20R0101'
const BALL_PROP = 0x8d // numéro de l'objet de décor
const BLOCK = 512
// places (x, z) en unités du terrain ; les premières restent le plus longtemps
const PLACES: [number, number][] = [[131, 65], [141, 65], [136, 72]]

/** null : autre zone, ou objet illisible. */
export function hgssLabBalls(rom: NdsRom, zone: number): JohtoLabBalls['balls'] | null {
  const header = readZoneHeaders(rom)[zone]
  if (header?.name !== LAB) return null
  const m = readMatrix(rom, header.matrix)
  const own = zoneBlocks(m, zone)
  if (!own.length) return null
  const model = posedModel(rom, header.area, BALL_PROP, 'rest', undefined)
  if (!model) return null
  const [ox, oz] = [Math.min(...own.map((b) => b.x)) * BLOCK, Math.min(...own.map((b) => b.z)) * BLOCK]
  const ground = blockAltitude(m.altitudes?.[own[0].z * m.width + own[0].x])
  return PLACES.map(([px, pz]) => {
    const i: Instance = { p: { model, pos: [0, 0, 0], scale: [1, 1, 1], terrain: false, prop: BALL_PROP }, pos: [ox + px, ground, oz + pz], area: header.area, motion: null }
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const part of model.parts)
      for (let k = 0; k < part.pos.length; k += 3) {
        const x = part.pos[k] + i.pos[0]
        const y = part.pos[k + 2] + i.pos[2] - LIFT * (part.pos[k + 1] + i.pos[1])
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    x0 = Math.floor(x0)
    y0 = Math.floor(y0)
    const w = Math.ceil(x1) - x0
    const h = Math.ceil(y1) - y0
    if (!(w > 0 && h > 0 && w <= 64 && h <= 64)) throw new Error('Ball du labo : taille inattendue')
    const c = makeCanvas(x0, y0, w, h)
    drawScene(rom, c, [i])
    return { pngBase64: encodePngRgba(w, h, Buffer.from(c.color)).toString('base64'), x: x0 - ox, y: y0 - oz }
  })
}
