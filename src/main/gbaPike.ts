// Fosse de Combat (Zone de Combat d'Émeraude) : tables lues dans la ROM par leur forme, jamais par adresse.
// - monstres sauvages de la Fosse : fiches de 12 octets {espèce, écart de niveau, 0, 4 attaques}, 3 par table, 4 tables par mode (niveau 50,
//   niveau ouvert) ; reconnues par leurs deux premières fiches (deux serpents d'eau qui commencent par Toxik), puis par les pointeurs qui
//   les rangent (4 pointeurs, puis les 2 tableaux de 4) ;
// - emplacements de rencontre : 12 couples (niveau 5, niveau 5, espèce) dont les espèces reprennent celles des tables, taux juste avant le pointeur ;
// - personnages de la salle qui parle : 24 fiches de 8 octets {image, 3 phrases}, reconnues par quelques phrases ; phrases : 42 lignes de 6 mots ;
// - indices de la dame par type de salle (9 octets) et monstres soignés avant la Reine (6 lignes de 3 octets), les plus proches l'un de l'autre.
import { nationalOf } from '@shared/dexOrder'
import type { SpeechWord } from '@shared/battleTent'
import type { PikeTables, PikeWildMon } from '@shared/frontierPike'
import { easyChatWord } from './gbaEasyChat'
import type { Reader } from './gbaMaps'

const MOVES = 355
const REC = 12
const NPCS = 24
const NPC_SIZE = 8 // image (16 bits), 3 phrases, remplissage
const SPEECHES = 42
const SPEECH_ROW = 12
// Attaques qui ouvrent les fiches des deux serpents (numéros d'attaques du jeu : Toxik, Regard Médusant, Hypnose)
const TOXIC = 92
const GLARE = 137
const HYPNOSIS = 95

function wildRec(r: Reader, o: number, order: number[] | null): PikeWildMon | null {
  const species = nationalOf(order, r.u16(o))
  const delta = r.u8(o + 2)
  if (species < 1 || delta < 1 || delta > 9 || r.u8(o + 3) !== 0) return null
  const moves = [0, 1, 2, 3].map((k) => r.u16(o + 4 + k * 2))
  if (moves.some((m) => m === 0 || m >= MOVES)) return null
  return { species, delta, moves }
}

export function findWildTables(r: Reader, order: number[] | null): { at: number; mons: PikeWildMon[] }[] {
  const out: { at: number; mons: PikeWildMon[] }[] = []
  for (let p = 0; p + 3 * REC <= r.rom.length; p += 2) {
    if (r.u16(p + 4) !== TOXIC || r.u16(p + 6) !== GLARE || r.u16(p + REC + 4) !== TOXIC || r.u16(p + REC + 6) !== HYPNOSIS) continue
    const mons = [0, 1, 2].map((i) => wildRec(r, p + i * REC, order))
    if (mons.every((m): m is PikeWildMon => m !== null) && mons[0].species !== mons[1].species) out.push({ at: p, mons })
  }
  return out
}

// Tableaux de 4 pointeurs vers des tables trouvées, puis le couple de pointeurs vers ces tableaux : [niveau 50, niveau ouvert]
export function groupTables(r: Reader, tables: { at: number }[]): number[][] | null {
  const ptr = new Map(tables.map((t, i) => [t.at + 0x08000000, i]))
  const arrays: { at: number; ids: number[] }[] = []
  for (let p = 0; p + 16 <= r.rom.length; p += 4) {
    if (!ptr.has(r.u32(p))) continue
    const ids = [0, 1, 2, 3].map((k) => ptr.get(r.u32(p + k * 4)))
    if (ids.every((x): x is number => x !== undefined) && new Set(ids).size === 4) arrays.push({ at: p, ids })
  }
  if (arrays.length !== 2) return null
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    const a = arrays.findIndex((x) => x.at + 0x08000000 === r.u32(p))
    const b = arrays.findIndex((x) => x.at + 0x08000000 === r.u32(p + 4))
    if (a >= 0 && b >= 0 && a !== b) return [arrays[a].ids, arrays[b].ids]
  }
  return null
}

// Emplacements de rencontre (niveau 5) : indice (0 à 2) du monstre de la table pour chaque emplacement, et taux de rencontre
export function findSlots(r: Reader, a: number, b: number, order: number[] | null): { rate: number; slots: number[] } | null {
  const want = [0, 1, 2, 2, 2, 2, 0, 1, 2, 2, 0, 1]
  for (let p = 0; p + 48 <= r.rom.length; p += 4) {
    const sp = Array.from({ length: 12 }, (_, i) => (r.u8(p + i * 4) === 5 && r.u8(p + i * 4 + 1) === 5 ? nationalOf(order, r.u16(p + i * 4 + 2)) : -1))
    if (sp.some((x) => x < 1) || sp[0] !== a || sp[1] !== b || sp[6] !== a || sp[7] !== b || sp[10] !== a || sp[11] !== b || new Set(sp.slice(2, 6)).size !== 1) continue
    const slots = sp.map((x) => (x === a ? 0 : x === b ? 1 : 2))
    if (!slots.every((x, i) => x === want[i])) continue
    for (let q = 4; q + 4 <= r.rom.length; q += 4) if (r.u32(q) === p + 0x08000000) return { rate: r.u8(q - 4), slots }
  }
  return null
}

export function findNpcs(r: Reader): { gfx: number; speech: number[] }[] | null {
  const at = (p: number, i: number): number[] => [r.u8(p + i * NPC_SIZE + 2), r.u8(p + i * NPC_SIZE + 3), r.u8(p + i * NPC_SIZE + 4)]
  const eq = (a: number[], b: number[]): boolean => a.every((x, k) => x === b[k])
  for (let p = 0; p + NPCS * NPC_SIZE <= r.rom.length; p += 2) {
    if (!eq(at(p, 0), [3, 5, 6]) || !eq(at(p, 1), [13, 32, 37]) || !eq(at(p, 4), [0, 0, 0]) || !eq(at(p, 5), [1, 1, 1])) continue
    const list = Array.from({ length: NPCS }, (_, i) => ({ gfx: r.u16(p + i * NPC_SIZE), speech: at(p, i) }))
    if (list.every((n) => n.gfx > 0 && n.gfx < 240 && n.speech.every((s) => s < SPEECHES))) return list
  }
  return null
}

export function findSpeeches(r: Reader, ec: number, order: number[] | null): SpeechWord[][] | null {
  const empty = (p: number, row: number): boolean => r.u16(p + row * SPEECH_ROW + 10) === 0xffff
  for (let p = 0; p + SPEECHES * SPEECH_ROW <= r.rom.length; p += 2) {
    // 1res phrases : « 6 mots », lignes 7, 9, 12 et 16 finies par une case vide (rapide, avant de tout lire)
    if (empty(p, 0) || !empty(p, 7) || !empty(p, 9) || !empty(p, 12) || !empty(p, 16) || empty(p, 1) || empty(p, 2)) continue
    const rows: SpeechWord[][] = []
    for (let row = 0; row < SPEECHES; row++) {
      const words: SpeechWord[] = []
      for (let k = 0; k < 6; k++) {
        const raw = r.u16(p + row * SPEECH_ROW + k * 2)
        const w = raw === 0xffff ? null : easyChatWord(r, ec, raw)
        if (raw !== 0xffff && w === null) break
        words.push(w !== null && typeof w === 'object' && 'species' in w ? { mon: nationalOf(order, w.species) } : w)
      }
      if (words.length !== 6) break
      rows.push(words)
    }
    if (rows.length === SPEECHES) return rows
  }
  return null
}

function find(rom: Uint8Array, pat: number[], from = 0): number[] {
  const out: number[] = []
  for (let p = from; p + pat.length <= rom.length; p++) if (pat.every((x, i) => rom[p + i] === x)) out.push(p)
  return out
}

export function extractPikeTables(r: Reader, order: number[] | null, ec: number | null): PikeTables | null {
  if (ec === null) return null
  const found = findWildTables(r, order)
  const groups = found.length === 8 ? groupTables(r, found) : null
  const npcs = findNpcs(r)
  const speeches = findSpeeches(r, ec, order)
  const heal = find(r.rom, [2, 1, 0, 2, 0, 1, 1, 2, 0, 1, 0, 2, 0, 2, 1, 0, 1, 2])
  if (!groups || !npcs || !speeches || heal.length === 0) return null
  const wild = groups.map((g) => g.map((i) => found[i].mons))
  const slots = findSlots(r, wild[0][0][0].species, wild[0][0][1].species, order)
  const hintAt = find(r.rom, [3, 3, 1, 0, 0, 2, 2, 1, 4]).sort((x, y) => Math.abs(x - heal[0]) - Math.abs(y - heal[0]))[0]
  if (!slots || hintAt === undefined || Math.abs(hintAt - heal[0]) > 512) return null
  const hints = Array.from(r.rom.subarray(hintAt, hintAt + 9))
  const healBefore = Array.from({ length: 6 }, (_, i) => Array.from(r.rom.subarray(heal[0] + i * 3, heal[0] + i * 3 + 3)))
  return { wild, rate: slots.rate, slots: slots.slots, npcs, speeches, hints, healBefore }
}
