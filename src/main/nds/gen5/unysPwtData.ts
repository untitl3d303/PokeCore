// Tournoi mondial de Port Yoneuve (ROM Blanc 2) : toutes les tables, trouvées par leur forme.
// a/2/4/7 : un dresseur par 16 octets. Table des tournois : 15 lignes de 10 octets dans une surcouche
// [nom u16, compteur de victoires, guichet, sorte, famille d'équipes, PCo en simple, duo, trio, rotatif].
// a/2/4/8 + 3 × famille (imposé), suivant (au choix), suivant (lots de 16 octets). a/2/5/7 : lots prêtés.
// a/1/0/6 : règlements de 188 octets. a/0/0/2 : noms, classes et phrases des participants.
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readPwtRecordList, type PwtRecordList } from './unysPwtRecord'
import { gen5LineText, readGen5Text } from './gen5Text'

const [TRAINERS, RULES, RENTALS] = ['a/2/4/7', 'a/1/0/6', 'a/2/5/7']
const ARCS = [248, 251, 254] // archives « imposé » des trois familles d'équipes (a/2/4/8, a/2/5/1, a/2/5/4)
const RECORD = 16
const INFO_ROWS = 15
const INFO_SIZE = 10
const RULE_SIZE = 188
const TRAINER_LINES = 1008 // 126 jeux de huit phrases
const LINE_SETS = 78 // dresseurs qui ont leurs phrases
const RULE_COUNTS = [3, 4, 6, 4, 3, 4, 6, 4, 3] // équipe des neuf règlements du tournoi, dans l'ordre
// ordre des bits « tournois » d'une fiche
const BITS = [11, 4, 10, 12, 14, 13, 15]

export interface PwtTrainer {
  type: number // type qu'il préfère (matchs entre les autres)
  gender: number
  look: number
  cls: number
  joins: number[] // tournois ouverts à tous où il s'inscrit
  home: number // tournoi « de maîtres » ou « de champions » d'une région
  expert: number // tournoi d'expert : son type (18 : tous)
  rank: number
  typed?: boolean // a des monstres dans l'archive du tournoi d'expert
  iv: number
  music: number
  winMusic: number
  special: boolean // un monstre imposé
}
export interface PwtInfo { name: number; record: number; category: number; kind: number; arc: number; points: number[] }
export interface PwtRule {
  min: number
  max: number
  level: number
  levelMode: number
  sameSpecies: boolean
  sameItem: boolean
  species: (n: number) => boolean // interdite
  item: (n: number) => boolean
  battle: number // 0 simple, 1 duo, 2 trio, 3 rotatif
}
export interface PwtData {
  trainers: PwtTrainer[]
  info: PwtInfo[] // indice 0 : tournoi 1
  rules: PwtRule[] // les neuf : libre (4), limité (4), tournoi de l'histoire
  ruleFirst: number // numéro du premier dans a/1/0/6
  messages: Map<number, number> // règlement -> ligne « conditions non remplies » des textes de l'accueil
  lines: [number, number][] // par dresseur : première phrase (ordinaire, lots prêtés)
  lineCount: number
  banks: { names: number; classes: number; lines: number; party: number }
  record: PwtRecordList | null // palmarès
  rentals: number[][][] // [groupe][prêt ordinaire | maître] = [premier, dernier] lot
  special: (arc: number, trainer: number) => number[]
  pool: (arc: number, trainer: number) => number[]
  set: (arc: number | null, file: number) => Buffer // arc null : lots prêtés
}

/** Table des tournois dans un module : la seule place où quinze lignes ont cette forme. */
export function findPwtInfo(b: Buffer): PwtInfo[] | null {
  const hits: PwtInfo[][] = []
  next: for (let o = 0; o + INFO_ROWS * INFO_SIZE <= b.length; o += 2) {
    for (let i = 0; i < INFO_ROWS; i++) {
      const a = o + i * INFO_SIZE
      if (b[a] === 0 || b[a] > 40 || b[a + 1] !== 0 || b[a + 2] > 29 || b[a + 3] < 1 || b[a + 3] > 2 || b[a + 4] > 4 || b[a + 5] > 2) continue next
      if (b[a + 6] > 5 || b[a + 7] > 5 || b[a + 8] > 5 || b[a + 9] > 5) continue next
    }
    const rows = Array.from({ length: INFO_ROWS }, (_, i) => {
      const r = b.subarray(o + i * INFO_SIZE, o + (i + 1) * INFO_SIZE)
      return { name: r.readUInt16LE(0), record: r[2], category: r[3], kind: r[4], arc: r[5], points: [...r.subarray(6, 10)] }
    })
    // les régions se suivent (tournois 5 à 10) et le premier tournoi de Port Yoneuve double le quatrième
    if (rows.slice(5, 10).every((r, i) => r.record === rows[4].record + i + 1) && rows[10].record === rows[3].record && rows[10].name === rows[3].name) hits.push(rows)
  }
  return hits.length === 1 ? hits[0] : null
}

/** Lignes de phrases par dresseur : huit en huit pour les quatorze premiers, à l'identique. */
export function findPwtLines(b: Buffer): [number, number][] | null {
  for (let o = 0; o + LINE_SETS * 4 <= b.length; o += 2) {
    let i = 0
    while (i < 20 && b.readUInt16LE(o + i * 4) === i * 8) i++
    if (i < 20) continue
    return Array.from({ length: LINE_SETS }, (_, k) => [b.readUInt16LE(o + k * 4), b.readUInt16LE(o + k * 4 + 2)] as [number, number])
  }
  return null
}

/** Couples [règlement, ligne] de 29 à 37 qui se suivent. */
export function findPwtMessages(b: Buffer, first: number): Map<number, number> | null {
  next: for (let o = 0; o + 36 <= b.length; o += 2) {
    for (let i = 0; i < 9; i++) if (b.readUInt16LE(o + i * 4) !== first + i || b.readUInt16LE(o + i * 4 + 2) < 9 || b.readUInt16LE(o + i * 4 + 2) > 200) continue next
    return new Map(Array.from({ length: 9 }, (_, i) => [first + i, b.readUInt16LE(o + i * 4 + 2)]))
  }
  return null
}

/** Bornes des lots prêtés : quatre suites qui se raccordent à partir de 1. */
export function findPwtRentals(b: Buffer): number[][][] | null {
  for (let o = 0; o + 16 <= b.length; o += 2) {
    const [a0, a1, m0, m1, b0, b1, n0, n1] = Array.from({ length: 8 }, (_, i) => b.readUInt16LE(o + i * 2))
    if (a0 === 1 && a1 > 6 && b0 === a1 + 1 && b1 > b0 && m0 === b1 + 1 && m1 > m0 && n0 === m1 + 1 && n1 > n0 && n1 < 2000) return [[[a0, a1], [m0, m1]], [[b0, b1], [n0, n1]]]
  }
  return null
}

export const gen5Rule = (b: Buffer): PwtRule => {
  const bit = (from: number, bytes: number) => (n: number): boolean => n >= 0 && n < bytes * 8 && ((b[from + (n >> 3)] >> (n & 7)) & 1) === 1
  return { min: b[2], max: b[3], level: b[4], levelMode: b[5], sameSpecies: b[8] !== 0, sameItem: b[9] !== 0, species: bit(10, 82), item: bit(92, 76), battle: b[186] }
}

const cache = new WeakMap<NdsRom, PwtData | null>()

function read(rom: NdsRom): PwtData | null {
  const table = rom.narc(TRAINERS)?.[0]
  const rules = rom.narc(RULES)
  const rentals = rom.narc(RENTALS)
  const texts = rom.narc('a/0/0/2')
  const scripts = rom.narc('a/0/0/3')
  if (!table || table.length % RECORD || !rules || !rentals || !texts || !scripts) return null
  const trainers = Array.from({ length: table.length / RECORD }, (_, i): PwtTrainer => {
    const b = table.subarray(i * RECORD, (i + 1) * RECORD)
    return { type: b[0], gender: b[1], look: b.readUInt16LE(2), cls: b[4], joins: BITS.filter((_, k) => (b[5] >> k) & 1), home: b[6], expert: b[7], rank: b[8] & 7, iv: b[8] >> 3, music: b.readUInt16LE(10), winMusic: b.readUInt16LE(12), special: b.readUInt16LE(14) !== 0 }
  })

  const ruleFirst = rules.findIndex((_, i) => RULE_COUNTS.every((n, k) => rules[i + k]?.length === RULE_SIZE && rules[i + k][2] === n && rules[i + k][3] === n && rules[i + k][4] === (k === 8 ? 25 : 50)))
  const modules = [readArm9(rom), ...Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i))]
  const first = <T>(find: (b: Buffer) => T | null): T | null => {
    for (const m of modules) {
      const got = find(m)
      if (got) return got
    }
    return null
  }
  const info = first(findPwtInfo)
  const lines = first(findPwtLines)
  const messages = ruleFirst < 0 ? null : first((b) => findPwtMessages(b, ruleFirst))
  const pools = first(findPwtRentals)

  // textes : les phrases (1008 lignes), les noms puis les classes (une ligne par dresseur), les noms des tournois
  const counts = texts.map((f) => readGen5Text(f).length)
  const phrases = counts.indexOf(TRAINER_LINES)
  const named = counts.findIndex((n, i) => n === trainers.length && counts[i + 1] === trainers.length)
  if (!info || !lines || !messages || !pools || ruleFirst < 0 || phrases < 0 || named < 0) return null
  // les noms des tournois sont ceux que l'accueil propose dans sa liste (lignes 26 et 28 de ses textes)
  const line = (bank: Buffer, n: number): string => {
    const l = readGen5Text(bank)[n]
    return l ? gen5LineText(l).trim() : ''
  }
  const desk = scripts.map((f, i) => ({ i, l: readGen5Text(f) })).filter((x) => x.l.length > 100 && x.l.length < 200)
  const tail = dsWord(rom)('', ' Tournament') // en anglais, l'accueil ne redit pas « Tournament »
  let party = -1
  for (let i = 0; i < texts.length && party < 0; i++) {
    const [a, b] = [line(texts[i], info[3].name), line(texts[i], info[5].name)]
    if (a && b && desk.some((d) => gen5LineText(d.l[26] ?? []).trim() + tail === a && gen5LineText(d.l[28] ?? []).trim() + tail === b)) party = i
  }
  if (party < 0) return null

  // le premier fichier est vide : celui du dresseur n est le n + 1 (vérifié : équipes de Bardane à Rika)
  const files = (at: number, trainer: number): number[] => {
    const f = rom.narc(narcPath(at))?.[trainer + 1]
    return f && f.length >= 4 ? Array.from({ length: f.readUInt16LE(2) }, (_, i) => f.readUInt16LE(4 + i * 2)) : []
  }
  // tournoi d'expert : ceux qui y ont une équipe à eux (pas la copie de celle du premier dresseur) ; deux dresseurs
  // « tous types » n'ont aucun fichier dans cette archive : ils n'y viennent pas (supposé)
  const copy = String(files(ARCS[2] + 1, 0))
  for (const [i, t] of trainers.entries()) {
    const own = files(ARCS[2] + 1, i)
    t.typed = own.length > 0 && (i === 0 || String(own) !== copy)
  }
  return {
    trainers, info, ruleFirst, messages, lines, lineCount: TRAINER_LINES,
    rules: RULE_COUNTS.map((_, i) => gen5Rule(rules[ruleFirst + i])),
    banks: { names: named, classes: named + 1, lines: phrases, party },
    record: readPwtRecordList(rom),
    rentals: pools,
    special: (arc, t) => files(ARCS[arc], t),
    pool: (arc, t) => files(ARCS[arc] + 1, t),
    set: (arc, file) => (arc === null ? rentals : rom.narc(narcPath(ARCS[arc] + 2))!)[file]
  }
}

// numéro d'archive du jeu -> chemin : a/c/d/u
const narcPath = (n: number): string => `a/${Math.floor(n / 100)}/${Math.floor(n / 10) % 10}/${n % 10}`

export function readUnysPwt(rom: NdsRom): PwtData | null {
  let got = cache.get(rom)
  if (got === undefined) cache.set(rom, (got = read(rom)))
  return got
}
