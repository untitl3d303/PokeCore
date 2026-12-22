// Parcours en largeur de tout Sinnoh avec les règles de la scène de carte (Surf et Cascade permis) : dit où le
// joueur peut aller à pied. Sert à prouver que la Ligue est atteignable.
import { elevationAt, elevationBlocks, nextElevation, startElevation, surfStep } from '@shared/elevation'
import type { MapData } from '@shared/maps'
import { sinnohZone } from '@shared/sinnoh'
import { ARROW_WARP } from '@shared/spinTiles'
import { wallBlocks, type WallDir } from '@shared/tileWalls'
import { resolveSpawn } from '@shared/transition'
import { behaviorOfAttr } from '@shared/wild'
import { doorEnterable, isStepWarp } from '@shared/warpTiles'
import { forcedSlide, waterfallBlocksStep } from '@shared/dive'
import type { SinnohMap } from './sinnohMap'

interface State {
  zone: number
  x: number
  y: number
  elev: number
  surf: boolean
}

export interface Reach {
  zones: Map<number, Set<number>> // zone -> cases atteintes (y * largeur + x)
  states: number
}

const DIRS: [WallDir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]

const outside = (m: SinnohMap, x: number, y: number): boolean =>
  x < 0 || y < 0 || x >= m.width || y >= m.height || m.owned?.[y * m.width + x] === 0

export function sinnohReach(mapOf: (zone: number) => SinnohMap, start: { zone: number; x: number; y: number }): Reach {
  const maps = new Map<number, SinnohMap | null>()
  const load = (z: number): SinnohMap | null => {
    let m = maps.get(z)
    if (m === undefined) {
      try {
        m = mapOf(z)
      } catch {
        m = null
      }
      maps.set(z, m)
    }
    return m
  }
  const seen = new Set<string>()
  const zones = new Map<number, Set<number>>()
  const queue: State[] = []
  const push = (s: State): void => {
    const key = `${s.zone},${s.x},${s.y},${s.elev},${+s.surf}`
    if (seen.has(key)) return
    seen.add(key)
    queue.push(s)
    let cells = zones.get(s.zone)
    if (!cells) zones.set(s.zone, (cells = new Set()))
    cells.add(s.y * load(s.zone)!.width + s.x)
  }
  /** Arrivée sur une carte : par une porte ou par un bord. */
  const arrive = (zone: number, x: number, y: number): void => {
    const m = load(zone)
    if (!m) return
    push({ zone, x, y, elev: startElevation(elevationAt(m, x, y)), surf: m.collision[y * m.width + x] === 2 })
  }
  const warp = (m: SinnohMap, x: number, y: number): boolean => {
    const w = m.warps.find((p) => p.x === x && p.y === y)
    if (!w) return false
    const zone = sinnohZone(w.group, w.index)
    const dest = load(zone)
    if (dest) {
      const to = resolveSpawn(dest as MapData, { kind: 'warp', group: w.group, index: w.index, warpId: w.warpId, x, y })
      if (to) arrive(zone, to.x, to.y)
    }
    return true
  }

  arrive(start.zone, start.x, start.y)
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q]
    const m = load(s.zone)!
    const attrAt = (x: number, y: number): number => (outside(m, x, y) ? 0 : behaviorOfAttr(m.wildAttr?.[y * m.width + x]))
    const walled = (ax: number, ay: number, bx: number, by: number, dir: WallDir): boolean =>
      !!m.walls && !outside(m, ax, ay) && !outside(m, bx, by) && wallBlocks(m.walls[ay * m.width + ax], m.walls[by * m.width + bx], dir)
    const free = (x: number, y: number, elev: number): boolean => {
      if (outside(m, x, y)) return false
      const c = m.collision[y * m.width + x]
      return (c === 0 || c === 3) && !elevationBlocks(elev, elevationAt(m, x, y))
    }
    /** Fin d'un pas de (px, py) à (x, y) : hauteur, porte sous les pieds, glissade. */
    const enter = (px: number, py: number, x: number, y: number, dir: WallDir, surf: boolean, before: number, depth = 0): void => {
      const elev = nextElevation(before, elevationAt(m, x, y), elevationAt(m, px, py))
      const beh = attrAt(x, y)
      if (!ARROW_WARP[beh] && isStepWarp(m.wildAttr?.[y * m.width + x]) && warp(m, x, y)) return
      const slide = forcedSlide(beh, dir, surf && dir === 'up')
      if (slide && depth < 200) {
        const [, dx, dy] = DIRS.find((d) => d[0] === slide.dir)!
        const ax = x + dx
        const ay = y + dy
        const open = !outside(m, ax, ay) && (surf ? surfStep(m.collision[ay * m.width + ax], elevationAt(m, ax, ay), elev) === 'swim' : free(ax, ay, elev))
        if (open && !walled(x, y, ax, ay, slide.dir)) return enter(x, y, ax, ay, slide.dir, surf, elev, depth + 1)
      }
      push({ zone: s.zone, x, y, elev, surf })
    }

    for (const [dir, dx, dy] of DIRS) {
      // tapis, escaliers et sorties : on part en poussant dans leur sens
      if (!outside(m, s.x, s.y) && ARROW_WARP[attrAt(s.x, s.y)] === dir && warp(m, s.x, s.y)) continue
      const nx = s.x + dx
      const ny = s.y + dy
      if (outside(m, nx, ny)) {
        let crossed = false
        for (const c of m.connections) {
          const zone = sinnohZone(c.group, c.index)
          const nb = load(zone)
          if (!nb || !c.at) continue
          const lx = nx - c.at.x
          const ly = ny - c.at.y
          if (outside(nb, lx, ly)) continue
          const i = ly * nb.width + lx
          const v = nb.collision[i]
          if ((v === 0 || v === 3 || (s.surf && v === 2)) && !nb.ledges?.[i]) arrive(zone, lx, ly)
          crossed = true
          break
        }
        if (!crossed) warp(m, s.x, s.y)
        continue
      }
      if (walled(s.x, s.y, nx, ny, dir)) continue
      const i = ny * m.width + nx
      const ledge = m.ledges?.[i] ?? 0
      if (ledge) {
        const lx = nx + dx
        const ly = ny + dy
        if (['right', 'left', 'up', 'down'][ledge - 1] === dir && free(lx, ly, s.elev)) enter(s.x, s.y, lx, ly, dir, false, s.elev)
        continue
      }
      const coll = m.collision[i]
      if (s.surf) {
        if (waterfallBlocksStep(attrAt(s.x, s.y), attrAt(nx, ny), dir)) {
          enter(s.x, s.y, nx, ny, dir, true, s.elev) // CASCADE : on la monte
          continue
        }
        const how = surfStep(coll, elevationAt(m, nx, ny), s.elev)
        if (how !== 'block') enter(s.x, s.y, nx, ny, dir, how === 'swim', s.elev)
        continue
      }
      const door = m.warps.some((p) => p.x === nx && p.y === ny) && doorEnterable(m.wildAttr?.[i], dir)
      if (free(nx, ny, s.elev) || door) enter(s.x, s.y, nx, ny, dir, false, s.elev)
      else if (coll === 2) enter(s.x, s.y, nx, ny, dir, true, s.elev) // SURF
    }
  }
  return { zones, states: seen.size }
}
