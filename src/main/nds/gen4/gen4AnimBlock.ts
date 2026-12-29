// Dessin d'un bloc avec ce qui bouge : quelle animation pour quel morceau, et les objets dont les pièces tournent
// (redessinés état par état dans le seul rectangle qu'ils balayent).
import { LIFT } from './gen4Heights'
import { areaOf, landScene, posedModel, type Placed } from './gen4Area'
import { CellSet } from './gen4AnimCells'
import { drawPart, isTranslucent, makeCanvas, type Canvas } from './gen4Raster'
import { groundAnims, propLoops, propMotion, propPartAnim, type GroundAnim, type PartAnim } from './gen4TileAnim'
import type { DsMeshPart, DsModel } from '../../../shared/ds3d/mdl0'
import type { NdsRom } from '../ndsRom'

export interface Instance {
  p: Placed
  pos: [number, number, number]
  area: number
  motion: ReturnType<typeof propMotion>
}

const ground = new WeakMap<GroundAnim, PartAnim>()
const parts = new WeakMap<DsModel, Map<DsMeshPart, PartAnim | undefined>>()

function partAnim(rom: NdsRom, i: Instance, model: DsModel, part: DsMeshPart): PartAnim | undefined {
  if (i.p.terrain) {
    const g = part.textureName ? groundAnims(rom).get(part.textureName) : undefined
    if (!g) return undefined
    let a = ground.get(g)
    if (!a) ground.set(g, (a = { steps: g.steps, texture: (s) => g.frames[s] }))
    return a
  }
  let cache = parts.get(model)
  if (!cache) parts.set(model, (cache = new Map()))
  if (!cache.has(part)) cache.set(part, propPartAnim(propLoops(rom, i.p.prop!, areaOf(rom, i.area).build), part.material, areaOf(rom, i.area).propTex))
  return cache.get(part)
}

// même objet à l'œil : chaque sommet de l'un a son pareil dans l'autre, avec la même couleur
function sameShape(a: DsModel | null, b: DsModel | null): boolean {
  if (!a || !b) return false
  const points = (m: DsModel): number[][] => m.parts.flatMap((p, n) => Array.from({ length: p.pos.length / 3 }, (_, k) => [n, p.pos[k * 3], p.pos[k * 3 + 1], p.pos[k * 3 + 2]]))
  const to = points(b)
  return points(a).every((p) => to.some((q) => p[0] === q[0] && Math.hypot(p[1] - q[1], p[2] - q[2], p[3] - q[3]) < 0.1))
}

const motions = new WeakMap<NdsRom, Map<string, ReturnType<typeof propMotion>>>()
function motionOf(rom: NdsRom, area: number, prop: number): ReturnType<typeof propMotion> {
  let known = motions.get(rom)
  if (!known) motions.set(rom, (known = new Map()))
  const { build } = areaOf(rom, area)
  const key = `${build}:${prop}`
  let m = known.get(key)
  if (m === undefined) {
    let n = 0
    const at = (pose: Parameters<typeof posedModel>[4]): DsModel | null => posedModel(rom, area, prop, `boucle${n++}`, pose)
    known.set(key, (m = propMotion(propLoops(rom, prop, build), (a, b) => sameShape(at(a), at(b)))))
  }
  return m
}

/** Vrai si une surface de l'objet change d'image ou défile. */
export const hasAnim = (rom: NdsRom, i: Instance): boolean => i.p.model.parts.some((part) => partAnim(rom, i, i.p.model, part) !== undefined)

/** Tout ce que les terrains voisins posent, avec sa place dans le monde. */
export function instances(rom: NdsRom, land: number, area: number, cx: number, cz: number, altitude: number): Instance[] {
  return landScene(rom, land, area).filter((p) => !p.lift).map((p) => ({
    p,
    pos: [cx + p.pos[0], p.pos[1] + (p.terrain ? altitude : 0), cz + p.pos[2]],
    area,
    motion: p.prop === undefined ? null : motionOf(rom, area, p.prop)
  }))
}

const posed = (rom: NdsRom, i: Instance, state: number): DsModel =>
  (i.motion && posedModel(rom, i.area, i.p.prop!, String(state), i.motion.pose(state))) || i.p.model

/** Tout l'opaque, puis les surfaces transparentes. `state` : l'état des objets qui remuent donnés. */
export function drawScene(rom: NdsRom, c: Canvas, list: Instance[], moving?: Set<Instance>, state = 0): void {
  for (const translucent of [false, true])
    for (const i of list) {
      const model = i.motion ? posed(rom, i, moving?.has(i) ? state : 0) : i.p.model
      for (const part of model.parts)
        if (isTranslucent(part, model.textures) === translucent) drawPart(c, part, model.textures, i.pos, i.p.scale, c.rec && partAnim(rom, i, model, part))
    }
}

// rectangle (pixels d'écran, calé sur 16) balayé par un objet pendant tout son mouvement
export function swept(rom: NdsRom, i: Instance, c: Pick<Canvas, 'x0' | 'y0' | 'w' | 'h'>): { x: number; y: number; w: number; h: number } | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [s] of i.motion!.steps)
    for (const part of posed(rom, i, s).parts)
      for (let k = 0; k < part.pos.length; k += 3) {
        const x = part.pos[k] * i.p.scale[0] + i.pos[0]
        const y = part.pos[k + 2] * i.p.scale[2] + i.pos[2] - LIFT * (part.pos[k + 1] * i.p.scale[1] + i.pos[1])
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  x0 = Math.max(c.x0, Math.floor(x0 / 16) * 16)
  y0 = Math.max(c.y0, Math.floor(y0 / 16) * 16)
  x1 = Math.min(c.x0 + c.w, Math.ceil(x1 / 16) * 16)
  y1 = Math.min(c.y0 + c.h, Math.ceil(y1 / 16) * 16)
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

/** Objets à pièces mobiles : chaque état redessiné, seuls les pixels qui changent sont gardés. */
export function motionCells(rom: NdsRom, block: Canvas, list: Instance[], set: CellSet, mask: (c: Canvas) => Uint8Array): void {
  for (const i of list) {
    if (!i.motion) continue
    const r = swept(rom, i, block)
    if (!r) continue
    const { steps } = i.motion
    const shots = steps.map(([s]) => {
      const c = makeCanvas(r.x, r.y, r.w, r.h)
      drawScene(rom, c, list, new Set([i]), s)
      return { c, top: mask(c) }
    })
    for (let p = 0; p < r.w * r.h; p++) {
      const first = shots[0].c.color
      if (shots.every(({ c }) => c.color[p * 4] === first[p * 4] && c.color[p * 4 + 1] === first[p * 4 + 1] && c.color[p * 4 + 2] === first[p * 4 + 2])) continue
      const x = r.x - block.x0 + (p % r.w)
      const y = r.y - block.y0 + Math.floor(p / r.w)
      shots.forEach(({ c, top }, s) => set.put(steps, x, y, s, top[p] ? 1 : 0, c.color, p * 4))
    }
  }
}
