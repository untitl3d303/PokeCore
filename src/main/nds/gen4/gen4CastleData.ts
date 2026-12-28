// Castel de Combat (Platine et HeartGold) : phrases, prix, listes d'objets et barème, reconnus à leur forme dans la ROM.
import type { CastleTables } from '../../../shared/sinnohCastle'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const short = (s: string | undefined): boolean => !!s && s.trim().length > 0 && s.length < 24
const has = (s: string | undefined, tag: string): boolean => !!s && s.includes(`{${tag}:`)

export const isCastleCounter = (b: string[]): boolean => b.length === 53 && new Set(b.slice(10, 24).map((s) => s.slice(0, 4))).size === 1 && [38, 39, 40, 41, 42].every((i) => short(b[i]))
const isCastleScene = (b: string[]): boolean => b.length === 58 && [45, 46, 47, 48, 49, 50, 51, 52].every((i) => short(b[i])) && has(b[25], '134') && has(b[39], '133')
const isSelf = (b: string[]): boolean => (b.length === 93 || b.length === 108) && [19, 20, 21, 22].every((i) => short(b[i])) && has(b[34], '100') && has(b[55], '133')
const isFoe = (b: string[]): boolean => (b.length === 81 || b.length === 96) && [8, 9, 10, 22, 23, 33, 34].every((i) => short(b[i])) && has(b[20], '100') && has(b[25], '133')

export interface CastleData extends CastleTables {
  counter: string[] // comptoir (53 phrases)
  scene: string[] // salle (58 phrases)
  self: string[] // écran de sa propre équipe
  foe: string[] // écran de l'équipe adverse
}

const words = (b: Buffer, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt16LE(o + i * 2))
const within = (v: number[], min: number, max: number): boolean => v.every((x) => x >= min && x <= max)

/** Première position (paire) qui a la forme demandée, avec ce qu'on y lit. */
function scan<T>(b: Buffer, size: number, read: (o: number) => T | null): T | null {
  for (let o = 0; o + size <= b.length; o += 2) {
    const v = read(o)
    if (v) return v
  }
  return null
}

function shop(b: Buffer): Omit<CastleTables, 'points'> | null {
  // trois rangs : nombre d'objets puis de baies proposés (les deux premiers rangs pareils, le dernier entier)
  const ranks = (n: number) =>
    scan(b, 6, (o) => {
      const v = words(b, o, 3)
      return v[0] === v[1] && v[0] > 0 && v[0] < n && v[2] === n ? { at: o, v } : null
    })
  const itemRanks = ranks(27)
  const berryRanks = ranks(32)
  if (!itemRanks || !berryRanks) return null
  const items = scan(b, 108, (o) => {
    const ids = words(b, o, 27)
    const prices = words(b, o + 54, 27)
    return within(ids, 135, 327) && new Set(ids).size === 27 && within(prices, 1, 50) ? { ids, prices } : null
  })
  const berries = scan(b, 128, (o) => {
    const ids = words(b, o, 32)
    const prices = words(b, o + 64, 32)
    return within(ids, 149, 212) && new Set(ids).size === 32 && within(prices, 1, 20) ? { ids, prices } : null
  })
  // soins : PV, PP (moins cher), les deux (plus cher), rangés à côté des rangs des baies
  const heal = [-6, 6].map((d) => words(b, Math.max(0, berryRanks.at + d), 3)).find((v) => within(v, 1, 50) && v[1] < v[0] && v[2] > v[0])
  // montée de rang : trois lignes (soins, objets, renseignements) commençant par zéro
  const rankCosts = scan(b, 18, (o) => {
    const v = words(b, o, 9)
    return [0, 3, 6].every((i) => v[i] === 0 && within([v[i + 1], v[i + 2]], 10, 500)) ? [v.slice(0, 3), v.slice(3, 6), v.slice(6)] : null
  })
  if (!items || !berries || !heal || !rankCosts) return null
  return { items: items.ids, itemPrices: items.prices, berries: berries.ids, berryPrices: berries.prices, itemsByRank: itemRanks.v, berriesByRank: berryRanks.v, heal, rankCosts }
}

/** Points de combat par série : 0 puis quatre paliers répétés deux fois. */
function prizes(b: Buffer): number[] | null {
  for (let o = 0; o + 9 <= b.length; o++) {
    const t = [...b.subarray(o, o + 9)]
    if (t[0] === 0 && t[1] > 0 && [1, 3, 5, 7].every((i) => t[i] === t[i + 1]) && t[3] > t[1] && t[5] > t[3] && t[7] > t[5] && t[8] <= 20) return t
  }
  return null
}

const cache = new WeakMap<NdsRom, CastleData>()

export function readDsCastle(rom: NdsRom): CastleData {
  let got = cache.get(rom)
  if (got) return got
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const only = (what: string, keep: (b: string[]) => boolean): string[] => {
    const found = banks.filter(keep)
    if (found.length !== 1) throw new Error(`Castel de Combat : banque de texte introuvable (${what} : ${found.length})`)
    return found[0]
  }
  let goods: ReturnType<typeof shop> = null
  let points: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !(goods && points); i++) {
    const b = readOverlay(rom, i)
    goods ??= shop(b)
    points ??= prizes(b)
  }
  if (!goods || !points) throw new Error(`Castel de Combat : tables introuvables (${goods ? 'barème' : 'prix'})`)
  got = { counter: only('comptoir', isCastleCounter), scene: only('salle', isCastleScene), self: only('équipe', isSelf), foe: only('adversaire', isFoe), ...goods, points }
  cache.set(rom, got)
  return got
}
