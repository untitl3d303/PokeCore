// Données des objets de Platine : noms, descriptions, prix, poches, CT/CS, boutiques, objets cachés, baies.
// Les tables du programme sont retrouvées par leur forme, jamais par adresse.
import { isFactoryCounter } from './gen4FactoryData'
import { isHallCounter } from './gen4HallData'
import { isArcadeCounter } from './gen4ArcadeData'
import { isCastleCounter } from './gen4CastleData'
import { findContestShop, findFashionBanks, type AccessoryTrade } from './gen4ContestShop'
import { itemFromDs, DS_ITEM_COUNT } from '../../../shared/sinnohItems'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { easyWordBanks } from './gen4Words'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { isHgss } from '../hgss/hgssRom'
import { hgssTmMoves } from '../hgss/hgssMoves'
import { readHgssFossils, readHgssShops } from '../hgss/hgssShops'
import { readHgssHidden } from '../hgss/hgssHidden'
import { findDailyHidden, findPrizes } from './gen4Casino'
import { itemIconTable, itemNames } from './gen4Icons'
import { findSealBanks } from './gen4Seals'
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
  hiddenRange: Map<number, number> // portée de recherche (0 à 2) ; vide à HeartGold
  berries: DsItem[] // indice = numéro de plant
  banks: Gen4ItemBanks
  accShop?: AccessoryTrade[] // Platine : trocs d'accessoires de la boutique de fleurs
  fashion?: { accessories: number; backdrops: number } // Platine : banques des noms de la Boîte Mode
  prizes: [item: number, price: number][] // lots du comptoir de Voilaroc (numéros DS), dans l'ordre du jeu
  dailyHidden: number[][] // rangs d'objets cachés qui reviennent : deux par liste et par jour
  fossils: [item: number, species: number][] // numéros DS et national, dans l'ordre du jeu
}

/** Banques de texte des « noms de » : retrouvées par leur contenu. */
export interface Gen4ItemBanks {
  items: number
  plurals: number
  pockets: number
  menu: number // entrées des menus communs
  words?: number[] // écran des mots : noms des groupes puis les onze listes (gen4Words)
  /** Boîtes d'argent et de jetons des scripts : banque et réplique de la somme (le titre de l'argent la précède). */
  moneyBank: number
  moneyLine: number
  coinBank: number
  coinLine: number
  /** Réplique « N PCo » de la banque des menus (boîte des points de combat) ; -1 si absente. */
  bpLine: number
  factoryCounter: number // comptoir de l'Usine de Combat ; -1 si absent
  hallCounter: number // comptoir du Hall de Combat ; -1 si absent
  arcadeCounter: number // comptoir de l'Arcade de Combat ; -1 si absent
  castleCounter: number // comptoir du Castel de Combat ; -1 si absent
  classes: number
  trainers: number
  places: number
  species: number
  berries: number // noms courts des 64 baies
  moves: number
  types: number
  natures: number
  counterpart: number // 0 garçon, 1 fille
  apps: number // applications de la Montre
  commercials: number // publicités de la télé
  seals: number // noms des sceaux des Balls ; -1 si absente
  sealPlurals: number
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
function findHidden(a: Buffer): Pick<Gen4Items, 'hidden' | 'hiddenRange'> {
  const ok = (o: number): boolean => {
    const item = a.readUInt16LE(o)
    return item > 0 && item < DS_ITEM_COUNT && a[o + 2] > 0 && a[o + 2] <= 10 && a[o + 3] <= 10 && a.readUInt16LE(o + 4) === 0 && a.readUInt16LE(o + 6) < 400
  }
  for (let o = 0; o + 800 <= a.length; o += 4) {
    let n = 0
    while (o + n * 8 + 8 <= a.length && ok(o + n * 8)) n++
    if (n <= 100) continue
    const id = (i: number): number => a.readUInt16LE(o + i * 8 + 6)
    return {
      hidden: new Map(Array.from({ length: n }, (_, i) => [id(i), { item: itemFromDs(a.readUInt16LE(o + i * 8)), qty: a[o + i * 8 + 2] }])),
      hiddenRange: new Map(Array.from({ length: n }, (_, i) => [id(i), a[o + i * 8 + 3]]))
    }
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

// `partial` (HeartGold) : une banque pas reconnue vaut -1.
function findBanks(rom: NdsRom, banks: string[][], count: number, partial = false): Gen4ItemBanks {
  const w = dsWord(rom)
  const potion = w('Potion', 'Potion')
  const find = (what: string, ok: (t: string[]) => boolean): number => {
    const i = banks.findIndex(ok)
    if (i < 0 && !partial) throw new Error(`banque de texte introuvable : ${what}`)
    return i
  }
  const isMoney = (s: string, i: number, t: string[]): boolean => t[i - 1] === w('Argent', 'Money') && w(/^\{137:[^}]*\} ₽$/, /^₽\{137:[^}]*\}$/).test(s)
  const isCoins = (s: string): boolean => w(/^\{136:[^}]*\} Jet\.$/, /^\{136:[^}]*\} Coins$/).test(s)
  const moneyBank = banks.findIndex((t) => t.some(isMoney))
  const coinBank = banks.findIndex((t) => t.some(isCoins))
  const menu = find('menus', (t) => t.length > 200 && t[0] === w('POISON', 'POISONED') && t[5] === w('QUITTER', 'EXIT'))
  return {
    bpLine: banks[menu]?.findIndex((s) => w(/^\{135:[^}]*\} PCo$/, /^\{135:[^}]*\} BP$/).test(s)) ?? -1,
    moneyBank,
    factoryCounter: banks.findIndex(isFactoryCounter),
    hallCounter: banks.findIndex(isHallCounter),
    arcadeCounter: banks.findIndex(isArcadeCounter),
    castleCounter: banks.findIndex(isCastleCounter),
    moneyLine: banks[moneyBank]?.findIndex(isMoney) ?? -1,
    coinBank,
    coinLine: banks[coinBank]?.findIndex(isCoins) ?? -1,
    items: find('objets', (t) => t.length === count && t[17] === potion),
    plurals: banks.map((t) => t.length === count && t[17] === w('Potion', 'Potions')).lastIndexOf(true), // en français, le pluriel s'écrit pareil
    pockets: find('poches', (t) => t.length === 8 && t[0].endsWith(w('OBJETS', 'ITEMS')) && t[4].endsWith(w('BAIES', 'BERRIES'))),
    words: easyWordBanks(banks, w),
    menu,
    classes: find('classes', (t) => t.length > 90 && t.length < 140 && t[2] === w('Gamin', 'Youngster')),
    trainers: find('dresseurs', (t) => t.length > 900 && t[1] !== undefined && t[0].trim() === '-'),
    places: find('lieux', (t) => t.length < 256 && t[1] === w('Bonaugure', 'Twinleaf Town')),
    berries: find('baies', (t) => t.length === 64 && t[0] === w('Ceriz', 'Cheri') && t[6] === 'Oran'),
    species: find('créatures', (t) => t.length >= 494 && t[1] === w('BULBIZARRE', 'BULBASAUR')),
    moves: find('attaques', (t) => t.length >= 468 && t[33] === w('Charge', 'Tackle')),
    types: find('types', (t) => t.length === 18 && t[0] === 'NORMAL'),
    natures: find('natures', (t) => t.length === 25 && t[0] === w('Hardi', 'Hardy')),
    commercials: banks.findIndex((t) => t.length === 35 && /Cent(re|er)/.test(t[0])),
    apps: find('applications', (t) => t.length === 25 && t[0] === w('MONTRE DIGITALE', 'DIGITAL WATCH')),
    seals: findSealBanks(banks, rom).names,
    sealPlurals: findSealBanks(banks, rom).plurals,
    counterpart: find('rival féminin', (t) => t.length === 2 && (t[0] === w('Louka', 'Lucas') || t[0] === w('Luth', 'Dawn')))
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
  const hp = dsWord(rom)(/PV/, /HP/)
  const descs = banks.find((t) => t.length === names.length && hp.test(t[17] ?? '') && hp.test(t[26] ?? ''))
  if (!descs) throw new Error('banque de texte introuvable : descriptions des objets')
  const icons = itemIconTable(rom)
  const data = rom.narc('itemtool/itemdata/pl_item_data.narc')
  const sheet = (n: number): Buffer => data[icons[n].data]
  const a = readArm9(rom)
  const base = rom.read(0x28, 4).readUInt32LE(0)
  const { hidden, hiddenRange } = isHgss(rom) ? { hidden: readHgssHidden(a), hiddenRange: new Map<number, number>() } : findHidden(a)
  const items: Gen4Items = {
    names,
    hiddenRange,
    descs: descs.map((d) => d.replace(/\s*[\n\r\f]\s*/g, ' ').trim()),
    prices: names.map((_, n) => sheet(n)?.readUInt16LE(0) ?? 0),
    pockets: names.map((_, n) => POCKETS[((sheet(n)?.readUInt16LE(8) ?? 0) >> 7) & 15] ?? 1),
    ...(isHgss(rom)
      ? {
          ...readHgssShops(a, base),
          tmMoves: hgssTmMoves(rom),
          hidden,
          prizes: [], // HeartGold a son propre comptoir (hgss/ops)
          dailyHidden: [],
          berries: [], // HeartGold n'a pas de plants déjà garnis en début de partie
          fossils: readHgssFossils(rom),
          fashion: findFashionBanks(banks),
          banks: findBanks(rom, banks, names.length, true)
        }
      : {
          tmMoves: findTms(a),
          mart: findMart(a),
          specialties: findSpecialties(a, base),
          hidden,
          prizes: findPrizes(a),
          dailyHidden: findDailyHidden(a, hidden),
          berries: findBerries(rom),
          banks: findBanks(rom, banks, names.length),
          fashion: findFashionBanks(banks),
          accShop: findContestShop(rom),
          fossils: findFossils(a)
        })
  }
  cache.set(rom, items)
  return items
}
