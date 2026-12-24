// Parcours en largeur de tout Sinnoh avec les règles de la scène de carte (Surf et Cascade permis) : dit où le
// joueur peut aller à pied. Sert à prouver que la Ligue est atteignable.
import type { DwRide } from '@shared/distortion'
import { elevationAt, elevationBlocks, nextElevation, startElevation, surfStep } from '@shared/elevation'
import type { MapData } from '@shared/maps'
import { sinnohZone } from '@shared/sinnoh'
import { ARROW_WARP, SPIN_STOP, spinDir } from '@shared/spinTiles'
import { wallBlocks, type WallDir } from '@shared/tileWalls'
import { resolveSpawn } from '@shared/transition'
import { behaviorOfAttr } from '@shared/wild'
import { doorEnterable, isStepWarp } from '@shared/warpTiles'
import { forcedSlide, waterfallBlocksStep } from '@shared/dive'
import { EM_MUDDY_SLOPE } from '@shared/gameProfile'
import { DS_WHIRLPOOL } from '@shared/johtoField'
import { DS_BIKE_BRIDGE, DS_RAMP_EAST, DS_RAMP_WEST, climbsToward, isClimb } from '@shared/sinnohField'
import type { SinnohMap } from './sinnohMap'

export interface State {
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

export interface ReachAbilities {
  surf: boolean
  cascade: boolean
  climb: boolean // ESCALADE
  bike: boolean // ponts étroits et pentes boueuses
  whirl: boolean // SIPHON (Johto)
}

export interface ReachOptions {
  local?: boolean // ne pas quitter la zone de départ (les sorties sont seulement signalées)
  blocked?: (zone: number, x: number, y: number) => boolean // case occupée (personnage immobile)
  onExit?: (x: number, y: number, door: boolean) => void // porte prise (sa case) ou bord franchi (la case quittée)
  done?: () => boolean // assez vu : le parcours s'arrête
  ride?: (r: DwRide) => boolean // Monde Distorsion : cet ascenseur est-il là ?
  visit?: (state: State, from: State | null) => void // chaque état atteint et celui d'avant (pour retrouver le chemin)
  can?: Partial<ReachAbilities> // capacités absentes ; par défaut toutes (les obstacles passent par `blocked`)
}

export function sinnohReach(mapOf: (zone: number) => SinnohMap, start: { zone: number; x: number; y: number }, options: ReachOptions = {}): Reach {
  const { local, blocked = () => false, onExit, done } = options
  const can: ReachAbilities = { surf: true, cascade: true, climb: true, bike: true, whirl: true, ...options.can }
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
  const seen = new Set<number>()
  const zones = new Map<number, Set<number>>()
  const queue: State[] = []
  let from: State | null = null
  const push = (s: State): void => {
    const key = ((s.zone * 4096 + s.y) * 4096 + s.x) * 32 + s.elev * 2 + +s.surf
    if (seen.has(key)) return
    seen.add(key)
    queue.push(s)
    options.visit?.(s, from)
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
    onExit?.(x, y, true)
    const zone = sinnohZone(w.group, w.index)
    if (local && zone !== start.zone) return true
    const dest = load(zone)
    if (dest) {
      const to = resolveSpawn(dest as MapData, { kind: 'warp', group: w.group, index: w.index, warpId: w.warpId, x, y })
      if (to) arrive(zone, to.x, to.y)
    }
    return true
  }

  arrive(start.zone, start.x, start.y)
  for (let q = 0; q < queue.length && !done?.(); q++) {
    const s = queue[q]
    from = s
    const m = load(s.zone)!
    // Monde Distorsion : la case porte un ascenseur ou une dalle mobile (son script emmène le joueur)
    for (const r of m.dw?.rides ?? []) {
      if (r.x !== s.x || r.y !== s.y || !options.ride?.(r) || (local && r.zone !== start.zone) || !load(r.zone)) continue
      arrive(r.zone, r.tx, r.ty)
    }
    const attrAt = (x: number, y: number): number => (outside(m, x, y) ? 0 : behaviorOfAttr(m.wildAttr?.[y * m.width + x]))
    const walled = (ax: number, ay: number, bx: number, by: number, dir: WallDir): boolean =>
      !!m.walls && !outside(m, ax, ay) && !outside(m, bx, by) && wallBlocks(m.walls[ay * m.width + ax], m.walls[by * m.width + bx], dir)
    const free = (x: number, y: number, elev: number): boolean => {
      if (outside(m, x, y) || blocked(s.zone, x, y)) return false
      const c = m.collision[y * m.width + x]
      if (!can.bike && attrAt(x, y) === DS_BIKE_BRIDGE && (m.elevations?.[y * m.width + x] !== 15 || elev === 4)) return false
      return (c === 0 || c === 3) && !elevationBlocks(elev, elevationAt(m, x, y))
    }
    /** Fin d'un pas de (px, py) à (x, y) : hauteur, porte sous les pieds, glissade. */
    const enter = (px: number, py: number, x: number, y: number, dir: WallDir, surf: boolean, before: number, depth = 0, spinning: WallDir | null = null): void => {
      if (blocked(s.zone, x, y)) return
      const elev = nextElevation(before, elevationAt(m, x, y), elevationAt(m, px, py))
      const beh = attrAt(x, y)
      // pente boueuse : on retombe tant qu'on ne la monte pas à vélo
      if (beh === EM_MUDDY_SLOPE && !(can.bike && dir === 'up') && depth < 200 && free(x, y + 1, before)) return enter(x, y, x, y + 1, 'down', surf, elev, depth + 1)
      if (!ARROW_WARP[beh] && isStepWarp(m.wildAttr?.[y * m.width + x]) && warp(m, x, y)) return
      // cases flèche (Jadielle) : la glissade dure jusqu'à une case d'arrêt ou un mur
      const spin = beh === SPIN_STOP ? null : spinDir(beh) ?? spinning
      const slide = spin ? { dir: spin } : forcedSlide(beh, dir, surf && dir === 'up')
      if (slide && depth < 200) {
        const [, dx, dy] = DIRS.find((d) => d[0] === slide.dir)!
        const ax = x + dx
        const ay = y + dy
        const open = !outside(m, ax, ay) && !blocked(s.zone, ax, ay) && (surf ? surfStep(m.collision[ay * m.width + ax], elevationAt(m, ax, ay), elev) === 'swim' : free(ax, ay, elev))
        if (open && !walled(x, y, ax, ay, slide.dir)) return enter(x, y, ax, ay, slide.dir, surf, elev, depth + 1, spin)
      }
      push({ zone: s.zone, x, y, elev, surf })
    }

    for (const [dir, dx, dy] of DIRS) {
      // tapis, escaliers et sorties : on part en poussant dans leur sens
      if (!outside(m, s.x, s.y) && ARROW_WARP[attrAt(s.x, s.y)] === dir && warp(m, s.x, s.y)) continue
      const nx = s.x + dx
      const ny = s.y + dy
      // Monde Distorsion : saut d'une surface à l'autre ; la cascade se fait en surfant et change d'étage
      const jump = m.dw?.jumps.find((j) => j.x === s.x && j.y === s.y && j.dir === dir)
      if (jump) {
        const zone = jump.zone ?? s.zone
        const to = load(zone)
        if (to && (!jump.script || s.surf) && !blocked(zone, jump.tx, jump.ty) && !(local && zone !== start.zone))
          push({ zone, x: jump.tx, y: jump.ty, elev: startElevation(elevationAt(to, jump.tx, jump.ty)), surf: to.collision[jump.ty * to.width + jump.tx] === 2 })
        continue
      }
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
          if ((v === 0 || v === 3 || (s.surf && v === 2)) && (can.bike || (behaviorOfAttr(nb.wildAttr?.[i]) !== DS_BIKE_BRIDGE)) && !nb.ledges?.[i]) {
            onExit?.(s.x, s.y, false)
            if (!local) arrive(zone, lx, ly)
          }
          crossed = true
          break
        }
        if (!crossed) warp(m, s.x, s.y)
        continue
      }
      if (walled(s.x, s.y, nx, ny, dir)) continue
      // tremplin : franchi d’un bond de quatre cases, à vélo et dans son sens
      if (!s.surf && can.bike && attrAt(nx, ny) === (dir === 'right' ? DS_RAMP_EAST : dir === 'left' ? DS_RAMP_WEST : -1) && free(s.x + 4 * dx, ny, s.elev))
        enter(s.x, s.y, s.x + 4 * dx, ny, dir, false, s.elev)
      const i = ny * m.width + nx
      const ledge = m.ledges?.[i] ?? 0
      if (ledge) {
        const lx = nx + dx
        const ly = ny + dy
        if (['right', 'left', 'up', 'down'][ledge - 1] === dir && free(lx, ly, s.elev)) enter(s.x, s.y, lx, ly, dir, false, s.elev)
        continue
      }
      const coll = m.collision[i]
      if (!s.surf && can.climb && climbsToward(attrAt(nx, ny), dir)) {
        let k = 1
        while (isClimb(attrAt(s.x + dx * k, s.y + dy * k))) k++
        const ax = s.x + dx * k
        const ay = s.y + dy * k
        if (!outside(m, ax, ay) && !blocked(s.zone, ax, ay)) push({ zone: s.zone, x: ax, y: ay, elev: startElevation(elevationAt(m, ax, ay)), surf: false })
        continue
      }
      if (!can.whirl && attrAt(nx, ny) === DS_WHIRLPOOL) continue
      if (s.surf) {
        if (waterfallBlocksStep(attrAt(s.x, s.y), attrAt(nx, ny), dir)) {
          if (!can.cascade) continue
          enter(s.x, s.y, nx, ny, dir, true, s.elev) // CASCADE : on la monte
          continue
        }
        const how = surfStep(coll, elevationAt(m, nx, ny), s.elev)
        if (how !== 'block') enter(s.x, s.y, nx, ny, dir, how === 'swim', s.elev)
        continue
      }
      const door = m.warps.some((p) => p.x === nx && p.y === ny) && doorEnterable(m.wildAttr?.[i], dir)
      if (free(nx, ny, s.elev) || door) enter(s.x, s.y, nx, ny, dir, false, s.elev)
      else if (coll === 2 && can.surf) enter(s.x, s.y, nx, ny, dir, true, s.elev) // SURF
    }
  }
  return { zones, states: seen.size }
}
