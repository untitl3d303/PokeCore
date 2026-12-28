// Arène de Verchamps vue de dessus : ce que la salle cache de l'eau, et ce qui passe devant les personnages à chaque
// niveau d'eau. Le décor fixe ne le dit pas : ses hauteurs sont celles du fond des bassins.
import { GYM_WATER, gymBlocked, gymHeights, gymInit, type GymData } from '../../../shared/sinnohGym'
import type { GymFlow, GymFront, GymRelief } from '../../../shared/sinnohGymArt'
import { RELIEF_ZERO } from '../../../shared/sinnohGymWater'
import { encodePngRgba } from '../../pngRgba'
import type { NdsRom } from '../ndsRom'
import { drawScene, instances } from './gen4AnimBlock'
import { listedAnim } from './gen4GymAnim'
import { BUILD, drawPiece, gymModel, modelNamed } from './gen4GymArt'
import { LIFT, blockAltitude } from './gen4Heights'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { makeCanvas, type Canvas } from './gen4Raster'

const BLOCK = 512
const TILE = 16
const PANEL = 28 // hauteur d'un personnage à l'écran
const TALLER = 12 // un décor plus bas que cela au-dessus des pieds ne cache personne
const ABOVE = 48 // le relief dépasse au nord du cadre : trois cases suffisent (64 unités = 38 pixels)

/** La salle dessinée d'un seul tenant, avec la hauteur de chaque pixel. */
export function roomCanvas(rom: NdsRom, zone: number, w: number, h: number): Canvas {
  const header = readZoneHeaders(rom)[zone]
  const m = readMatrix(rom, header.matrix)
  const c = makeCanvas(0, -ABOVE, w, h + ABOVE)
  drawScene(rom, c, m.lands.flatMap((land, i) =>
    land === 0xffff ? [] : instances(rom, land, header.area, (i % m.width) * BLOCK + BLOCK / 2, Math.floor(i / m.width) * BLOCK + BLOCK / 2, blockAltitude(m.altitudes?.[i]))))
  return c
}

const png = (c: Canvas, rgba: Uint8Array): string => encodePngRgba(c.w, c.h, Buffer.from(rgba.buffer)).toString('base64')

/** Relief de la salle et couche haute de chaque niveau d'eau, dans le repère de la carte. */
export function gymRelief(rom: NdsRom, zone: number, data: GymData, map: { width: number; collision: number[] }): GymRelief | undefined {
  if (data.kind !== 'pastoria') return undefined
  const full = roomCanvas(rom, zone, map.width * TILE, (data.heights.length / map.width) * TILE)
  let last = full.height.length - 1
  while (last > 0 && full.height[last] === -Infinity) last--
  const h = Math.floor(last / full.w) + 1 // rien n'est dessiné plus bas
  const c: Canvas = { ...full, h, color: full.color.slice(0, full.w * h * 4), height: full.height.slice(0, full.w * h) }
  const heights = new Uint8Array(c.w * c.h * 4)
  c.height.forEach((v, i) => {
    const g = v === -Infinity ? 0 : Math.max(1, Math.min(255, Math.round(v) + RELIEF_ZERO))
    heights.set([g, g, g, 255], i * 4)
  })
  const fronts = [0, 1, 2].map((level) => frontOf(c, waterStands(data, level, map.width, map.collision)))
  return { x: c.x0, y: c.y0, w: c.w, h: c.h, heights: png(c, heights), fronts, flow: gymFlow(rom) }
}

/** Défilement de la surface de l'eau : la matière que l'animation du modèle fait glisser, le reste (ponts) est fixe. */
export function gymFlow(rom: NdsRom): GymFlow | undefined {
  const file = modelNamed(rom, BUILD, 'r04_w')
  const model = file < 0 ? null : gymModel(rom, BUILD, file)
  const anim = file < 0 ? null : listedAnim(rom, file)
  if (!model || anim?.kind !== 'uv') return undefined
  const part = model.parts.find((p) => anim.at(0).has(p.material))
  const tile = part && model.textures[part.texture]
  if (!part || !tile || tile.w > 255 || tile.h > 255) return undefined
  // même dessin que la pièce, chaque texture remplacée : transparente là où elle l'est, l'eau dit quel point elle montre
  const textures = model.textures.map((t) => {
    const rgba = new Uint8Array(t.rgba.length)
    for (let i = 0; i < rgba.length; i += 4) rgba.set(t === tile ? [(i / 4) % t.w, Math.floor(i / 4 / t.w), 255, 255] : [0, 0, 0, t.rgba[i + 3]], i)
    return { ...t, rgba }
  })
  const map = drawPiece({ ...model, textures }, [{}], (px) => {
    for (let i = 0; i < px.length; i += 4) if (px[i + 2] !== 255) px.fill(0, i, i + 4)
  })
  if (!map) return undefined
  const shifts = Array.from({ length: anim.frames }, (_, f): [number, number] => {
    const [, , du, dv] = anim.at(f).get(part.material)!
    return [Math.floor(du * tile.w + 1e-3), Math.floor(dv * tile.h + 1e-3)]
  })
  return { map: map.png, tile: encodePngRgba(tile.w, tile.h, Buffer.from(tile.rgba)).toString('base64'), shifts }
}

/**
 * Pixels plus hauts que les pieds d'un personnage et posés sur une rangée plus au sud que la sienne. Chacun va dans la
 * bande de sa rangée : affichée entre deux rangées de personnages, elle cache ceux du nord et jamais ceux du sud.
 */
function frontOf(c: Canvas, stands: Stand[]): GymFront {
  const rows = new Map<number, Set<number>>()
  for (const s of stands) {
    const feet = Math.round((s.tz + 1) * TILE - LIFT * s.h) - c.y0
    for (let y = Math.max(0, feet - PANEL); y < Math.min(c.h, feet); y++)
      for (let x = Math.max(0, (s.tx - 1) * TILE); x < Math.min(c.w, (s.tx + 2) * TILE); x++) {
        const i = y * c.w + x
        const row = Math.floor((c.y0 + y + 0.5 + LIFT * c.height[i]) / TILE)
        if (row <= s.tz || c.height[i] <= s.h + TALLER) continue
        if (!rows.has(row)) rows.set(row, new Set())
        rows.get(row)!.add(i)
      }
  }
  const bands: GymFront['bands'] = []
  let at = 0
  for (const [row, set] of [...rows].sort((a, b) => a[0] - b[0])) {
    let [x0, y0, x1, y1] = [c.w, c.h, -1, -1]
    for (const i of set) [x0, y0, x1, y1] = [Math.min(x0, i % c.w), Math.min(y0, Math.floor(i / c.w)), Math.max(x1, i % c.w), Math.max(y1, Math.floor(i / c.w))]
    bands.push({ row, x: x0 + c.x0, y: y0 + c.y0, w: x1 - x0 + 1, h: y1 - y0 + 1, at })
    at += y1 - y0 + 1
  }
  if (!bands.length) return { png: '', bands }
  const w = Math.max(...bands.map((b) => b.w))
  const out = Buffer.alloc(w * at * 4)
  for (const b of bands)
    for (const i of rows.get(b.row)!) {
      const to = ((b.at + Math.floor(i / c.w) + c.y0 - b.y) * w + (i % c.w) + c.x0 - b.x) * 4
      out.set(c.color.subarray(i * 4, i * 4 + 4), to)
    }
  return { png: encodePngRgba(w, at, out).toString('base64'), bands }
}

/** La couche haute de cette salle suit l'eau : celle du décor fixe, calculée bassins vides, ne sert pas. */
export const hasGymWater = (rom: NdsRom, zone: number): boolean => readZoneHeaders(rom)[zone]?.name === 'C06GYM0101'

interface Stand { tx: number; tz: number; h: number }

/** Cases où l'on peut se tenir quand l'eau est au niveau `level`. */
export function waterStands(data: GymData & { kind: 'pastoria' }, level: number, width: number, collision: number[]): Stand[] {
  const s = { ...gymInit(data), level }
  return gymHeights(data, level * GYM_WATER)!.flatMap((h, i) => {
    const [tx, tz] = [i % width, Math.floor(i / width)]
    return collision[i] === 1 || gymBlocked(data, s, tx, tz) ? [] : [{ tx, tz, h, }]
  })
}
