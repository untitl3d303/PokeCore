// 3e arène (deux zones, 29 et 488) : trois étages l'un au-dessus de l'autre, reliés par des cocons. Notre carte n'a qu'un
// sol par case : chaque étage est donc une carte à part (numéro de zone + 1024 par étage), même décor coupé au-dessus.
// Les trajets et le sol du dernier étage ne sont pas dans la carte mais dans le code de la ROM : retrouvés par leur forme.
import type { Dir } from '../../../shared/movement'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { realZone, ZONE_FLOOR } from './gen5Version'
import type { Gen5Tile } from './gen5Land'
import type { Stack } from './unysTiles'

export const COCOON_GYM = 29
export const COCOON_HEART = 488 // la salle du Champion
const TILE = 16
const FLOOR = 10 // cases de hauteur entre deux étages
const FLOORS = 3
const HEAD = 6 // au-dessus de l'étage, ce qu'on garde du décor (cases)

const PATHS = 8 // un aller et un retour par courbe
const RIDE = 9 // octets
const AREA = 12
const ANY = 9 // sens d'une fiche qui n'en a pas
const DIRS: Dir[] = ['up', 'down', 'left', 'right']

export interface CocoonRide {
  dir: Dir | null // en poussant dans ce sens ; null : de tous les côtés (salle du Champion)
  param: number // donné au script d'arrivée
  heart: boolean // part de la salle du Champion
  script: number
  from: { x: number; floor: number; z: number } // le cocon lui-même
  to: { x: number; floor: number; z: number } | null // null : le script change de carte
}

interface Area {
  x: number
  z: number
  w: number
  d: number
  blocked: boolean
}

export interface CocoonGym {
  rides: CocoonRide[]
  areas: Area[] // sol du dernier étage ; la première qui contient la case compte
}

const floorOfHeight = (cells: number): number => cells / FLOOR

/** Fiches des trajets : par deux, même courbe, le second à l'envers ; les sols du dernier étage finissent juste avant. */
export function findCocoons(b: Buffer): CocoonGym[] {
  const out: CocoonGym[] = []
  const last = b.length - PATHS * 2 * RIDE
  for (let o = 0; o <= last; o++) {
    let ok = b[o] === 0 && b[o + RIDE] === 0
    for (let k = 0; ok && k < PATHS; k++) {
      const [p, q] = [o + k * 2 * RIDE, o + (k * 2 + 1) * RIDE]
      ok = b[p] === k && b[q] === k && !(b[p + 2] & 2) && (b[q + 2] & 2) === 2 && [4, 7].every((y) => b[p + y] % FLOOR === 0 && b[q + y] % FLOOR === 0)
      // le retour arrive d'où l'aller part
      ok = ok && [3, 4, 5].every((n) => b[p + n] === b[q + n + 3])
    }
    if (!ok) continue
    const spot = (at: number): CocoonRide['from'] => ({ x: b[at], floor: floorOfHeight(b[at + 1]), z: b[at + 2] })
    const rides = Array.from({ length: PATHS * 2 }, (_, i): CocoonRide => {
      const at = o + i * RIDE
      const dir = b[at + 1] & 15
      return { dir: dir === ANY ? null : DIRS[dir], param: b[at + 1] >> 4, heart: (b[at + 2] & 1) === 1, script: b[at + 2] >> 2, from: spot(at + 3), to: b[at + 6] || b[at + 7] || b[at + 8] ? spot(at + 6) : null }
    })
    const areas: Area[] = []
    const high = (FLOORS - 1) * FLOOR * 0x10000
    for (let at = o - AREA; at >= 0 && b.readUInt32LE(at + 8) === high; at -= AREA) areas.unshift({ x: b[at], z: b[at + 1], w: b[at + 2], d: b[at + 3], blocked: (b.readUInt32LE(at + 4) & 0x10000) !== 0 })
    if (areas.length) out.push({ rides, areas })
  }
  return out
}

const known = new WeakMap<NdsRom, CocoonGym>()
export function readCocoons(rom: NdsRom): CocoonGym {
  let got = known.get(rom)
  if (got) return got
  const { main, overlays } = readGen5Modules(rom)
  const hits = [main, ...overlays].flatMap((m) => findCocoons(m.data))
  if (hits.length !== 1) throw new Error(`cocons de l'arène : ${hits.length} tables possibles au lieu d'une`)
  known.set(rom, (got = hits[0]))
  return got
}

/** Étage d'une carte (0, 1, 2) ; null : la zone n'en a qu'un, comme presque toutes. */
export const unysFloor = (zone: number): number | null => (realZone(zone) === COCOON_GYM ? Math.min(FLOORS - 1, Math.floor(zone / ZONE_FLOOR)) : null)
export const zoneAtFloor = (zone: number, floor: number): number => realZone(zone) + floor * ZONE_FLOOR
/** Même étage : une fiche de la ROM donne sa hauteur en cases. */
export const onFloor = (zone: number, height: number): boolean => {
  const f = unysFloor(zone)
  return f === null || Math.round(height / FLOOR) === f
}
/** Cartes de plus que cela fait, pour leur donner un nom. */
export const extraFloors = [1, 2].map((f) => zoneAtFloor(COCOON_GYM, f))

const PLAIN: Gen5Tile = { kind: 0, flags: 0, blocked: false }
const SOLID: Gen5Tile = { kind: 0, flags: 1, blocked: true }

/** Le sol d'une case à cet étage seulement. */
export function floorStack(rom: NdsRom, floor: number, x: number, z: number, stack: Stack): Stack {
  const h = floor * FLOOR * TILE
  if (floor < FLOORS - 1) {
    const here = stack.filter((l) => Math.abs(l.h - h) < TILE)
    return here.length ? here : [{ tile: SOLID, h }]
  }
  const area = readCocoons(rom).areas.find((a) => x >= a.x && x < a.x + a.w && z >= a.z && z < a.z + a.d)
  return [{ tile: area && !area.blocked ? PLAIN : SOLID, h }]
}

/** Hauteur (unités du monde) au-dessus de laquelle le décor cacherait l'étage. */
export const floorCeiling = (floor: number): number => (floor === FLOORS - 1 ? Infinity : (floor * FLOOR + HEAD) * TILE)
