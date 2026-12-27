// Où commence la carte de chaque zone dans sa matrice, et case d'arrivée d'un changement de carte de script.
import { sinnohMapId } from '../../../shared/sinnoh'
import { unysSeason } from '../../../shared/unysSeason'
import type { NdsRom } from '../ndsRom'
import { whiteZone } from './gen5Version'
import { unysFrame, type UnysFrame } from './unysMap'
import type { Landing } from './unysOpKit'

type Corner = Pick<UnysFrame, 'width' | 'height' | 'rails'> & { x: number; z: number }
const corners = new WeakMap<NdsRom, Map<number, Corner | null>>()

/** Coin haut gauche de la carte, en cases ; null pour une zone sans carte. */
export function unysCorner(rom: NdsRom, zone: number): Corner | null {
  let known = corners.get(rom)
  if (!known) corners.set(rom, (known = new Map()))
  let got = known.get(zone)
  if (got === undefined) {
    try {
      const f = unysFrame(rom, zone, unysSeason()) // le cadre ne dépend pas de la saison
      got = { x: f.x0 * f.side, z: f.z0 * f.side, width: f.width, height: f.height, rails: f.rails }
    } catch {
      got = null
    }
    known.set(zone, got)
  }
  return got
}

export function unysLanding(rom: NdsRom, zone: number, x: number, z: number): Landing | null {
  const to = whiteZone(zone)
  const f = unysCorner(rom, to)
  if (!f || x < f.x || z < f.z || x >= f.x + f.width || z >= f.z + f.height) return null
  return { ...sinnohMapId(to), x: x - f.x, y: z - f.z, ox: f.x, oy: f.z }
}

export function unysRailLanding(rom: NdsRom, zone: number, component: number, front: number, side: number): Landing | null {
  const at = unysCorner(rom, whiteZone(zone))?.rails?.place({ rail: true, component, front, side: (side << 16) >> 16 })
  return at ? unysLanding(rom, zone, at.x, at.z) : null
}

/** Cases d'une zone à rails : [x, y, morceau de rail, avancée, côté] à la suite ; vide sans rail. */
export function unysRailSpots(rom: NdsRom, zone: number): number[] {
  const f = unysCorner(rom, whiteZone(zone))
  return f?.rails?.spots().flatMap((s) => [s.x - f.x, s.z - f.z, s.component, s.front, s.side & 0xffff]) ?? []
}
