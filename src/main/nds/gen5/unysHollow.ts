// Trouées Cachées, ce qui se lit dans la ROM : où l'on ressort de chacune, ce qu'un tirage y met, et le personnage
// (monstre ou objet) qui attend au fond.
import { sinnohMapId } from '../../../shared/sinnoh'
import type { ObjectEvent } from '../../../shared/maps'
import type { UnysHollow } from '../../../shared/unysRunHollow'
import { unysLook } from '../../../shared/unysLooks'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readGen5Grottoes } from './gen5Grottoes'
import { unysZones } from './unysMap'

export const HOLLOW_ZONE = 518
export const HOLLOW_IN = { x: 15, z: 27 } // devant la sortie (son déclencheur est sur cette case)
export const HOLLOW_ACTOR = 224
const LOOKS = 'a/2/0/8' // [espèce, sexe (2 : les deux), forme, personnage]
const ANY_SEX = 2

export interface HollowDoor {
  zone: number
  x: number
  z: number
}

const ROW = 16
const doors = new WeakMap<NdsRom, HollowDoor[]>()

/** Suite de fiches [zone, x, hauteur, z] sur 32 bits, une par Trouée : la seule de la ROM qui tienne debout. */
export function doorsIn(b: Buffer, count: number, zones: number): HollowDoor[][] {
  const row = (o: number): HollowDoor | null => {
    const [zone, x, y, z] = [b.readUInt32LE(o), b.readUInt32LE(o + 4), b.readUInt32LE(o + 8), b.readUInt32LE(o + 12)]
    return zone > 0 && zone < zones && x > 0 && x < 1024 && y < 32 && z > 0 && z < 1024 ? { zone, x, z } : null
  }
  const found: HollowDoor[][] = []
  for (let o = 0; o + count * ROW <= b.length; o += 4) {
    const list: HollowDoor[] = []
    for (let i = 0; i < count; i++) {
      const r = row(o + i * ROW)
      if (!r) break
      list.push(r)
    }
    if (list.length === count && new Set(list.map((r) => `${r.zone}/${r.x}/${r.z}`)).size === count && new Set(list.map((r) => r.zone)).size > count / 2) found.push(list)
  }
  return found
}

/** Case où l'on ressort de chaque Trouée. */
export function hollowDoors(rom: NdsRom): HollowDoor[] {
  let got = doors.get(rom)
  if (got) return got
  const count = readGen5Grottoes(rom).length
  const hits: HollowDoor[][] = []
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...doorsIn(readOverlay(rom, i), count, unysZones(rom).length))
  if (hits.length !== 1) throw new Error(`entrées des Trouées : ${hits.length} tables au lieu d'une`)
  doors.set(rom, (got = hits[0]))
  return got
}

/** Personnage d'un monstre qui marche sur le terrain ; null s'il n'en a pas. */
export function walkingModel(rom: NdsRom, species: number, female: boolean, form: number): number | null {
  const b = rom.narc(LOOKS)[0]
  for (let o = 0; o + 8 <= b.length; o += 8) {
    const sex = b.readUInt16LE(o + 2)
    if (b.readUInt16LE(o) === species && (sex === ANY_SEX || sex === Number(female)) && b.readUInt16LE(o + 4) === form) return b.readUInt16LE(o + 6)
  }
  return null
}

export const hollowMap = sinnohMapId(HOLLOW_ZONE)

export type HollowContent =
  | { kind: 'mon'; species: number; min: number; max: number; form: number; female: boolean }
  | { kind: 'item' | 'hidden'; item: number }

const MONS = 3 // emplacements 0 à 2 : un monstre ; 3 à 6 : un objet visible ; 7 à 10 : un objet caché
const ITEMS = 4

/** Ce que la Trouée `number` contient pour ce tirage. */
export function hollowContent(rom: NdsRom, number: number, { slot, group, gender }: UnysHollow): HollowContent | null {
  const g = readGen5Grottoes(rom)[number]
  if (!g) return null
  const m = g.mons[slot]?.[group]
  if (m) return { kind: 'mon', species: m.species, min: m.min, max: m.max, form: m.form, female: gender < m.femaleBelow }
  const hidden = slot >= MONS + ITEMS
  const item = (hidden ? g.hidden[slot - MONS - ITEMS] : g.items[slot - MONS])?.[group]
  return item === undefined ? null : { kind: hidden ? 'hidden' : 'item', item }
}

const ON_GROUND = [590, 591] // ces deux espèces se font passer pour un objet posé
const ITEM_BALL = 110 // personnage d'un objet au sol
const AT = { x: 15, y: 12 }
const [MON_SCRIPT, ITEM_SCRIPT] = [1, 2]

/** Les scripts que ces personnages lancent, à traduire avec la carte. */
export const HOLLOW_SCRIPTS = [MON_SCRIPT, ITEM_SCRIPT]

/** Personnage du fond : le monstre ou l'objet posé ; null si la Trouée est vide ou l'objet caché. */
export function hollowActor(rom: NdsRom, content: HollowContent | null, entry: (script: number) => number): { object: ObjectEvent; model: number } | null {
  if (!content || content.kind === 'hidden') return null
  const mon = content.kind === 'mon' ? content : null
  const model = mon && !ON_GROUND.includes(mon.species) ? walkingModel(rom, mon.species, mon.female, mon.form) : ITEM_BALL
  if (!model) return null
  const script = entry(mon ? MON_SCRIPT : ITEM_SCRIPT)
  return { model, object: { localId: HOLLOW_ACTOR, graphicsId: unysLook(model), ...AT, trainer: false, sight: 0, script, movement: 8, range: 0, flag: 0 } }
}
