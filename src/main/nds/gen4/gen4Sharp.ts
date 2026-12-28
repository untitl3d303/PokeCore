// Décor net : UNE pièce (128 x 128 pixels du jeu) d'un bloc, dessinée à `scale` pixels par pixel du jeu.
// Elle se pose par-dessus l'image habituelle (x1), qui reste dessous.
import { SHARP_PIECE, type SharpOptions } from '../../../shared/sharpDecor'
import { packHeight } from '../../../shared/dsAmbience'
import { LIFT, blockAltitude } from './gen4Heights'
import { drawScene, hasAnim, instances, swept, type Instance } from './gen4AnimBlock'
import { Recorder } from './gen4AnimCells'
import { renderMotion, touches, type MotionPixels } from './gen4SharpMove'
import { makeCanvas } from './gen4Raster'
import { refinedModel } from './gen4SharpTex'
import { BLOCK_PX, blockStands, markOver, topMask, type BlockImage, type Stand } from './gen4Render'
import { gappyArea } from './gen4Area'
import type { Tile } from './gen4Tiles'
import type { MapMatrix } from './gen4Maps'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { NdsRom } from '../ndsRom'

export interface PiecePixels {
  size: number // côté en pixels dessinés
  base: Uint8Array // RGBA
  top: Uint8Array | null // RGBA : ce qui passe devant les personnages ; null : rien
  motion: MotionPixels[] // objets à pièces mobiles, leurs états
  heavy: number // objets trop gros laissés à l'échelle 1
}

const scaled = (i: Instance, s: number, ground: 0 | 1 | 2): Instance => ({
  ...i,
  pos: [i.pos[0] * s, i.pos[1] * s, i.pos[2] * s],
  p: { ...i.p, scale: [i.p.scale[0] * s, i.p.scale[1] * s, i.p.scale[2] * s], model: i.p.terrain ? refinedModel(i.p.model, ground) : i.p.model }
})

// objets et cases occupables du bloc et de ses voisins
function around(rom: NdsRom, m: MapMatrix, bx: number, bz: number, areaAt: (i: number) => number): { list: Instance[]; stands: Stand[] } {
  const list: Instance[] = []
  const stands: Stand[] = []
  const tiles = new Map<string, Tile>()
  for (let z = bz - 1; z <= bz + 1; z++)
    for (let x = bx - 1; x <= bx + 1; x++) {
      if (x < 0 || z < 0 || x >= m.width || z >= m.height) continue
      const i = z * m.width + x
      if (m.lands[i] === 0xffff) continue
      list.push(...instances(rom, m.lands[i], areaAt(i), x * BLOCK_PX + BLOCK_PX / 2, z * BLOCK_PX + BLOCK_PX / 2, blockAltitude(m.altitudes?.[i])))
      stands.push(...blockStands(rom, m.lands[i], x, z, m.altitudes?.[i], tiles))
    }
  return { list, stands: markOver(stands, tiles) }
}

/** Relief de la même pièce, pour le brouillard (shared/dsAmbience packHeight) ; mêmes contours que `renderPiece`.
 * Échelle 1 lissée : l'ébauche, dont la couche haute déborde d'un pixel pour couvrir les bords adoucis du décor net. */
export function renderRelief(rom: NdsRom, m: MapMatrix, bx: number, bz: number, areaAt: (i: number) => number, n: number, o: Pick<SharpOptions, 'scale' | 'aa'>, x1: Pick<BlockImage, 'base' | 'top'>): { size: number; data: Uint8Array } | null {
  const k = o.scale
  const rough = k === 1 && o.aa
  const f = o.aa && !rough ? 2 : 1
  const s = k * f
  const px = (n % 4) * SHARP_PIECE
  const py = Math.floor(n / 4) * SHARP_PIECE
  const [gx, gy] = [bx * BLOCK_PX + px, bz * BLOCK_PX + py]
  const { list, stands } = around(rom, m, bx, bz, areaAt)
  const c = makeCanvas(gx * s, gy * s, SHARP_PIECE * s, SHARP_PIECE * s)
  drawScene(rom, c, list.filter((i) => touches(i, gx, gy, SHARP_PIECE, SHARP_PIECE)).map((i) => scaled(i, s, 0)))
  const hide = topMask(c, stands, s)
  const floor = blockAltitude(m.altitudes?.[bz * m.width + bx])
  const size = SHARP_PIECE * k
  const data = new Uint8Array(size * size * 4)
  let drawn = false
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      const under = (py + Math.floor(y / k)) * BLOCK_PX + px + Math.floor(x / k)
      let sum = 0, count = 0, high = 0
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const p = (y * f + j) * c.w + x * f + i
          if (hide[p]) high += c.color[p * 4 + 3]
          if (c.height[p] === -Infinity) continue
          sum += c.height[p] / s
          count++
        }
      data[at + 3] = 255
      if (!count && !x1.base[under * 4 + 3]) continue
      const v = packHeight(count ? sum / count : floor)
      data[at] = v >> 8
      data[at + 1] = v & 255
      data[at + 2] = x1.top[under] ? 255 : Math.round(high / (f * f))
      drawn = true
    }
  if (rough) {
    const high = data.filter((_, i) => i % 4 === 2)
    for (let i = 0; i < high.length; i++) {
      const x = i % size
      if (high[i]) for (const j of [i - size, i + size, ...(x ? [i - 1] : []), ...(x < size - 1 ? [i + 1] : [])]) if (j >= 0 && j < high.length) data[j * 4 + 2] = 255
    }
  }
  return drawn ? { size, data } : null
}

/**
 * Pièce `n` (0 à 15, ligne par ligne) du bloc bx, bz. `x1` : le bloc tel qu'il est affiché (fond et masque de la
 * couche haute). `scale` 1 est admis (contrôle contre le dessin habituel). null : pièce vide.
 */
export function renderPiece(rom: NdsRom, m: MapMatrix, bx: number, bz: number, areaAt: (i: number) => number, n: number, o: SharpOptions, x1: Pick<BlockImage, 'base' | 'top'>): PiecePixels | null {
  const k = o.scale
  const f = o.aa ? 2 : 1
  const s = k * f
  const px = (n % 4) * SHARP_PIECE
  const py = Math.floor(n / 4) * SHARP_PIECE
  const [gx, gy] = [bx * BLOCK_PX + px, bz * BLOCK_PX + py]
  const { list, stands } = around(rom, m, bx, bz, areaAt)
  const near = list.filter((i) => touches(i, gx, gy, SHARP_PIECE, SHARP_PIECE))
  const size = SHARP_PIECE * k
  const c = makeCanvas(gx * s, gy * s, SHARP_PIECE * s, SHARP_PIECE * s)
  const big = near.map((i) => scaled(i, s, o.ground))
  if (near.some((i) => hasAnim(rom, i))) c.rec = new Recorder(c.w, c.h, c.color)
  drawScene(rom, c, big)
  const water = c.rec?.moving() // surfaces animées : laissées transparentes, l'eau x1 bouge dessous
  c.rec = undefined
  const hide = topMask(c, stands, s)
  // pixels qu'un objet à pièces mobiles balaie : ses vignettes animées doivent rester visibles
  const moving = near.filter((i) => i.motion).map((i) => swept(rom, i, { x0: gx, y0: gy, w: SHARP_PIECE, h: SHARP_PIECE })).filter((r) => r !== null)
  const gaps = gappyArea(rom, areaAt(bz * m.width + bx))
  const motion = renderMotion(rom, near, big, stands, { x: gx, y: gy, size: SHARP_PIECE }, o, x1, gaps)
  const base = new Uint8Array(size * size * 4)
  const top = new Uint8Array(size * size * 4)
  let drawn = false
  let high = false
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      const under = (py + Math.floor(y / k)) * BLOCK_PX + px + Math.floor(x / k) // le pixel x1 dessous
      const lx = Math.floor(x / k), ly = Math.floor(y / k)
      // un objet trop gros pour être redessiné : ses vignettes x1 restent à découvert
      const bare = motion.bare[ly * SHARP_PIECE + lx] === 1
      const shows = x1.base[under * 4 + 3] > 0 // jamais de trou : transparent seulement sur un décor x1 dessiné
      let a = 0, r = 0, g = 0, b = 0, ha = 0, hr = 0, hg = 0, hb = 0, left = bare
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const p = (y * f + j) * c.w + x * f + i
          if (bare) continue
          if (shows && water?.[p]) {
            left = true
            continue
          }
          const al = c.color[p * 4 + 3]
          if (!al) continue
          const [cr, cg, cb] = [c.color[p * 4] * al, c.color[p * 4 + 1] * al, c.color[p * 4 + 2] * al]
          a += al
          r += cr
          g += cg
          b += cb
          if (hide[p]) {
            ha += al
            hr += cr
            hg += cg
            hb += cb
          }
        }
      if (a) {
        base[at] = Math.round(r / a)
        base[at + 1] = Math.round(g / a)
        base[at + 2] = Math.round(b / a)
        base[at + 3] = Math.round(a / (f * f))
      } else if (!left && gaps && shows) base.set(x1.base.subarray(under * 4, under * 4 + 4), at) // trou comblé, agrandi
      if (base[at + 3] || left) drawn = true
      // Couche haute. Là où l'image x1 en a une (elle reste dessous, devant les personnages), on la recouvre
      // entièrement avec le dessin net ; autour, les sous-pixels cachants ajoutent leur part.
      if (x1.top[under]) {
        top.set(base.subarray(at, at + 4), at)
        if (base[at + 3]) high = true
      } else if (ha && !moving.some((q) => inside(q, gx + lx, gy + ly))) {
        top[at] = Math.round(hr / ha)
        top[at + 1] = Math.round(hg / ha)
        top[at + 2] = Math.round(hb / ha)
        top[at + 3] = Math.round(ha / (f * f))
        high = true
      }
    }
  return drawn ? { size, base, top: high ? top : null, motion: motion.items, heavy: motion.heavy } : null
}

const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
