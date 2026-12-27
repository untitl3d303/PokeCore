// Montagnes russes de Méanville (zone 585) : à une station, se tourner vers la navette et avancer emmène à la suivante. Quatre
// navettes, deux trajets chacune selon son aiguillage. Dans le jeu, le code lance les scripts 10 et 11 (monter, descendre) et,
// la première fois sur deux d'entre elles, 12, 6 et 7 (le dresseur qui en sort). Ici la navette attend toujours, le trajet est un fondu au noir.
import type { CoordEvent } from '../../../shared/mapEvents'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { UNYS_COASTER, unysFlag } from '../../../shared/unysFlags'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import type { UnysMap } from './unysMap'
import type { UnysScripts } from './unysScripts'

export const COASTER = 585
const RIDES = 25100 * 0x10000 // adresses à nous, après celles des cocons
const [BOARD, ALIGHT] = [10, 11]
const MEETING = [12, 6, 7]
const BEATEN: Record<number, number> = { 1: 377, 2: 378 } // navette -> son dresseur est battu
const [CARS, SPOTS] = [4, 9]
const AHEAD = 2 // cases entre la station et le siège
const FLAG_VAR = 0xf001
const PLAYER = 255
const UP = 0
const BLACK = 1

/** Stations de chaque trajet (navette × 2 + aiguillage) ; -1 : le trajet revient à la première sans s'arrêter ailleurs. */
export function findStops(b: Buffer): [number, number][][] {
  const out: [number, number][][] = []
  for (let o = 0; o + CARS * 4 <= b.length; o++) {
    if (b[o] >= SPOTS || b[o] !== b[o + 2] || b[o + 4] !== b[o + 6]) continue // tri rapide : tout le code du jeu y passe
    const stops = Array.from({ length: CARS * 2 }, (_, p): [number, number] => [b.readInt8(o + p * 2), b.readInt8(o + p * 2 + 1)])
    if (!stops.every(([a, z], p) => a >= 0 && a < SPOTS && z >= -1 && z < SPOTS && a !== z && a === stops[p & ~1][0])) continue
    const seen = new Set(stops.flat().filter((s) => s >= 0))
    // les neuf stations servent, et chacune à une seule navette
    const cars = [...seen].map((s) => new Set(stops.flatMap((t, p) => (t.includes(s) ? [p >> 1] : []))).size)
    if (seen.size === SPOTS && cars.every((n) => n === 1)) out.push(stops)
  }
  return out
}

/** Cases des stations : neuf niches de trois cases de large, fermées devant. */
export function findSpots(b: Buffer, free: (x: number, z: number) => boolean): { x: number; z: number }[][] {
  const out: { x: number; z: number }[][] = []
  for (let o = 0; o + SPOTS * 4 <= b.length; o += 2) {
    const spots: { x: number; z: number }[] = []
    for (let i = 0; i < SPOTS; i++) {
      const [x, z] = [b.readUInt16LE(o + i * 4), b.readUInt16LE(o + i * 4 + 2)]
      if (!x || !z || x > 63 || z > 63 || !free(x, z) || !free(x - 1, z) || !free(x + 1, z) || free(x, z - 1)) break
      spots.push({ x, z })
    }
    if (spots.length === SPOTS && new Set(spots.map((s) => s.x * 64 + s.z)).size === SPOTS) out.push(spots)
  }
  return out
}

export function readCoaster(rom: NdsRom, map: UnysMap): { stops: [number, number][]; spots: { x: number; z: number }[] } {
  const free = (x: number, z: number): boolean => [0, 3].includes(map.collision[z * map.width + x])
  const both = readGen5Modules(rom).overlays.flatMap(({ data }) => {
    const stops = findStops(data)
    const spots = stops.length ? findSpots(data, free) : []
    return stops.length && spots.length ? [{ stops, spots }] : []
  })
  if (both.length !== 1 || both[0].stops.length !== 1 || both[0].spots.length !== 1) throw new Error('montagnes russes : tables introuvables')
  return { stops: both[0].stops[0], spots: both[0].spots[0] }
}

export function unysCoaster(rom: NdsRom, map: UnysMap, zone: UnysScripts): { coords: CoordEvent[]; scripts: Record<string, IrInstr[]> } {
  const { stops, spots } = readCoaster(rom, map)
  const coords: CoordEvent[] = []
  const scripts: Record<string, IrInstr[]> = {}
  spots.forEach((s, i) => {
    const car = stops.findIndex((t) => t.includes(i)) >> 1
    const at = (n: number): number => RIDES + i * 8 + n
    const end: IrInstr[] = [['releaseall'], ['u_finish'], ['end']]
    const code: IrInstr[] = [['u_begin', COASTER, 0, 0], ['lockall']]
    if (BEATEN[car]) {
      code.push(['u_flag', unysFlag(BEATEN[car]), FLAG_VAR], ['compare_var_to_value', FLAG_VAR, 0], ['goto_if', 1, ROM_BASE + at(1)])
      scripts[String(at(1))] = [...MEETING.map((n): IrInstr => ['call', zone.called(n)]), ...end]
    }
    for (const side of [0, 1]) {
      const [a, z] = stops[car * 2 + side]
      const to = i === a ? (z < 0 ? a : z) : i === z ? a : -1
      if (to < 0) continue // la navette ne s'arrête pas ici tant que l'aiguillage est de ce côté
      code.push(['compare_var_to_value', UNYS_COASTER + car, side], ['goto_if', 1, ROM_BASE + at(2 + side)])
      scripts[String(at(2 + side))] = [
        ['call', zone.called(BOARD)], ['u_ride', 2, 0, car, side, i === a ? 0 : 1], ['u_fade', BLACK], ['u_put', PLAYER, spots[to].x, spots[to].z - AHEAD, UP], ['u_ridedone'], ['u_fade', 0],
        ['call', zone.called(ALIGHT)], ...end
      ]
    }
    scripts[String(at(0))] = [...code, ...end]
    coords.push({ x: s.x, y: s.z, trigger: 0, value: 0, script: ROM_BASE + at(0), push: 'up' })
  })
  return { coords, scripts }
}
