// Arcade de Combat (Platine et HeartGold) : phrases et tables de la roulette, reconnues à leur forme dans la ROM.
import type { ArcadeTables } from '../../../shared/sinnohArcade'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const short = (s: string | undefined): boolean => !!s && s.trim().length > 0 && s.length < 24

// comptoir : les phrases « Les Œufs, X... ne sont pas admis » se suivent, les entrées du menu sont courtes
export const isArcadeCounter = (b: string[]): boolean => b.length === 56 && new Set(b.slice(10, 24).map((s) => s.slice(0, 4))).size === 1 && [38, 39, 41, 42].every((i) => short(b[i]))
const isArcadeScene = (b: string[]): boolean => b.length === 81 && b.slice(72, 76).every(short) && b[20].includes('{135:') && b[23].includes('{103:')

export interface ArcadeData extends ArcadeTables {
  counter: string[] // comptoir (56 phrases)
  scene: string[] // salle de combat (81 phrases)
}

const u16s = (...v: number[]): Buffer => Buffer.from(Uint16Array.from(v).buffer)
// premières et dernières baies : numéros d'objets du jeu
const BERRIES = u16s(149, 150, 151, 152, 153, 156, 158, 157)
const RARE = u16s(156, 158, 157, 201)

function overlays(rom: NdsRom): Buffer[] {
  return Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i))
}

/** Première position où la forme est là. */
function find(b: Buffer, length: number, keep: (o: number) => boolean): number {
  for (let o = 0; o + length <= b.length; o++) if (keep(o)) return o
  return -1
}

const falling = (v: number[]): boolean => v.every((x, i) => i === 0 || x < v[i - 1])
const rising = (v: number[]): boolean => v.every((x, i) => i === 0 || x > v[i - 1])

function roulette(all: Buffer[]): Pick<ArcadeTables, 'weights' | 'thresholds' | 'byRound' | 'byBattle' | 'speeds'> | null {
  for (const b of all) {
    const row = (o: number, r: number): number[] => [...b.subarray(o + r * 4, o + r * 4 + 4)]
    // poids : cinq rangées de quatre parts, chacune faisant cent
    const w = find(b, 20, (o) => [0, 1, 2, 3, 4].every((r) => row(o, r).every((v) => v > 0) && row(o, r).reduce((a, c) => a + c, 0) === 100) && new Set([0, 1, 2, 3, 4].map((r) => row(o, r).join())).size === 5)
    if (w < 0) continue
    // par série : les neuf événements de l'adversaire et les neuf du joueur ont les mêmes drapeaux
    const a = find(b, 32, (o) => {
      for (let i = 0; i < 32; i++) if (b[o + i] === 0 || b[o + i] > 127) return false
      for (let i = 0; i < 9; i++) if (b[o + i] !== b[o + i + 9]) return false
      return new Set(b.subarray(o, o + 32)).size > 5
    })
    // seuils décroissants, puis les sept lignes par combat (les quatre premières pareilles)
    const t = find(b, 11, (o) => falling([...b.subarray(o, o + 4)]) && b[o + 3] > 0 && b[o + 4] === b[o + 5] && b[o + 5] === b[o + 6] && b[o + 6] === b[o + 7] && b[o + 4] === 63 && b[o + 9] === b[o + 10])
    // vitesses du curseur : (tours par case, 0), décroissantes jusqu'à 0
    const s = find(b, 16, (o) => falling([0, 2, 4, 6, 8, 10, 12, 14].map((k) => b[o + k])) && b[o + 14] === 0 && [1, 3, 5, 7, 9, 11, 13, 15].every((k) => b[o + k] === 0))
    if (a < 0 || t < 0 || s < 0) continue
    return {
      weights: [0, 1, 2, 3, 4].map((r) => row(w, r)),
      thresholds: [...b.subarray(t, t + 4)],
      byRound: [...b.subarray(a, a + 32)],
      byBattle: [...b.subarray(t + 4, t + 11)],
      speeds: [0, 2, 4, 6, 8, 10, 12, 14].map((k) => b[s + k])
    }
  }
  return null
}

function prizes(all: Buffer[]): Pick<ArcadeTables, 'berries' | 'items' | 'status' | 'fainted' | 'turns' | 'points'> | null {
  for (const b of all) {
    const at = b.indexOf(BERRIES)
    const rare = b.indexOf(RARE)
    if (at < 32 || rare < 0) continue
    const list = (o: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt16LE(o + i * 2))
    // après les dix baies rares : objets (11, 11 de fin de série, 13 du milieu), puis les vingt baies du milieu
    const one = rare + 20
    const items = [list(one, 11), list(one + 44, 13), list(one + 22, 11)]
    const berries = [list(at, 8), list(one + 70, 20), list(rare, 10)]
    if (!items.flat().every((v) => v >= 135 && v <= 327) || !berries.flat().every((v) => v >= 149 && v <= 212)) continue
    const bytes = (o: number, n: number): number[] => [...b.subarray(o, o + n)]
    const turns = bytes(at - 10, 10)
    const limits = [0, 2, 4, 6, 8].map((k) => turns[k])
    const scores = [1, 3, 5, 7, 9].map((k) => turns[k])
    const fainted = bytes(at - 32, 5)
    const status = bytes(at - 24, 5)
    if (!rising(limits) || !falling(scores) || status[0] <= fainted[0] || fainted[4] !== 0) continue
    // points par série : 0, quatre fois la même valeur, puis des paliers ; le plus petit des barèmes de cette forme
    const found: number[][] = []
    for (let o = 0; o + 9 <= b.length; o++) {
      const t = bytes(o, 9)
      if (t[0] === 0 && t[1] > 0 && t[1] === t[2] && t[2] === t[3] && t[3] === t[4] && t[5] > t[4] && t[6] === t[5] && t[7] > t[6] && t[8] > t[7] && t[8] <= 20) found.push(t)
    }
    const [points] = found.sort((x, y) => x[1] - y[1])
    if (!points) continue
    return { berries, items, status, fainted, turns: limits.map((l, i) => [l, scores[i]] as [number, number]), points }
  }
  return null
}

const cache = new WeakMap<NdsRom, ArcadeData>()

export function readDsArcade(rom: NdsRom): ArcadeData {
  let got = cache.get(rom)
  if (got) return got
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const only = (what: string, keep: (b: string[]) => boolean): string[] => {
    const found = banks.filter(keep)
    if (found.length !== 1) throw new Error(`Arcade de Combat : banque de texte introuvable (${what})`)
    return found[0]
  }
  const all = overlays(rom)
  const wheel = roulette(all)
  const gifts = prizes(all)
  if (!wheel || !gifts) throw new Error('Arcade de Combat : tables introuvables')
  got = { counter: only('comptoir', isArcadeCounter), scene: only('salle', isArcadeScene), ...wheel, ...gifts }
  cache.set(rom, got)
  return got
}
