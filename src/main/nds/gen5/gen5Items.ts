// Objets de 5e génération : prix, poche, effet de base, textes français, machines (CT et CS).
// Les numéros sont ceux de la ROM (1 à 638) ; le passage aux numéros du Sac se fera au branchement.
import { dsWord } from '../dsLang'
import type { ItemEffect } from '@shared/itemUse'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readNdsNames } from '../ndsNames'
import { readText } from '../ndsText'

const DATA = 'a/0/2/4' // une fiche de 36 octets par objet
const TEXTS = 'a/0/0/2'
const SIZE = 36
const EFFECTS = 1 // sorte de fin de fiche : 0 = une valeur, 1 = effets sur un monstre
const POTION = 17
const FULL = 255 // PV : tous
const HALF = 254
const QUARTER = 253
const ALL_PP = 127

/** Poches du jeu d'origine, dans son ordre : objets, soins, CT et CS, baies, objets rares. */
export type Gen5Pocket = 0 | 1 | 2 | 3 | 4
const KIND = { battle: 3, ball: 4, mail: 5 } as const

export interface Gen5ItemEffect extends Omit<ItemEffect, 'heal'> {
  heal?: number | 'half' | 'quarter' // PV rendus (Infinity = tous)
  confusion?: true
  attract?: true
  reviveAll?: true
  pp?: { amount: number; all: boolean } // PP rendus (Infinity = tous)
  ppUp?: true
  ppMax?: true
  levelUp?: true
  evolve?: true
  mist?: true
  boost?: Partial<Record<'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'accuracy', number>> // crans gagnés
  crit?: number
  ev?: Partial<Record<'hp' | 'atk' | 'def' | 'spe' | 'spa' | 'spd', number>> // points d'effort, négatifs pour certaines baies
  friendship?: [low: number, mid: number, high: number] // selon l'amitié du moment
}

export interface Gen5Item {
  id: number
  price: number // prix d'achat ; la vente en rend la moitié
  pocket: Gen5Pocket
  bagPocket: number // poche de notre Sac : 1 objets, 2 rares, 3 balles, 4 CT/CS, 5 baies, 6 soins
  battlePockets: number // bits : 1 balles, 2 objets de combat, 4 PV et PP, 8 statuts
  kind: number
  holdEffect: number
  holdParam: number
  important: boolean // ni jeté ni vendu
  registrable: boolean
  fieldUse: number // fonction hors combat (0 = aucune)
  battleUse: number
  fling: { effect: number; power: number }
  naturalGift: { type: number; power: number } | null
  value: number // valeur simple, sens propre à l’objet
  effect: Gen5ItemEffect | null
}

const nibble = (b: Buffer, at: number, high: boolean): number => (high ? b[at] >> 4 : b[at] & 15)

function parseEffect(w: Buffer): Gen5ItemEffect | null {
  const bit = (at: number, n: number): boolean => ((w[at] >> n) & 1) === 1
  const e: Gen5ItemEffect = {}
  const hp = w[13]
  const heal = hp === FULL ? Infinity : hp === HALF ? 'half' : hp === QUARTER ? 'quarter' : hp
  const cure: string[] = []
  if (bit(0, 0)) cure.push('slp')
  if (bit(0, 1)) cure.push('psn', 'tox')
  if (bit(0, 2)) cure.push('brn')
  if (bit(0, 3)) cure.push('frz')
  if (bit(0, 4)) cure.push('par')
  if (cure.length) e.cure = cure.length === 6 ? 'all' : cure
  if (bit(0, 5)) e.confusion = true
  if (bit(0, 6)) e.attract = true
  if (bit(0, 7)) e.mist = true
  if (bit(1, 2)) e.levelUp = true
  // Le bonbon qui fait monter d'un niveau relève aussi un monstre K.O., sans PV précisés.
  if (bit(1, 0) && !e.levelUp) e.revive = heal === 'half' ? 'half' : 'full'
  if (bit(1, 1)) e.reviveAll = true
  if (bit(1, 3)) e.evolve = true
  const boost = {
    atk: nibble(w, 1, true), def: nibble(w, 2, false), spa: nibble(w, 2, true),
    spd: nibble(w, 3, false), spe: nibble(w, 3, true), accuracy: nibble(w, 4, false)
  }
  const raised = Object.entries(boost).filter(([, v]) => v > 0)
  if (raised.length) e.boost = Object.fromEntries(raised)
  if ((w[4] >> 4) & 3) e.crit = (w[4] >> 4) & 3
  if (bit(4, 6)) e.ppUp = true
  if (bit(4, 7)) e.ppMax = true
  if (bit(5, 0) || bit(5, 1)) e.pp = { amount: w[14] === ALL_PP ? Infinity : w[14], all: bit(5, 1) }
  if (bit(5, 2) && !e.revive) e.heal = heal
  const gains = (['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const).map((s, i) => [s, w.readInt8(7 + i)] as const).filter(([, v]) => v !== 0)
  if (gains.length) e.ev = Object.fromEntries(gains)
  const friendship: Gen5ItemEffect['friendship'] = [w.readInt8(15), w.readInt8(16), w.readInt8(17)]
  if (friendship.some((v) => v !== 0)) e.friendship = friendship
  return Object.keys(e).length ? e : null
}

const bagPocketOf = (pocket: Gen5Pocket, kind: number): number => (pocket === 0 ? (kind === KIND.ball ? 3 : 1) : [0, 6, 4, 5, 2][pocket])

export function parseGen5Item(id: number, b: Buffer): Gen5Item {
  const bits = b.length === SIZE ? b.readUInt16LE(8) : 0
  const pocket = (bits >> 7) & 15
  if (b.length !== SIZE || pocket > 4 || b[12] > EFFECTS) throw new Error(`fiche d'objet ${id} illisible`)
  const gift = bits & 31
  const work = b.subarray(16)
  return {
    id,
    price: b.readUInt16LE(0) * 10,
    pocket: pocket as Gen5Pocket,
    bagPocket: bagPocketOf(pocket as Gen5Pocket, b[13]),
    battlePockets: bits >> 11,
    kind: b[13],
    holdEffect: b[2],
    holdParam: b[3],
    important: ((bits >> 5) & 1) === 1,
    registrable: ((bits >> 6) & 1) === 1,
    fieldUse: b[10],
    battleUse: b[11],
    fling: { effect: b[5], power: b[6] },
    naturalGift: gift === 31 ? null : { type: gift, power: b[7] },
    value: b[12] === EFFECTS ? 0 : work[0],
    effect: b[12] === EFFECTS ? parseEffect(work) : null
  }
}

export interface Gen5Machine {
  item: number
  move: number
  hm: boolean
  number: number // 1 à 95 (CT) ou 1 à 6 (CS)
  bit: number // rang dans NdsSpecies.tmBits
}

const TM_FIRST = 328
const TM_LATE = 618 // CT93 à CT95, ajoutées après les autres objets
const TM_BLOCK = 92
const LATE = 3
const HM_MOVES = [15, 19, 57, 70, 127, 291] // Coupe, Vol, Surf, Force, Cascade, Plongée

/** Toutes les tables possibles : 92 CT, 6 CS, 3 CT ; attaques existantes et toutes différentes. */
export function findMachineTables(code: Buffer, moves: number): number[][] {
  const out: number[][] = []
  const count = TM_BLOCK + HM_MOVES.length + LATE
  for (let at = 0; at + count * 2 <= code.length; at += 2) {
    if (!HM_MOVES.every((m, i) => code.readUInt16LE(at + (TM_BLOCK + i) * 2) === m)) continue
    const table = Array.from({ length: count }, (_, i) => code.readUInt16LE(at + i * 2))
    if (table.every((m) => m > 0 && m < moves) && new Set(table).size === count) out.push(table)
  }
  return out
}

function readMachines(rom: NdsRom, moves: number): Gen5Machine[] {
  const hits = findMachineTables(readArm9(rom), moves)
  for (let i = 0; !hits.length && i < overlayCount(rom); i++) hits.push(...findMachineTables(readOverlay(rom, i), moves))
  if (hits.length !== 1) throw new Error(`table des CT : ${hits.length} candidates au lieu d'une`)
  const tms = TM_BLOCK + LATE
  return hits[0].map((move, i): Gen5Machine => {
    if (i >= TM_BLOCK + HM_MOVES.length) {
      const late = i - TM_BLOCK - HM_MOVES.length
      return { item: TM_LATE + late, move, hm: false, number: TM_BLOCK + late + 1, bit: TM_BLOCK + late }
    }
    const hm = i >= TM_BLOCK
    return { item: TM_FIRST + i, move, hm, number: hm ? i - TM_BLOCK + 1 : i + 1, bit: hm ? i - TM_BLOCK + tms : i }
  })
}

export interface Gen5Items {
  items: Gen5Item[] // indice = numéro de la ROM
  names: string[]
  descs: string[]
  machines: Gen5Machine[] // CT01 à CT95 puis CS01 à CS06
}

const cache = new WeakMap<NdsRom, Gen5Items>()

export function readGen5Items(rom: NdsRom): Gen5Items {
  let got = cache.get(rom)
  if (got) return got
  const { items: names, moves } = readNdsNames(rom)
  const data = rom.narc(DATA)
  if (names.length !== data.length) throw new Error(`objets : ${data.length} fiches pour ${names.length} noms`)
  // Descriptions : autant de lignes que d'objets, celle de la Potion parle de PV.
  const hp = dsWord(rom)(/\bPV\b/, /\bHP\b/)
  const descs = rom.narc(TEXTS).filter((b) => b.length > 20 && b.readUInt16LE(2) === data.length).map(readText)
    .filter((t) => hp.test(t[POTION]))
  if (descs.length !== 1) throw new Error(`descriptions des objets : ${descs.length} textes au lieu d'un`)
  got = {
    items: data.map((b, i) => parseGen5Item(i, b)),
    names,
    descs: descs[0].map((d) => d.replace(/\s*\n\s*/g, ' ').trim()),
    machines: readMachines(rom, moves.length).sort((a, b) => a.bit - b.bit)
  }
  cache.set(rom, got)
  return got
}

export const gen5Machine = (rom: NdsRom, item: number): Gen5Machine | undefined => readGen5Items(rom).machines.find((m) => m.item === item)
