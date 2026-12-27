// Tournoi de Port Yoneuve (ROM Blanc 2) : dresseurs, lots de monstres et règles.
// a/2/4/7 : une fiche de 16 octets par dresseur [type, sexe, apparence u16, classe, tournois (bits), tournoi seul, type aimé,
// rang (3 bits) + valeurs individuelles (5 bits), bourrage, musique, musique de victoire, monstre imposé u16].
// a/2/4/8 (imposé) et a/2/4/9 (au choix) : par dresseur [u16, nombre, lots...]. a/2/5/0 : un monstre par fichier de 16 octets.
// a/1/0/6 : un règlement par fichier [.., .., minimum, maximum, niveau, façon d'appliquer le niveau, ...].
import type { NdsRom } from '../ndsRom'
import { readGen5Text } from './gen5Text'
import { readGen5Trainers } from './gen5Trainers'

const PATHS = { table: 'a/2/4/7', special: 'a/2/4/8', pool: 'a/2/4/9', sets: 'a/2/5/0', rules: 'a/1/0/6' }
const RECORD = 16
const LINE_BANK = 126 * 8 // phrases des participants : 126 jeux de huit
/** Le tournoi de l'histoire et son bit dans les fiches. */
export const CUP_STORY = 11
const STORY_BIT = 1
const STORY_LEVEL = 25
const STORY_COUNT = 3
/** Première fiche du rival dans les dresseurs de l'histoire ; son équipe du tournoi est son troisième groupe de trois. */
const RIVAL_FIRST = 161
const RIVAL_GROUP = 2
/** Variable de la ROM : créature choisie au départ (0 à 2). Vérifié : le script du choix l'écrit. */
export const CUP_STARTER_VAR = 0x4030

export interface CupTrainer { index: number; cls: number; gender: number; look: number; rank: number; iv: number; special: boolean }
export interface CupSet { species: number; moves: number[]; evs: number; nature: number; item: number; form: number }
export interface CupRound {
  /** Numéro de dresseur de l'histoire : image et musique ; son équipe aussi pour le rival. */
  trainers: number[]
  look: number
  name: number // fiche de l'histoire qui porte son nom
  cls: number // sa classe, qui choisit aussi son visage sur le grand écran
  line: number // sa fiche de a/2/4/7 : ses huit phrases se suivent à partir de huit fois ce numéro
  entry?: CupTrainer // absent : le rival
}
export interface UnysCup {
  level: number
  count: number
  rounds: CupRound[] // trois tours, dans l'ordre
  bank: number // fichier de a/0/0/2 des phrases des participants
  special: (index: number) => CupSet[]
  pool: (index: number) => CupSet[]
}

const cache = new WeakMap<NdsRom, UnysCup | null>()

function read(rom: NdsRom): UnysCup | null {
  const [table, special, pool, sets, rules] = Object.values(PATHS).map((p) => rom.narc(p))
  if (!table?.[0] || !special || !pool || !sets || !rules || table[0].length % RECORD) return null
  const rule = rules.find((f) => f.length > 8 && f[2] === STORY_COUNT && f[3] === STORY_COUNT && f[4] === STORY_LEVEL)
  if (!rule) return null
  const all = table[0]
  const entries: CupTrainer[] = []
  for (let index = 0; index < all.length / RECORD; index++) {
    const b = all.subarray(index * RECORD, (index + 1) * RECORD)
    const rank = b[8] & 7
    if (b[5] & STORY_BIT && rank > 1) entries.push({ index, cls: b[4], gender: b[1], look: b.readUInt16LE(2), rank, iv: b[8] >> 3, special: b.readUInt16LE(14) !== 0 })
  }
  entries.sort((a, b) => a.rank - b.rank) // le rival (3), puis les deux têtes d'affiche (4 et 5)
  if (entries.length !== 3) return null
  const data = readGen5Trainers(rom)
  const named = (n: number): number[] => data.trainers.flatMap((t, i) => (data.names[i] === data.names[n] && t.cls === data.trainers[n].cls ? [i] : []))
  const rivals = named(RIVAL_FIRST).slice(RIVAL_GROUP * 3, RIVAL_GROUP * 3 + 3)
  if (rivals.length !== 3 || entries[0].cls !== data.trainers[RIVAL_FIRST]?.cls) return null
  const rounds: CupRound[] = [{ trainers: rivals, look: entries[0].look, name: RIVAL_FIRST, cls: entries[0].cls, line: entries[0].index }]
  for (const entry of entries.slice(1)) {
    const story = data.trainers.findIndex((t) => t.cls === entry.cls && t.party.length > 0)
    if (story < 0) return null
    rounds.push({ trainers: [story], look: entry.look, name: story, cls: entry.cls, line: entry.index, entry })
  }
  const bank = rom.narc('a/0/0/2')?.findIndex((f) => readGen5Text(f).length === LINE_BANK) ?? -1
  if (bank < 0) return null
  const set = (n: number): CupSet => {
    const b = sets[n]
    return { species: b.readUInt16LE(0), moves: [2, 4, 6, 8].map((o) => b.readUInt16LE(o)).filter((m) => m), evs: b[10], nature: b[11], item: b.readUInt16LE(12), form: b.readUInt16LE(14) }
  }
  // le premier fichier est vide : celui du participant n est le n + 1
  const list = (files: Buffer[]) => (index: number): CupSet[] => {
    const f = files[index + 1]
    return f ? Array.from({ length: f.readUInt16LE(2) }, (_, i) => set(f.readUInt16LE(4 + i * 2))) : []
  }
  return { level: STORY_LEVEL, count: STORY_COUNT, rounds, bank, special: list(special), pool: list(pool) }
}

export function readUnysCup(rom: NdsRom): UnysCup | null {
  let got = cache.get(rom)
  if (got === undefined) cache.set(rom, (got = read(rom)))
  return got
}
