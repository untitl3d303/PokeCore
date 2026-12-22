// Évènements d'une zone : quatre listes à la suite (panneaux, personnages, portes, déclencheurs),
// chacune précédée de son nombre (u32). Positions en cases, dans la matrice entière.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES } from './gen4Maps'

export interface Sign { script: number; kind: number; x: number; z: number; y: number; facing: number }
export interface Person {
  id: number
  sprite: number // apparence
  movement: number
  trainerType: number
  flag: number // caché si ce drapeau est levé
  script: number
  dir: number
  data: number[]
  rangeX: number
  rangeZ: number
  x: number
  z: number
  y: number // hauteur, en 1/4096
}
export interface Door { x: number; z: number; zone: number; door: number } // door = porte d'arrivée dans la zone
export interface Trigger { script: number; x: number; z: number; width: number; length: number; y: number; value: number; variable: number }
export interface ZoneEvents { signs: Sign[]; people: Person[]; doors: Door[]; triggers: Trigger[] }

export function parseEvents(b: Buffer): ZoneEvents {
  let o = 0
  const list = <T>(size: number, one: (at: number) => T): T[] => {
    const n = b.readUInt32LE(o)
    o += 4
    if (o + n * size > b.length) throw new Error('évènements de zone tronqués')
    const out = Array.from({ length: n }, (_, i) => one(o + i * size))
    o += n * size
    return out
  }
  const u = (at: number): number => b.readUInt16LE(at)
  const s = (at: number): number => b.readInt16LE(at)
  const signs = list<Sign>(20, (a) => ({ script: u(a), kind: u(a + 2), x: b.readInt32LE(a + 4), z: b.readInt32LE(a + 8), y: b.readInt32LE(a + 12), facing: u(a + 16) }))
  const people = list<Person>(32, (a) => ({
    id: u(a),
    sprite: u(a + 2),
    movement: u(a + 4),
    trainerType: u(a + 6),
    flag: u(a + 8),
    script: u(a + 10),
    dir: s(a + 12),
    data: [u(a + 14), u(a + 16), u(a + 18)],
    rangeX: s(a + 20),
    rangeZ: s(a + 22),
    x: u(a + 24),
    z: u(a + 26),
    y: b.readInt32LE(a + 28)
  }))
  const doors = list<Door>(12, (a) => ({ x: u(a), z: u(a + 2), zone: u(a + 4), door: u(a + 6) }))
  const triggers = list<Trigger>(16, (a) => ({ script: u(a), x: u(a + 2), z: u(a + 4), width: u(a + 6), length: u(a + 8), y: u(a + 10), value: u(a + 12), variable: u(a + 14) }))
  return { signs, people, doors, triggers }
}

export const readEvents = (rom: NdsRom, id: number): ZoneEvents => parseEvents(rom.narc(ARCHIVES.events)[id])
