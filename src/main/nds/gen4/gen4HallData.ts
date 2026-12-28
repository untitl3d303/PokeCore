// Textes et barème du Hall de Combat (Platine et HeartGold), reconnus à leur forme.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const short = (s: string | undefined): boolean => !!s && s.trim().length > 0 && s.length < 24
// les phrases « Les Œufs, X... ne sont pas admis » commencent toutes pareil
const eggs = (b: string[], from: number): boolean => new Set(b.slice(from, from + 14).map((s) => s.slice(0, 4))).size === 1

export const isHallCounter = (b: string[]): boolean => b.length === 100 && b.slice(16, 21).every(short) && eggs(b, 40)
// HeartGold : une phrase de plus à la fin (jamais demandée) et OUI, NON vides ; {10f} = nom du type choisi
const isHallScene = (b: string[]): boolean => (b.length === 37 || b.length === 38) && b.slice(19, 23).every(short) && b[24].includes('{10f:')

// Points par tranche de dix (supposé ; repli si la table n'est pas trouvée dans le code)
const POINTS = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 6, 6, 8, 8, 10, 10, 12]
const PAIRS = [[1, 2], [2, 3], [4, 5], [5, 6], [7, 8], [8, 9], [10, 11], [12, 13], [14, 15], [16, 17]]

/** 18 cases de 4 classes, dans l'ordre de la grille : reconnue aux cases d'une seule classe et aux cases jumelles. */
export function findHallClasses(b: Buffer): number[][] | null {
  for (let o = 0; o + 144 <= b.length; o += 2) {
    const at = (row: number, k: number): number => b.readUInt16LE(o + row * 8 + k * 2)
    const same = (a: number, c: number): boolean => [0, 1, 2, 3].every((k) => at(a, k) === at(c, k))
    const single = (row: number): boolean => [1, 2, 3].every((k) => at(row, k) === at(row, 0))
    if (![9, 11, 14].every(single) || !same(8, 12) || !same(10, 13) || new Set([9, 11, 14].map((r) => at(r, 0))).size !== 3) continue
    const rows = Array.from({ length: 18 }, (_, r) => [0, 1, 2, 3].map((k) => at(r, k)))
    if (rows.every((r) => r.every((v) => v > 1 && v < 128))) return rows
  }
  return null
}

/** La table du jeu : 0, puis des paliers répétés ; deux tables ont cette forme (seul, à deux en ligne). */
export function findHallPoints(b: Buffer): number[] | null {
  let best: number[] | null = null
  for (let o = 0; o + 19 <= b.length; o++) {
    if (b[o] !== 0 || b[o + 1] === 0) continue
    const t = [...b.subarray(o, o + 19)]
    if (t[18] > 30 || t[18] <= t[1] || !t.every((v, k) => k === 0 || v >= t[k - 1]) || !PAIRS.every(([a, c]) => t[a] === t[c])) continue
    if (!best || t[1] < best[1]) best = t // le barème en solo est le plus bas
  }
  return best
}

export interface HallData {
  counter: string[]
  scene: string[]
  points: number[]
  classes: number[][] | null // classes de dresseurs de chaque case de la grille (quatre par case)
}

const cache = new WeakMap<NdsRom, HallData>()

export function readDsHall(rom: NdsRom): HallData {
  let got = cache.get(rom)
  if (got) return got
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const only = (what: string, keep: (b: string[]) => boolean): string[] => {
    const found = banks.filter(keep)
    if (found.length !== 1) throw new Error(`Hall de Combat : banque de texte introuvable (${what})`)
    return found[0]
  }
  let points: number[] | null = null
  let classes: number[][] | null = null
  for (let id = 0; id < overlayCount(rom) && !(points && classes); id++) {
    const code = readOverlay(rom, id)
    points ??= findHallPoints(code)
    classes ??= findHallClasses(code)
  }
  got = { counter: only('comptoir', isHallCounter), scene: only('salle', isHallScene).slice(0, 37), points: points ?? POINTS, classes }
  cache.set(rom, got)
  return got
}
