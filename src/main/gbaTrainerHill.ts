// Butte d'entraînement d'Émeraude lue dans la ROM, par structure :
// - 4 défis (Normal, Variété, Unique, Expert) de 3816 octets : en-tête de 8 octets {8 dresseurs, ?, 4 étages, 0, somme}
//   puis 4 étages de 952 octets {2 numéros, 2 dresseurs de 328 octets {nom, classe, 4 phrases de 6 mots, 6 monstres de 44 octets},
//   plan 16 x 16 (blocs), 16 rangées de collision, 2 positions, directions, portées}. Les en-têtes se suivent (2, 1, 3, 1) ;
// - 20 listes de prix de 6 objets (12 octets), dont les 5 derniers objets sont les mêmes dans toutes les listes ;
// - script des dresseurs : trainerbattle de type 12, deux fois le même pointeur de texte, suivi d'un setvar.
// Aucune adresse en dur : tout est cherché dans la ROM.
import { nationalOf } from '@shared/dexOrder'
import type { SpeechWord } from '@shared/battleTent'
import { HILL_FLOORS, HILL_MODES, HILL_PER_FLOOR, type HillData, type HillFloor, type HillMaps, type HillMode, type HillMon, type HillTrainer, type MapRef } from '@shared/trainerHill'
import type { MapTable, Reader } from './gbaMaps'
import { findMapTable } from './gbaMaps'
import { readMapEvents } from './gbaEvents'
import { decode } from './gbaText'
import { findDexOrder } from './gbaDexOrder'
import { easyChatWord, findEasyChatTable } from './gbaEasyChat'

const HEADER = 8
const MON = 44
const TRAINER = 328
const FLOOR = 952
const MODE = HEADER + HILL_FLOORS * FLOOR
const FACILITY_CLASSES = 82
const UNUSED1 = [2, 1, 3, 1] // 2e octet des 4 en-têtes
const PRIZE_LISTS = 20

const isHeader = (r: Reader, p: number): boolean => r.u8(p) === 8 && r.u8(p + 2) === 4 && r.u8(p + 3) === 0 && r.u8(p + 1) >= 1 && r.u8(p + 1) <= 3

function findBase(r: Reader): number {
  const rom = r.rom
  for (let p = 0; p + MODE * HILL_MODES < rom.length; p += 4) {
    if (rom[p] !== 8 || rom[p + 1] !== UNUSED1[0]) continue
    if (UNUSED1.every((u, k) => isHeader(r, p + k * MODE) && r.u8(p + k * MODE + 1) === u)) return p
  }
  return -1
}

function readMon(r: Reader, o: number, order: number[] | null): HillMon | null {
  const species = nationalOf(order, r.u16(o))
  const moves = [0, 1, 2, 3].map((k) => r.u16(o + 4 + k * 2)).filter((m) => m > 0)
  if (species < 1 || moves.length === 0 || moves.some((m) => m > 354)) return null
  const bits = r.u32(o + 24)
  const ivs = [0, 1, 2, 3, 4, 5].map((k) => (bits >>> (k * 5)) & 31) // PV, Att, Déf, Vit, Att.Spé, Déf.Spé
  const evs = [r.u8(o + 14), r.u8(o + 15), r.u8(o + 16), r.u8(o + 17), r.u8(o + 18), r.u8(o + 19)] // PV, Att, Déf, Vit, Att.Spé, Déf.Spé
  return { species, item: r.u16(o + 2), moves, evs, ivs, ability: (bits >>> 31) & 1, personality: r.u32(o + 28), nickname: decode(r, o + 32, true) ?? '', friendship: r.u8(o + 43) }
}

// `loose` (Tour des Dresseurs) : davantage de classes, dresseurs de remplissage sans nom ni monstres tolérés.
export function readTrainer(r: Reader, o: number, ec: number | null, order: number[] | null, loose?: { classes: number }): HillTrainer | null {
  const name = decode(r, o, true)
  const cls = r.u8(o + 11)
  if ((!name && !loose) || cls >= (loose?.classes ?? FACILITY_CLASSES)) return null
  const speech = (k: number): SpeechWord[] =>
    Array.from({ length: 6 }, (_, i) => {
      const w = ec === null ? null : easyChatWord(r, ec, r.u16(o + 16 + k * 12 + i * 2))
      return w !== null && typeof w === 'object' && 'species' in w ? { mon: nationalOf(order, w.species) } : w
    })
  const mons: (HillMon | null)[] = []
  for (let i = 0; i < 6; i++) {
    const m = readMon(r, o + 64 + i * MON, order)
    if (!m && !loose) return null
    mons.push(m)
  }
  return { name: name ?? '', cls, before: speech(0), win: speech(1), lose: speech(2), after: speech(3), mons: mons as HillMon[] }
}

export function readFloor(r: Reader, o: number, ec: number | null, order: number[] | null): HillFloor | null {
  const trainers: HillTrainer[] = []
  for (let i = 0; i < HILL_PER_FLOOR; i++) {
    const t = readTrainer(r, o + 4 + i * TRAINER, ec, order)
    if (!t) return null
    trainers.push(t)
  }
  const m = o + 4 + HILL_PER_FLOOR * TRAINER
  const tiles = Array.from({ length: 256 }, (_, i) => r.u8(m + i))
  const coll = Array.from({ length: 16 }, (_, i) => r.u16(m + 256 + i * 2))
  return { n1: r.u8(o), n2: r.u8(o + 1), trainers, tiles, coll, coords: [r.u8(m + 288), r.u8(m + 289)], dirs: r.u8(m + 290), ranges: r.u8(m + 291) }
}

// 20 lignes de 6 objets : la 1re colonne change, les 5 autres sont les mêmes partout (objets des temps lents).
export function findPrizes(r: Reader): number[][] | null {
  const rom = r.rom
  for (let p = 0; p + PRIZE_LISTS * 12 < rom.length; p += 2) {
    const row = (k: number): number[] => Array.from({ length: 6 }, (_, i) => r.u16(p + k * 12 + i * 2))
    const first = row(0)
    if (first.some((v) => v < 1 || v > 376)) continue
    let ok = true
    const firsts = new Set<number>()
    for (let k = 0; k < PRIZE_LISTS && ok; k++) {
      const v = row(k)
      firsts.add(v[0])
      for (let i = 1; i < 6; i++) if (v[i] !== first[i]) ok = false
    }
    if (ok && firsts.size >= 10) return Array.from({ length: PRIZE_LISTS }, (_, k) => row(k))
  }
  return null
}

// Script du dresseur : « trainerbattle 12, n°, local, texte, texte » (même texte deux fois), puis setvar.
export function findScript(r: Reader): number {
  const rom = r.rom
  for (let p = 0; p + 20 < rom.length; p += 1) {
    if (rom[p] !== 0x5c || rom[p + 1] !== 12) continue
    const a = r.u32(p + 6)
    if (a === r.u32(p + 10) && r.isPtr(a) && rom[p + 14] === 0x16) return p
  }
  return -1
}

// Cartes : les 4 étages et le toit partagent le même script « au retour » (même groupe) ; la 1re mène par sa 1re porte à l'accueil et
// par sa 2e porte à l'étage suivant, ainsi de suite jusqu'au toit.
function warpsOf(r: Reader, header: number): MapRef[] {
  const evPtr = r.u32(header + 4)
  if (!r.isPtr(evPtr)) return []
  const ev = r.off(evPtr)
  const ptr = r.u32(ev + 8)
  if (!r.isPtr(ptr)) return []
  return Array.from({ length: r.u8(ev + 1) }, (_, i) => [r.u8(r.off(ptr) + i * 8 + 7), r.u8(r.off(ptr) + i * 8 + 6)] as MapRef)
}

export function findHillMaps(r: Reader, table: MapTable): HillMaps | null {
  for (let g = 0; g < table.groups.length; g++) {
    const byResume = new Map<number, number[]>()
    table.groups[g].forEach((h, i) => {
      const p = readMapEvents(r, h).scripts.resume
      if (p) byResume.set(p, [...(byResume.get(p) ?? []), i])
    })
    for (const list of byResume.values()) {
      if (list.length < 5) continue
      const first = list[0]
      const chain: MapRef[] = [[g, first]]
      for (let k = 0; k < 4; k++) {
        const next = warpsOf(r, table.groups[chain[k][0]][chain[k][1]])[1]
        if (!next || next[0] !== g || !list.includes(next[1])) break
        chain.push(next)
      }
      const entrance = warpsOf(r, table.groups[g][first])[0]
      if (chain.length === 5 && entrance && entrance[0] === g) return { entrance, floors: chain.slice(0, 4), roof: chain[4] }
    }
  }
  return null
}

export function extractTrainerHill(r: Reader, table: MapTable | null = null): HillData | null {
  const base = findBase(r)
  if (base < 0) return null
  const order = findDexOrder(r)
  const ec = findEasyChatTable(r)
  const modes: HillMode[] = []
  for (let k = 0; k < HILL_MODES; k++) {
    const p = base + k * MODE
    const floors: HillFloor[] = []
    for (let f = 0; f < HILL_FLOORS; f++) {
      const fl = readFloor(r, p + HEADER + f * FLOOR, ec, order)
      if (!fl) return null
      floors.push(fl)
    }
    modes.push({ numTrainers: r.u8(p), numFloors: r.u8(p + 2), floors })
  }
  const prizes = findPrizes(r)
  const script = findScript(r)
  const tb = table ?? findMapTable(r) ?? { tableOffset: 0, groups: [] }
  const maps = findHillMaps(r, tb)
  if (!prizes || script < 0 || !maps) return null
  return { header: tb.groups[maps.floors[0][0]][maps.floors[0][1]], maps, modes, prizes, script }
}
