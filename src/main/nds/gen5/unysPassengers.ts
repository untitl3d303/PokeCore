// Passagers du Métro de Combat (ROM Blanc 2) : qui monte à quelle série, sa phrase, son cadeau ; et l'ordre des trains
// d'Entrelasque. Les tables sont dans le code du jeu : trouvées par leur forme.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'

const SIZE = 16
const END = 0xffff
const STAGES = 22

/** `stage` : rang dans la table des séries ; `message`, `after` : lignes du texte de la zone ; `item` : 0 sans cadeau. */
export interface Passenger { look: number; stage: number; x: number; z: number; message: number; after: number; item: number }
export interface Passengers { list: Passenger[]; stages: number[] }

/** Une suite d'entrées de 16 octets dont les phrases se suivent (deux de plus après un cadeau), finie par 0xffff. */
export function findPassengers(b: Buffer): Passenger[] | null {
  next: for (let o = 0; o + SIZE * 2 <= b.length; o += 4) {
    const list: Passenger[] = []
    for (let at = o; at + 2 <= b.length; at += SIZE) {
      if (b.readUInt16LE(at) === END) {
        if (list.length >= 50) return list
        continue next
      }
      if (at + SIZE > b.length) continue next
      const [look, stage, x, pad, z, message, after, item] = Array.from({ length: 8 }, (_, i) => b.readUInt16LE(at + i * 2))
      const last = list[list.length - 1]
      if (!look || look >= 600 || !stage || stage > STAGES || pad || z < 10 || z > 20 || x > 100) continue next
      if (last && message !== (last.item ? last.after : last.message) + 1) continue next
      list.push({ look, stage, x, z, message, after, item })
    }
  }
  return null
}

/** Les séries où des passagers montent : 1 à 18, puis quatre plus lointaines. */
export function findPassengerStages(b: Buffer): number[] | null {
  next: for (let o = 0; o + STAGES * 4 <= b.length; o += 4) {
    const t: number[] = []
    for (let i = 0; i < STAGES; i++) {
      const n = b.readUInt32LE(o + i * 4)
      if (i < 18 ? n !== i + 1 : n <= t[i - 1] || n > 200) continue next
      t.push(n)
    }
    return t
  }
  return null
}

const cache = new WeakMap<NdsRom, Passengers | null>()

export function readPassengers(rom: NdsRom): Passengers | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  let list: Passenger[] | null = null
  let stages: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !(list && stages); i++) {
    const b = readOverlay(rom, i)
    const found = findPassengers(b)
    if (found) [list, stages] = [found, findPassengerStages(b)]
  }
  cache.set(rom, (got = list && stages ? { list, stages } : null))
  return got
}

/** Ceux qui sont là pour la série `stage` (0 : la première, sans personne), dans l'ordre où le jeu les place. */
export const passengersAt = (p: Passengers, stage: number): Passenger[] => p.list.filter((e) => p.stages[e.stage - 1] === stage)

// Train du jour à Entrelasque : dates particulières, sinon le dernier chiffre du jour. Valeurs vérifiées présentes dans la ROM.
export const ANVILLE_DAYS = [9, 1, 3, 5, 4, 2, 6, 8, 0, 7]
export const ANVILLE_DATES = [0x0a01, 0x0a0e, 0x0c1e, 0x0201, 0x060c]
export const anvilleTrain = (month: number, day: number): number => (ANVILLE_DATES.includes((month << 8) | day) ? 10 : ANVILLE_DAYS[day % 10])
