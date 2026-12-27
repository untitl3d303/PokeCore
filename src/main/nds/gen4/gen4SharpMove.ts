// Décor net, objets à pièces mobiles (éoliennes...) : leurs états redessinés à k pixels par pixel du jeu, dans le
// seul rectangle qu'ils balaient, découpé à la pièce. L'image posée par-dessus la pièce reprend les pixels qui
// changent (au net ou à l'échelle 1, pour couvrir aussi les vignettes x1).
import { SHARP_PIECE, type SharpMotion, type SharpOptions } from '../../../shared/sharpDecor'
import { LIFT } from './gen4Heights'
import { drawScene, hasAnim, swept, type Instance } from './gen4AnimBlock'
import { Recorder, stateCount } from './gen4AnimCells'
import { makeCanvas, type Canvas } from './gen4Raster'
import type { Steps } from './gen4TileAnim'
import { BLOCK_PX, topMask, type BlockImage, type Stand } from './gen4Render'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { NdsRom } from '../ndsRom'

/** Mémoire de toutes les vues d'un objet, à l'échelle demandée. Au-delà, on n'en garde qu'une sur deux, trois... */
export const MOTION_LIMIT = 24 * 1024 * 1024
const FEWEST = 12 // moins de vues que ça : le mouvement serait haché, l'objet reste à l'échelle 1

/** États gardés pour tenir dans la mémoire, et leur déroulé ; null : objet trop gros. */
export function thinned(steps: Steps, bytes: number): { states: number[]; steps: Steps } | null {
  const count = stateCount(steps)
  if (bytes <= MOTION_LIMIT) return { states: Array.from({ length: count }, (_, s) => s), steps }
  const every = Math.ceil(bytes / MOTION_LIMIT)
  // un déroulé qui revient sur ses pas ne se découpe pas ainsi
  if (Math.ceil(count / every) < FEWEST || steps.some(([s], i) => s !== i)) return null
  const states = Array.from({ length: Math.ceil(count / every) }, (_, s) => s * every)
  return { states, steps: states.map((from, s) => [s, steps.slice(from, from + every).reduce((n, [, t]) => n + t, 0)]) }
}
const SHEET = 4096 // largeur visée d'une planche de vues

export type MotionPixels = Omit<SharpMotion, 'png' | 'top'> & { width: number; height: number; base: Uint8Array; top: Uint8Array | null }

interface Rect {
  x: number
  y: number
  w: number
  h: number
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

/** Vrai si l'objet peut toucher le rectangle (pixels du jeu) : écarte d'avance les triangles hors cadre. */
export function touches(i: Instance, x: number, y: number, w: number, h: number): boolean {
  if (i.motion) return true // sa forme change : gardé
  const [x0, y0, z0, x1, y1, z1] = boxOf(i.p.model)
  const [sx, sy, sz] = i.p.scale
  const [px, py, pz] = i.pos
  return (
    px + x1 * sx >= x - 1 &&
    px + x0 * sx <= x + w + 1 &&
    pz + z1 * sz - LIFT * (py + y0 * sy) >= y - 1 &&
    pz + z0 * sz - LIFT * (py + y1 * sy) <= y + h + 1
  )
}

const EVERYWHERE = { x0: -1e7, y0: -1e7, w: 2e7, h: 2e7 }

/** Mémoire des vues d'un objet à l'échelle k ; 0 s'il ne balaie rien. */
export function motionBytes(rom: NdsRom, i: Instance, k: number): number {
  const r = swept(rom, i, EVERYWHERE)
  return r ? r.w * r.h * k * k * 4 * stateCount(i.motion!.steps) : 0
}

export interface PieceMotion {
  items: MotionPixels[]
  bare: Uint8Array // 128 x 128 (pixels du jeu) : 1 = à laisser transparent dans la pièce (objet trop gros)
  heavy: number
}

/**
 * `near` : ce qui touche la pièce ; `big` : la même liste agrandie pour le dessin net. `at` : coin de la pièce en
 * pixels du jeu. `x1` : le bloc affiché dessous.
 */
export function renderMotion(rom: NdsRom, near: Instance[], big: Instance[], stands: Stand[], at: { x: number; y: number; size: number }, o: SharpOptions, x1: Pick<BlockImage, 'base' | 'top'>, gaps: boolean): PieceMotion {
  const k = o.scale
  const f = o.aa ? 2 : 1
  const s = k * f
  const out: PieceMotion = { items: [], bare: new Uint8Array(SHARP_PIECE * SHARP_PIECE), heavy: 0 }
  // d'abord tous les objets à l'échelle 1, puis leurs vues nettes (deux objets peuvent se chevaucher)
  const found: { n: number; obj: Instance; rect: Rect; kept: NonNullable<ReturnType<typeof thinned>>; moves: Uint8Array; mixed: Uint8Array; above: Uint8Array[] }[] = []
  const movers = new Uint8Array(SHARP_PIECE * SHARP_PIECE) // objets qui changent chaque pixel du jeu
  const around = (rect: Rect, list: Instance[]): Instance[] => list.filter((_, j) => touches(near[j], rect.x, rect.y, rect.w, rect.h))
  near.forEach((obj, n) => {
    if (!obj.motion) return
    const rect = swept(rom, obj, { x0: at.x, y0: at.y, w: at.size, h: at.size })
    if (!rect) return
    const { steps } = obj.motion
    const count = stateCount(steps)
    // à l'échelle 1 : les pixels que ses vignettes x1 changent, et dans quelle couche à chaque état
    const small = around(rect, near)
    const shots: Canvas[] = []
    let water: Uint8Array | undefined // pixels d'une surface animée : sa vignette x1 passe sur celle de l'objet
    for (let state = 0; state < count; state++) {
      const c = makeCanvas(rect.x, rect.y, rect.w, rect.h)
      if (!state && small.some((j) => hasAnim(rom, j))) c.rec = new Recorder(rect.w, rect.h, c.color)
      drawScene(rom, c, small, new Set([obj]), state)
      water ??= c.rec?.moving()
      c.rec = undefined
      shots.push(c)
    }
    const moves = new Uint8Array(rect.w * rect.h)
    for (const c of shots)
      for (let p = 0; p < moves.length; p++)
        if (c.color[p * 4] !== shots[0].color[p * 4] || c.color[p * 4 + 1] !== shots[0].color[p * 4 + 1] || c.color[p * 4 + 2] !== shots[0].color[p * 4 + 2]) moves[p] = 1
    // laissés à l'échelle 1 (pièce et vue transparentes) : tout ce qui change si l'objet est trop gros, sinon
    // les seuls pixels où une surface animée se mêle à l'objet
    const kept = thinned(steps, motionBytes(rom, obj, k))
    const mixed = moves.map((v, p) => (v && (!kept || water?.[p]) ? 1 : 0))
    for (let p = 0; p < mixed.length; p++) {
      const g = (rect.y - at.y + Math.floor(p / rect.w)) * SHARP_PIECE + rect.x - at.x + (p % rect.w)
      if (mixed[p]) out.bare[g] = 1
      if (moves[p]) movers[g]++
    }
    if (!kept) out.heavy++
    else found.push({ n, obj, rect, kept, moves, mixed, above: shots.map((c) => topMask(c, stands)) })
  })
  for (const { n, obj, rect, kept, moves, mixed, above } of found) {
    // pixels changés par un AUTRE objet : la vue de celui-ci, où l'autre est au repos, ne les recouvre pas
    const others = moves.map((v, p) => (movers[(rect.y - at.y + Math.floor(p / rect.w)) * SHARP_PIECE + rect.x - at.x + (p % rect.w)] > v ? 1 : 0))
    const item = views(rom, rect, kept.states, s, f, around(rect, big), big[n], stands, moves, mixed, others, above, at, x1, gaps)
    if (item) out.items.push({ ...item, x: rect.x - at.x, y: rect.y - at.y, w: rect.w, h: rect.h, steps: kept.steps })
  }
  return out
}

function views(rom: NdsRom, rect: Rect, states: number[], s: number, f: number, list: Instance[], obj: Instance, stands: Stand[], moves: Uint8Array, mixed: Uint8Array, others: Uint8Array, above: Uint8Array[], at: { x: number; y: number }, x1: Pick<BlockImage, 'base' | 'top'>, gaps: boolean): Pick<MotionPixels, 'width' | 'height' | 'base' | 'top' | 'cols'> | null {
  const k = s / f
  const count = states.length
  const [w, h] = [rect.w * k, rect.h * k]
  // chaque état dessiné au double (anticrénelage) puis moyenné, avec la part qui cache les personnages
  const full: Uint8Array[] = []
  const front: Uint8Array[] = []
  for (let state = 0; state < count; state++) {
    const c = makeCanvas(rect.x * s, rect.y * s, rect.w * s, rect.h * s)
    drawScene(rom, c, list, new Set([obj]), states[state])
    const hide = topMask(c, stands, s)
    const all = new Uint8Array(w * h * 4)
    const near = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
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
        const o = (y * w + x) * 4
        if (a) {
          all[o] = Math.round(r / a)
          all[o + 1] = Math.round(g / a)
          all[o + 2] = Math.round(b / a)
          all[o + 3] = Math.round(a / (f * f))
        }
        if (ha) {
          near[o] = Math.round(hr / ha)
          near[o + 1] = Math.round(hg / ha)
          near[o + 2] = Math.round(hb / ha)
          near[o + 3] = Math.round(ha / (f * f))
        }
      }
    full.push(all)
    front.push(near)
  }
  // pixels repris : ceux qui changent au net, ou dont la vignette x1 change
  const kept = new Uint8Array(w * h)
  for (let p = 0; p < kept.length; p++) {
    const low = Math.floor(Math.floor(p / w) / k) * rect.w + Math.floor((p % w) / k)
    const o = p * 4
    if (mixed[low]) continue
    kept[p] = moves[low] || full.some((v) => v[o] !== full[0][o] || v[o + 1] !== full[0][o + 1] || v[o + 2] !== full[0][o + 2] || v[o + 3] !== full[0][o + 3]) ? 1 : 0
  }
  const cols = Math.max(1, Math.min(count, Math.floor(SHEET / w)))
  const [width, height] = [cols * w, Math.ceil(count / cols) * h]
  const base = new Uint8Array(width * height * 4)
  const top = new Uint8Array(base.length)
  let drawn = false
  let high = false
  for (let state = 0; state < count; state++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x
        const to = ((Math.floor(state / cols) * h + y) * width + (state % cols) * w + x) * 4
        const [lx, ly] = [Math.floor(x / k), Math.floor(y / k)]
        const low = ly * rect.w + lx
        const under = (rect.y - at.y + ly + ((at.y % BLOCK_PX) + BLOCK_PX) % BLOCK_PX) * BLOCK_PX + (((at.x % BLOCK_PX) + BLOCK_PX) % BLOCK_PX) + rect.x - at.x + lx
        const view = full[state].subarray(p * 4, p * 4 + 4)
        const filled = !view[3] && gaps && x1.base[under * 4 + 3] ? x1.base.subarray(under * 4, under * 4 + 4) : view
        if (kept[p]) {
          base.set(filled, to)
          drawn = true
        }
        if (mixed[low]) continue
        if (kept[p] && (x1.top[under] || above[states[state]][low])) top.set(filled, to)
        else if (!x1.top[under] && !others[low] && front[state][p * 4 + 3]) top.set(front[state].subarray(p * 4, p * 4 + 4), to)
        if (top[to + 3]) high = true
      }
  return drawn || high ? { width, height, base, top: high ? top : null, cols } : null
}
