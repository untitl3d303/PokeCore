// La croisière de L'Étoile d'Unys côté partie : qui occupe les quinze cabines, l'horloge des quatre périodes et les
// Dresseurs battus. L'horloge avance avec les cabines visitées et les pas du joueur.
import type { SaveData, UnysBoat } from '@shared/mon'
import { BOAT } from '@shared/unysAsk'
import { ROOMS, type BoatGuest, type BoatTables } from './nds/gen5/gen5Boat'

export const PERIOD = 1350 // durée d'une période, en images ; la croisière en compte quatre
const PERIODS = 4
const STEP = 8 // un pas à pied, en images

const pick = <T>(list: T[], n: number, random: () => number): T[] => {
  const pool = [...list]
  return Array.from({ length: n }, () => pool.splice(Math.floor(random() * pool.length), 1)[0])
}

/** Nouveau tirage : une cabine à porte bleue puis une de l'autre bord d'abord, ces cabines-là reçoivent les Dresseurs. */
export function newCruise(t: BoatTables, won: boolean, day: Date, random: () => number = Math.random): UnysBoat {
  const all = t.sides.map((_, i) => i)
  const [first] = pick(all.filter((i) => t.sides[i].blue), 1, random)
  const [second] = pick(all.filter((i) => i !== first && t.sides[i].port !== t.sides[first].port), 1, random)
  const order = [first, second, ...pick(all.filter((i) => i !== first && i !== second), ROOMS - 2, random)]
  const count = t.counts[(day.getDay() + 6) % 7]
  const aboard: [BoatGuest, number][] = [
    ...pick(t.trainers[won ? 0 : 1], count, random).map((g): [BoatGuest, number] => [g, 0]),
    ...pick(t.pairs, 2, random).map((g): [BoatGuest, number] => [g, 2]),
    ...pick(t.people, ROOMS - count - 2, random).map((g): [BoatGuest, number] => [g, 1])
  ]
  const rooms = new Array<UnysBoat['rooms'][number]>(ROOMS)
  const sides = [0, 0, 0, 0]
  aboard.forEach(([g, kind], i) => {
    rooms[order[i]] = { model: g.model, kind, trainer: g.trainer, values: g.values, done: false }
    if (kind) return
    const s = t.sides[order[i]]
    sides[s.port]++
    sides[2 + s.blue]++
  })
  return { rooms, sides, clock: 0, stopped: false }
}

/** Renseignement d'ensemble : Dresseurs par bord et par porte, à bord, battus. */
export function boatInfo(b: UnysBoat, info: number): number {
  if (info < 4) return b.sides[info] ?? 0
  return b.rooms.filter((r) => r.kind === 0 && (info === 4 || r.done)).length
}

/** Renseignement d'une cabine : 4 image, 5 sorte, 6 dresseur, 7 phrase n° `index`, 8 battu. */
export function boatRoom(b: UnysBoat, room: number, what: number, index: number): number {
  const r = b.rooms[room]
  if (!r) return 0
  return what === 4 ? r.model : what === 5 ? r.kind : what === 6 ? r.trainer : what === 7 ? r.values[index] ?? 0 : what === 8 ? Number(r.done) : 0
}

/** Temps passé (`units` × 30 images) ; `hold` : sans franchir la fin de la période. */
export function advance(b: UnysBoat, units: number, hold: boolean): void {
  if (b.stopped) return
  const end = (Math.floor(b.clock / PERIOD) + 1) * PERIOD
  b.clock = b.clock + units * 30 >= end ? end - (hold ? 1 : 0) : b.clock + units * 30
}

export const cruiseOver = (b: UnysBoat): boolean => b.clock >= PERIOD * PERIODS

/** Un pas à bord ; faux hors croisière (rien à enregistrer). */
export function boatStep(save: SaveData): boolean {
  const b = save.unysBoat
  if (!b || b.stopped || cruiseOver(b)) return false
  b.clock += STEP
  return true
}

/** Demandes d'un script du bateau ([quoi, x, y]) ; `tables` : lues dans la ROM. */
export async function boatAsk(what: number, x: number, y: number, save: SaveData, tables: () => Promise<BoatTables | null>, write: () => Promise<unknown>): Promise<number> {
  if (what === BOAT.create) {
    const t = save.unysBoat ? null : await tables()
    if (t) save.unysBoat = newCruise(t, x === 1, new Date())
    await write()
    return 0
  }
  const b = save.unysBoat
  if (!b) return 0
  if (what === BOAT.info) return boatInfo(b, x)
  if (what === BOAT.over) return Number(!b.stopped && cruiseOver(b))
  if (what === BOAT.free) delete save.unysBoat
  else if (what === BOAT.advance) advance(b, x, y === 1)
  else if (what === BOAT.stop) b.stopped = true
  else if (what === BOAT.beaten && b.rooms[x]) b.rooms[x].done = y === 1
  await write()
  return 0
}
