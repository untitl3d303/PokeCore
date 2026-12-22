// Un bloc de matrice (32 x 32 cases) -> image 512 x 512 et masque de la couche haute (ce qui passe devant les
// personnages). Les blocs voisins sont dessinés aussi (objets hauts du sud), puis coupés.
import { LIFT, blockAltitude, readPlates, tileHeights } from './gen4Heights'
import { landScene } from './gen4Area'
import { readTiles, type MapMatrix } from './gen4Maps'
import { drawPart, isTranslucent, makeCanvas, type Canvas } from './gen4Raster'
import { tileKind } from './gen4Tiles'
import type { NdsRom } from '../ndsRom'

export const TILE = 16
export const BLOCK_PX = 512
const EMPTY = 0xffff

export interface BlockImage {
  base: Uint8Array // RGBA 512 x 512, complet
  top: Uint8Array // 512 x 512 : 1 = pixel repris dans la couche haute
}

/** Une case où un personnage peut se tenir. */
export interface Stand {
  tx: number // case de la matrice
  tz: number
  h: number // hauteur de ses pieds
  deck: number | null // hauteur du tablier au-dessus de lui
}

const PANEL = 28 // hauteur d'un personnage à l'écran, en pixels
const DEPTH = 12 // place du personnage dans sa case, depuis le bord nord
const ABOVE = 6 // une surface au ras du sol ne cache personne
const OVER = 16 // sous un pont, tout ce qui est nettement plus haut que les pieds est au-dessus de la tête

/**
 * Masque de la couche haute. `height` : hauteur visible par pixel. Pour chaque pixel on prend, parmi les
 * personnages qui le couvriraient, le plus proche en profondeur ; il est caché si la surface est devant lui
 * (plus au sud et au-dessus du sol). Tablier : un pixel d'une case à deux niveaux, au-dessus de quelqu'un qui
 * passe dessous, va toujours dans la couche haute (ceux du tablier sont dessinés par-dessus elle).
 */
export function topMask(c: Canvas, stands: Stand[]): Uint8Array {
  const out = new Uint8Array(c.w * c.h)
  const cols = Math.ceil(c.w / TILE)
  const col0 = c.x0 / TILE
  const rows: (Stand[] | undefined)[] = new Array(cols * c.h)
  const bridges = new Set(stands.filter((s) => s.deck !== null).map((s) => `${s.tx},${s.tz}`))
  for (const s of stands) {
    const x = s.tx - col0
    if (x < 0 || x >= cols) continue
    const feet = Math.round((s.tz + 1) * TILE - LIFT * s.h) - c.y0
    for (let y = Math.max(0, feet - PANEL); y < Math.min(c.h, feet); y++) (rows[y * cols + x] ??= []).push(s)
  }
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const i = y * c.w + x
      const h = c.height[i]
      const list = rows[y * cols + Math.floor(x / TILE)]
      if (!list || h === -Infinity) continue
      const z = c.y0 + y + 0.5 + LIFT * h
      let near = list[0]
      let best = Infinity
      for (const s of list) {
        const d = Math.abs(z - (s.tz * TILE + DEPTH))
        if (d < best) {
          best = d
          near = s
        }
      }
      const front = z > near.tz * TILE + DEPTH && h > near.h + ABOVE
      const deck = bridges.has(`${Math.floor((c.x0 + x) / TILE)},${Math.floor(z / TILE)}`) && list.some((s) => s.deck !== null && h >= s.h + OVER)
      if (front || deck) out[i] = 1
    }
  return out
}

/** Cases occupables d'un bloc (portes comprises). */
export function blockStands(rom: NdsRom, land: number, bx: number, bz: number, altitude: number | undefined): Stand[] {
  const plates = readPlates(rom, land)
  const alt = blockAltitude(altitude)
  const out: Stand[] = []
  readTiles(rom, land).forEach((t, i) => {
    if (t.blocked && tileKind(t.kind).type !== 'porte') return
    const tx = i % 32
    const tz = i >> 5
    const hs = tileHeights(plates, tx, tz)
    const low = (hs[0] ?? 0) + alt
    const high = (hs[hs.length - 1] ?? 0) + alt
    out.push({ tx: bx * 32 + tx, tz: bz * 32 + tz, h: low, deck: high - low >= 16 ? high : null })
  })
  return out
}

/** `areaAt` : réglage de décor du bloc d'indice donné dans la matrice. */
export function renderBlock(rom: NdsRom, m: MapMatrix, bx: number, bz: number, areaAt: (i: number) => number): BlockImage {
  const c = makeCanvas(bx * BLOCK_PX, bz * BLOCK_PX, BLOCK_PX, BLOCK_PX)
  const stands: Stand[] = []
  const near: { x: number; z: number; i: number; land: number }[] = []
  for (let z = bz - 1; z <= bz + 1; z++)
    for (let x = bx - 1; x <= bx + 1; x++) {
      if (x < 0 || z < 0 || x >= m.width || z >= m.height) continue
      const i = z * m.width + x
      if (m.lands[i] !== EMPTY) near.push({ x, z, i, land: m.lands[i] })
    }
  // d'abord tout l'opaque, ensuite les surfaces transparentes (ombres, eau...)
  for (const translucent of [false, true])
    for (const b of near) {
      const alt = blockAltitude(m.altitudes?.[b.i])
      const cx = b.x * BLOCK_PX + BLOCK_PX / 2
      const cz = b.z * BLOCK_PX + BLOCK_PX / 2
      for (const p of landScene(rom, b.land, areaAt(b.i))) {
        const pos = [cx + p.pos[0], p.pos[1] + (p.terrain ? alt : 0), cz + p.pos[2]]
        for (const part of p.model.parts)
          if (isTranslucent(part, p.model.textures) === translucent) drawPart(c, part, p.model.textures, pos, p.scale)
      }
    }
  for (const b of near) stands.push(...blockStands(rom, b.land, b.x, b.z, m.altitudes?.[b.i]))
  return { base: c.color, top: topMask(c, stands) }
}
