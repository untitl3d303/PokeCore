// Boutiques de 5e génération : listes d'objets (archives), et, dans le module des boutiques, l'offre selon les badges,
// les comptoirs à Points de Combat et les maîtres des capacités payés en Tessons. Tables retrouvées par leur forme.
import type { NdsRom } from '../ndsRom'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'

const LISTS = 'a/2/8/2' // une liste d'objets (u16) par fichier
const COUNTS = 'a/2/8/3' // longueur de chaque liste, un octet
const ITEM_DATA = 'a/0/2/4'
const MOVE_DATA = 'a/0/2/1'
const BADGE_LISTS = 6 // les six premières listes : la boutique commune
const BADGES = 9 // de 0 à 8 badges
const SHOPS = 26 // boutiques nommées par les scripts ; les listes suivantes sont vides
const TUTORS = 4
const MAX_PRICE = 48

export interface Gen5PricedItem {
  item: number
  price: number // en Points de Combat
}

export interface Gen5TutorMove {
  move: number
  price: number // en Tessons
  bit: number // place dans la table du code : celle de son drapeau dans les fiches d'espèces
}

export interface Gen5Shops {
  badge: number[][] // boutique commune, indice = nombre de badges (0 à 8)
  lists: number[][] // autres boutiques, indice = numéro donné par le script
  battlePoints: [items: Gen5PricedItem[], machines: Gen5PricedItem[]]
  tutors: Gen5TutorMove[][] // Tessons rouges, bleus, jaunes, verts ; dans l'ordre affiché
}

/** Listes de numéros d'objets ; les longueurs de l'autre archive servent de contrôle. */
export function parseShopLists(files: Buffer[], counts: Buffer): number[][] {
  if (counts.length < files.length) throw new Error('boutiques : longueurs manquantes')
  return files.map((b, i) => {
    if (b.length !== counts[i] * 2) throw new Error(`boutique ${i} : ${b.length} octets pour ${counts[i]} objets`)
    return Array.from({ length: counts[i] }, (_, k) => b.readUInt16LE(k * 2))
  })
}

/** Fiches de trois mots de 32 bits (attaque, prix, rang affiché) : les rangs sont tous ceux de 0 à n - 1. Null si ce n'en est pas une. */
export function tutorAt(b: Buffer, at: number, moves: number): Gen5TutorMove[] | null {
  const rows: (Gen5TutorMove & { rank: number })[] = []
  let best: Gen5TutorMove[] | null = null
  const ranks = new Set<number>()
  let top = -1
  for (let o = at; o >= 0 && o + 12 <= b.length && rows.length < 40; o += 12) {
    const [move, price, rank] = [b.readUInt32LE(o), b.readUInt32LE(o + 4), b.readUInt32LE(o + 8)]
    if (!move || move >= moves || !price || price > MAX_PRICE || rank >= 40 || ranks.has(rank)) break
    ranks.add(rank)
    rows.push({ move, price, rank, bit: rows.length })
    top = Math.max(top, rank)
    if (rows.length > 8 && top === rows.length - 1) best = [...rows].sort((a, c) => a.rank - c.rank).map((r) => ({ move: r.move, price: r.price, bit: r.bit }))
  }
  return best
}

/** Suite de paires de mots de 32 bits (objet, prix) aux objets tous différents et aux prix croissants. */
function pricedAt(b: Buffer, at: number, items: number): Gen5PricedItem[] {
  const out: Gen5PricedItem[] = []
  const seen = new Set<number>()
  for (let o = at; o >= 0 && o + 8 <= b.length; o += 8) {
    const [item, price] = [b.readUInt32LE(o), b.readUInt32LE(o + 4)]
    if (!item || item >= items || seen.has(item) || !price || price > MAX_PRICE || price < (out.at(-1)?.price ?? 0)) break
    seen.add(item)
    out.push({ item, price })
  }
  return out
}

type CodeTables = Pick<Gen5Shops, 'battlePoints' | 'tutors'> & { badgeList: number[] }

function tablesIn(b: Buffer, base: number, items: number, moves: number): CodeTables[] {
  const at = (o: number): number => (o >= 0 && o + 4 <= b.length ? b.readUInt32LE(o) - base : -1)
  const inside = (o: number): boolean => o >= 0 && o < b.length && o % 4 === 0
  const out: CodeTables[] = []
  for (let o = 0; o + TUTORS * 4 <= b.length; o += 4) {
    const starts = Array.from({ length: TUTORS }, (_, i) => at(o + i * 4))
    if (!starts.every(inside) || new Set(starts).size !== TUTORS) continue
    const tutors = starts.map((s) => tutorAt(b, s, moves))
    if (!tutors.every((t) => t !== null)) continue
    const badgeList = badgeListIn(b)
    const points = pointsIn(b, at, inside, items)
    if (badgeList && points) out.push({ tutors: tutors as Gen5TutorMove[][], battlePoints: points, badgeList })
  }
  return out
}

// Neuf octets : la liste à prendre pour 0 à 8 badges ; de la première à la dernière, sans en sauter.
function badgeListIn(b: Buffer): number[] | null {
  const found: number[][] = []
  for (let o = 0; o + BADGES <= b.length; o++) {
    if (b[o] !== 0 || b[o + 1] !== 1 || b[o + BADGES - 1] !== BADGE_LISTS - 1) continue
    const t = [...b.subarray(o, o + BADGES)]
    if (t.every((v, i) => !i || v === t[i - 1] || v === t[i - 1] + 1)) found.push(t)
  }
  return found.length === 1 ? found[0] : null
}

// Deux pointeurs qui se suivent, chacun vers une longue liste de prix : les objets, puis les CT.
function pointsIn(b: Buffer, at: (o: number) => number, inside: (o: number) => boolean, items: number): Gen5Shops['battlePoints'] | null {
  const found: Gen5Shops['battlePoints'][] = []
  for (let o = 0; o + 8 <= b.length; o += 4) {
    const [p, q] = [at(o), at(o + 4)]
    if (!inside(p) || !inside(q) || p === q) continue
    const lists = [pricedAt(b, p, items), pricedAt(b, q, items)] as Gen5Shops['battlePoints']
    if (lists.every((l) => l.length >= 10)) found.push(lists)
  }
  return found.length === 1 ? found[0] : null
}

const cache = new WeakMap<NdsRom, Gen5Shops>()

export function readGen5Shops(rom: NdsRom): Gen5Shops {
  let got = cache.get(rom)
  if (got) return got
  const lists = parseShopLists(rom.narc(LISTS), rom.narc(COUNTS)[0])
  const items = rom.narc(ITEM_DATA).length
  const moves = rom.narc(MOVE_DATA).length
  if (lists.some((l) => l.some((v) => !v || v >= items))) throw new Error('boutiques : objet inconnu')
  const hits: CodeTables[] = []
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...tablesIn(readOverlay(rom, i), overlayAddress(rom, i), items, moves))
  if (hits.length !== 1) throw new Error(`module des boutiques : ${hits.length} candidats au lieu d'un`)
  const { badgeList, battlePoints, tutors } = hits[0]
  got = { badge: badgeList.map((i) => lists[i]), lists: lists.slice(BADGE_LISTS, BADGE_LISTS + SHOPS), battlePoints, tutors }
  cache.set(rom, got)
  return got
}
