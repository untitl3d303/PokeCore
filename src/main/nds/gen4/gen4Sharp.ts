// Décor net : UNE pièce (128 x 128 pixels du jeu) d'un bloc, dessinée à `scale` pixels par pixel du jeu.
// Elle se pose par-dessus l'image habituelle (x1), qui reste dessous.
import { SHARP_PIECE, type SharpOptions } from '../../../shared/sharpDecor'
import { LIFT, blockAltitude } from './gen4Heights'
import { drawScene, instances, swept, type Instance } from './gen4AnimBlock'
import { makeCanvas } from './gen4Raster'
import { refinedModel } from './gen4SharpTex'
import { BLOCK_PX, blockStands, topMask, type BlockImage, type Stand } from './gen4Render'
import { gappyArea } from './gen4Area'
import type { MapMatrix } from './gen4Maps'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { NdsRom } from '../ndsRom'

export interface PiecePixels {
  size: number // côté en pixels dessinés
  base: Uint8Array // RGBA
  top: Uint8Array | null // RGBA : ce qui passe devant les personnages ; null : rien
}

// étendue d'un modèle : x, y (hauteur), z — minimum puis maximum
const boxes = new WeakMap<DsModel, number[]>()
function boxOf(m: DsModel): number[] {
  let b = boxes.get(m)
  if (b) return b
  b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (const part of m.parts)
    for (let k = 0; k < part.pos.length; k++) {
      b[k % 3] = Math.min(b[k % 3], part.pos[k])
      b[3 + (k % 3)] = Math.max(b[3 + (k % 3)], part.pos[k])
    }
  boxes.set(m, b)
  return b
}

/** Vrai si l'objet peut toucher la pièce de coin x, y (pixels du jeu) : écarte d'avance les triangles hors cadre. */
function touches(i: Instance, x: number, y: number): boolean {
  if (i.motion) return true // sa forme change : gardé
  const [x0, y0, z0, x1, y1, z1] = boxOf(i.p.model)
  const [sx, sy, sz] = i.p.scale
  const [px, py, pz] = i.pos
  return (
    px + x1 * sx >= x - 1 &&
    px + x0 * sx <= x + SHARP_PIECE + 1 &&
    pz + z1 * sz - LIFT * (py + y0 * sy) >= y - 1 &&
    pz + z0 * sz - LIFT * (py + y1 * sy) <= y + SHARP_PIECE + 1
  )
}

const scaled = (i: Instance, s: number, ground: 0 | 1 | 2): Instance => ({
  ...i,
  pos: [i.pos[0] * s, i.pos[1] * s, i.pos[2] * s],
  p: { ...i.p, scale: [i.p.scale[0] * s, i.p.scale[1] * s, i.p.scale[2] * s], model: i.p.terrain ? refinedModel(i.p.model, ground) : i.p.model }
})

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
  const list: Instance[] = []
  const stands: Stand[] = []
  for (let z = bz - 1; z <= bz + 1; z++)
    for (let x = bx - 1; x <= bx + 1; x++) {
      if (x < 0 || z < 0 || x >= m.width || z >= m.height) continue
      const i = z * m.width + x
      if (m.lands[i] === 0xffff) continue
      list.push(...instances(rom, m.lands[i], areaAt(i), x * BLOCK_PX + BLOCK_PX / 2, z * BLOCK_PX + BLOCK_PX / 2, blockAltitude(m.altitudes?.[i])))
      stands.push(...blockStands(rom, m.lands[i], x, z, m.altitudes?.[i]))
    }
  const near = list.filter((i) => touches(i, gx, gy))
  const size = SHARP_PIECE * k
  const c = makeCanvas(gx * s, gy * s, SHARP_PIECE * s, SHARP_PIECE * s)
  drawScene(rom, c, near.map((i) => scaled(i, s, o.ground)))
  const hide = topMask(c, stands, s)
  // pixels qu'un objet à pièces mobiles balaie : ses vignettes animées doivent rester visibles
  const moving = near.filter((i) => i.motion).map((i) => swept(rom, i, { x0: gx, y0: gy, w: SHARP_PIECE, h: SHARP_PIECE })).filter((r) => r !== null)
  const base = new Uint8Array(size * size * 4)
  const top = new Uint8Array(size * size * 4)
  const gaps = gappyArea(rom, areaAt(bz * m.width + bx))
  let drawn = false
  let high = false
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      const under = (py + Math.floor(y / k)) * BLOCK_PX + px + Math.floor(x / k) // le pixel x1 dessous
      let a = 0, r = 0, g = 0, b = 0, ha = 0, hr = 0, hg = 0, hb = 0
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const p = (y * f + j) * c.w + x * f + i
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
      } else if (gaps && x1.base[under * 4 + 3]) base.set(x1.base.subarray(under * 4, under * 4 + 4), at) // trou comblé, agrandi
      if (base[at + 3]) drawn = true
      // Couche haute. Là où l'image x1 en a une (elle reste dessous, devant les personnages), on la recouvre
      // entièrement avec le dessin net ; autour, les sous-pixels cachants ajoutent leur part.
      if (x1.top[under]) {
        top.set(base.subarray(at, at + 4), at)
        if (base[at + 3]) high = true
      } else if (ha && !moving.some((q) => inside(q, gx + Math.floor(x / k), gy + Math.floor(y / k)))) {
        top[at] = Math.round(hr / ha)
        top[at + 1] = Math.round(hg / ha)
        top[at + 2] = Math.round(hb / ha)
        top[at + 3] = Math.round(ha / (f * f))
        high = true
      }
    }
  return drawn ? { size, base, top: high ? top : null } : null
}

const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
