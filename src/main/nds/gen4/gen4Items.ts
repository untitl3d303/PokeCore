// Données des objets de Platine : noms, descriptions, prix, poches, CT/CS, boutiques, objets cachés, baies.
// Les tables du programme sont retrouvées par leur forme, jamais par adresse.
import { itemFromDs, DS_ITEM_COUNT } from '../../../shared/sinnohItems'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { itemIconTable, itemNames } from './gen4Icons'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export interface DsItem {
  item: number // numéro du Sac
  qty: number
}

export interface Gen4Items {
  names: string[] // indice = numéro DS
  descs: string[]
  prices: number[]
  pockets: number[] // poches du Sac : 1 objets, 2 rares, 3 balles, 4 CT/CS, 5 baies, 6 soins
  tmMoves: number[] // CT01..CT92 puis CS01..CS08 : numéro d'attaque
  mart: { item: number; badges: number }[] // boutique normale : objet (Sac) et rang de badges exigé (1 à 6)
  specialties: number[][] // boutiques spéciales (Sac), dans l'ordre du jeu
  hidden: Map<number, DsItem> // indice = script caché - 8000
  berries: DsItem[] // indice = numéro de plant
  banks: Gen4ItemBanks
  fossils: [item: number, species: number][] // numéros DS et national, dans l'ordre du jeu
}

/** Banques de texte des « noms de » : retrouvées par leur contenu. */
export interface Gen4ItemBanks {
  items: number
  plurals: number
  pockets: number
  menu: number // entrées des menus communs
  classes: number
  trainers: number
  places: number
  species: number
  moves: number
  types: number
  natures: number
  counterpart: number // 0 garçon, 1 fille
  apps: number // applications de la Montre
}

const TM_COUNT = 92
const HM_MOVES = [15, 19, 57, 70, 432, 249, 127, 431]
const FIRST_BERRY = 149
const LAST_BERRY = 212
// Poche DS (objets, soins, balls, CT, baies, lettres, combat, rares) -> poche du Sac
const POCKETS = [1, 6, 3, 4, 5, 1, 1, 2]

/** CT/CS de Platine : rang dans la table (0 = CT01) ; null si l'objet DS n'en est pas une. */
export const dsTmRank = (ds: number): number | null => (ds >= 328 && ds < 328 + TM_COUNT + HM_MOVES.length ? ds - 328 : null)

function findTms(a: Buffer): number[] {
  for (let o = 0; o + 200 <= a.length; o += 2) {
    if (!HM_MOVES.every((m, i) => a.readUInt16LE(o + (TM_COUNT + i) * 2) === m)) continue
    const moves = Array.from({ length: TM_COUNT + 8 }, (_, i) => a.readUInt16LE(o + i * 2))
    if (moves.every((m) => m >= 1 && m <= 467)) return moves
  }
  throw new Error('table des CT introuvable')
}

// Paires (objet, rang de badges) de la boutique : commence par le premier objet vendu dès le départ.
function findMart(a: Buffer): Gen4Items['mart'] {
  const head = Buffer.alloc(8)
  ;[4, 1, 3, 3].forEach((v, i) => head.writeUInt16LE(v, i * 2))
  const at = a.indexOf(head)
  if (at < 0) throw new Error('boutique commune introuvable')
  const out: Gen4Items['mart'] = []
  for (let o = at; o + 4 <= a.length; o += 4) {
    const item = a.readUInt16LE(o)
    const badges = a.readUInt16LE(o + 2)
    if (item < 1 || item >= DS_ITEM_COUNT || badges < 1 || badges > 6) break
    out.push({ item: itemFromDs(item), badges })
  }
  return out
}

// Table de 20 pointeurs vers des listes d'objets finies par 0xFFFF ; la première a deux articles, dont le n° 14.
function findSpecialties(a: Buffer, base: number): number[][] {
  const list = (p: number): number[] | null => {
    let o = p - base
    if (o < 0 || o >= a.length || o % 2) return null
    const out: number[] = []
    for (; o + 2 <= a.length && out.length < 40; o += 2) {
      const v = a.readUInt16LE(o)
      if (v === 0xffff) return out.length ? out : null
      if (v < 1 || v >= DS_ITEM_COUNT) return null
      out.push(v)
    }
    return null
  }
  for (let o = 0; o + 80 <= a.length; o += 4) {
    const first = list(a.readUInt32LE(o))
    if (!first || first.length !== 2 || first[1] !== 14) continue
    const lists = Array.from({ length: 20 }, (_, i) => list(a.readUInt32LE(o + i * 4)))
    if (lists.every(Boolean)) return lists.map((l) => l!.map(itemFromDs))
  }
  throw new Error('boutiques spéciales introuvables')
}

// Objets cachés : fiches de 8 octets (objet, quantité, portée, 0, numéro).
function findHidden(a: Buffer): Gen4Items['hidden'] {
  const ok = (o: number): boolean => {
    const item = a.readUInt16LE(o)
    return item > 0 && item < DS_ITEM_COUNT && a[o + 2] > 0 && a[o + 2] <= 10 && a[o + 3] <= 10 && a.readUInt16LE(o + 4) === 0 && a.readUInt16LE(o + 6) < 400
  }
  for (let o = 0; o + 800 <= a.length; o += 4) {
    let n = 0
    while (o + n * 8 + 8 <= a.length && ok(o + n * 8)) n++
    if (n <= 100) continue
    return new Map(Array.from({ length: n }, (_, i) => [a.readUInt16LE(o + i * 8 + 6), { item: itemFromDs(a.readUInt16LE(o + i * 8)), qty: a[o + i * 8 + 2] }]))
  }
  throw new Error('objets cachés introuvables')
}

// Baies plantées au début de la partie : paires (objet, récolte), dans un des modules.
function findBerries(rom: NdsRom): DsItem[] {
  for (let k = 0; k < overlayCount(rom); k++) {
    const b = readOverlay(rom, k)
    for (let o = 0; o + 400 <= b.length; o += 2) {
      const out: DsItem[] = []
      for (let p = o; p + 4 <= b.length; p += 4) {
        const item = b.readUInt16LE(p)
        const qty = b.readUInt16LE(p + 2)
        if (item < FIRST_BERRY || item > LAST_BERRY || qty < 1 || qty > 20) break
        out.push({ item: itemFromDs(item), qty })
      }
      if (out.length > 100) return out
    }
  }
  throw new Error('baies introuvables')
}

function findBanks(banks: string[][]): Gen4ItemBanks {
  const find = (what: string, ok: (t: string[]) => boolean): number => {
    const i = banks.findIndex(ok)
    if (i < 0) throw new Error(`banque de texte introuvable : ${what}`)
    return i
  }
  return {
    items: find('objets', (t) => t.length === DS_ITEM_COUNT && t[17] === 'Potion'),
    plurals: banks.map((t) => t.length === DS_ITEM_COUNT && t[17] === 'Potion').lastIndexOf(true), // en français, le pluriel s'écrit pareil
    pockets: find('poches', (t) => t.length === 8 && t[0] === 'OBJETS' && t[4] === 'BAIES'),
    menu: find('menus', (t) => t.length > 200 && t[0] === 'POISON' && t[5] === 'QUITTER'),
    classes: find('classes', (t) => t.length > 90 && t.length < 128 && t[2] === 'Gamin'),
    trainers: find('dresseurs', (t) => t.length > 900 && t[1] !== undefined && t[0].trim() === '-'),
    places: find('lieux', (t) => t.length < 256 && t[1] === 'Bonaugure'),
    species: find('créatures', (t) => t.length >= 494 && t[1] === 'BULBIZARRE'),
    moves: find('attaques', (t) => t.length >= 468 && t[33] === 'Charge'),
    types: find('types', (t) => t.length === 18 && t[0] === 'NORMAL'),
    natures: find('natures', (t) => t.length === 25 && t[0] === 'Hardi'),
    apps: find('applications', (t) => t.length === 25 && t[0] === 'MONTRE DIGITALE'),
    counterpart: find('rival féminin', (t) => t.length === 2 && t[0] === 'Louka')
  }
}

// Table (objet fossile, numéro national) : Vieil Ambre puis Ptéra ouvre la liste.
function findFossils(a: Buffer): Gen4Items['fossils'] {
  const head = Buffer.alloc(8)
  ;[103, 142, 101, 138].forEach((v, i) => head.writeUInt16LE(v, i * 2))
  const at = a.indexOf(head)
  if (at < 0) throw new Error('table des fossiles introuvable')
  return Array.from({ length: 7 }, (_, i) => [a.readUInt16LE(at + i * 4), a.readUInt16LE(at + i * 4 + 2)])
}

const cache = new WeakMap<NdsRom, Gen4Items>()

export function readGen4Items(rom: NdsRom): Gen4Items {
  const known = cache.get(rom)
  if (known) return known
  const names = itemNames(rom)
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const descs = banks.find((t) => t.length === names.length && /PV/.test(t[17] ?? '') && /PV/.test(t[26] ?? ''))
  if (!descs) throw new Error('banque de texte introuvable : descriptions des objets')
  const icons = itemIconTable(rom)
  const data = rom.narc('itemtool/itemdata/pl_item_data.narc')
  const sheet = (n: number): Buffer => data[icons[n].data]
  const a = readArm9(rom)
  const base = rom.read(0x28, 4).readUInt32LE(0)
  const items: Gen4Items = {
    names,
    descs: descs.map((d) => d.replace(/\s*[\n\r\f]\s*/g, ' ').trim()),
    prices: names.map((_, n) => sheet(n)?.readUInt16LE(0) ?? 0),
    pockets: names.map((_, n) => POCKETS[((sheet(n)?.readUInt16LE(8) ?? 0) >> 7) & 15] ?? 1),
    tmMoves: findTms(a),
    mart: findMart(a),
    specialties: findSpecialties(a, base),
    hidden: findHidden(a),
    berries: findBerries(rom),
    banks: findBanks(banks),
    fossils: findFossils(a)
  }
  cache.set(rom, items)
  return items
}
