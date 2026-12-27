// Métro de Combat (ROM Blanc 2) : dresseurs, lots, tranches de chaque série, chefs, PCo, règlements, quais.
// a/2/1/2 : un dresseur par fichier (n + 1) [classe, nombre, lots...] ; a/2/1/1 : lots de 16 octets.
// Les autres tables sont dans le code du jeu : trouvées par leur forme, jamais à une adresse écrite.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { lzDecompress } from '../lz'
import { readGen5Text } from './gen5Text'
import { gen5Rule, type PwtRule } from './unysPwtData'

const [TRAINERS, SETS, RULES] = ['a/2/1/2', 'a/2/1/1', 'a/1/0/6']
const SET_SIZE = 16
const RULE_SIZE = 188
const LINES_PER_TRAINER = 3
const MODES = 9
const LOOK_PAIRS = 40
const LOOKS_MISSING = 6
const CLASSES = 236

export interface SubwayTrainer { cls: number; sets: number[] }
/** Tranches [premier, dernier] dresseur, par série. */
export interface SubwayRanges { normal: number[][]; normalLast: number[][]; super: number[][]; superLast: number[][]; superTop: number[] }
export interface SubwayData {
  trainers: SubwayTrainer[]
  setCount: number
  set: (file: number) => Buffer
  ranges: SubwayRanges
  points: number[][] // 7 lignes de 10 : PCo d'une série de sept, par sorte de train et séries déjà faites
  looks: Map<number, number> // classe -> personnage montré dans la rame
  zones: number[] // zone du quai de chacune des neuf façons de jouer
  rules: PwtRule[] // Simple, Duo, Multi
  ruleFirst: number
  banks: { names: number; lines: number }
}

const u16s = (b: Buffer, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt16LE(o + i * 2))

/** Lignes de PCo : trois gains égaux pour un train ordinaire, gains croissants pour un Super, et la dernière égale. */
export function findSubwayPoints(b: Buffer): number[][] | null {
  next: for (let o = 0; o + 70 <= b.length; o += 1) {
    const row = (r: number): number[] => [...b.subarray(o + r * 10, o + r * 10 + 10)]
    for (const r of [0, 2, 4]) if (!row(r).every((v, i) => (i < 3 ? v > 0 && v === b[o] : v === 0))) continue next
    for (const r of [1, 3, 5]) if (!row(r).every((v, i, a) => v > 0 && v <= 30 && (!i || v >= a[i - 1])) || row(r)[9] <= row(r)[0]) continue next
    if (!row(6).every((v) => v > 0 && v === b[o + 60])) continue
    return Array.from({ length: 7 }, (_, r) => row(r))
  }
  return null
}

/** Suites de `n` tranches de dresseurs : croissantes, `joined` si elles se raccordent. */
function findRanges(b: Buffer, n: number, test: (r: number[][]) => boolean): number[][] | null {
  for (let o = 0; o + n * 4 <= b.length; o += 2) {
    const v = u16s(b, o, n * 2)
    const r = Array.from({ length: n }, (_, i) => [v[i * 2], v[i * 2 + 1]])
    if (r.every(([from, to], i) => from < to && to < 300 && (!i || from > r[i - 1][0])) && test(r)) return r
  }
  return null
}
const even = (r: number[][]): boolean => r.every(([a, z]) => (z - a + 1) % 10 === 0 && a % 10 === 0)
const joined = (r: number[][]): boolean => r.every(([a], i) => !i || a === r[i - 1][1] + 1)
const overlap = (r: number[][]): boolean => r.every(([a, z], i) => !i || (a <= r[i - 1][1] && z > r[i - 1][1]))

export function findSubwayRanges(b: Buffer): SubwayRanges | null {
  const normal = findRanges(b, 3, (r) => even(r) && r[0][0] === 0 && overlap(r))
  const sup = findRanges(b, 4, (r) => even(r) && r[0][0] > 0 && overlap(r))
  if (!normal || !sup) return null
  const normalLast = findRanges(b, 2, (r) => even(r) && joined(r) && r[0][0] === normal[0][1] + 1)
  const superLast = findRanges(b, 4, (r) => even(r) && joined(r) && r[0][0] >= sup[0][0])
  if (!normalLast || !superLast) return null
  for (let o = 0; o + 4 <= b.length; o += 2) {
    const [from, to] = u16s(b, o, 2)
    // la dernière tranche : de l'avant-dernière des rames de tête jusqu'au dernier dresseur ordinaire
    if (from === superLast[2][0] && to === 299) return { normal, normalLast, super: sup, superLast, superTop: [from, to] }
  }
  return null
}

/** Couples [classe, personnage] qui se suivent, classes toutes différentes : la suite qui couvre le mieux le métro. */
export function findSubwayLooks(b: Buffer, classes: ReadonlySet<number>): Map<number, number> | null {
  for (let o = 0; o + LOOK_PAIRS * 4 <= b.length; o += 2) {
    const map = new Map<number, number>()
    for (let at = o; at + 4 <= b.length; at += 4) {
      const [cls, look] = u16s(b, at, 2)
      if (!cls || cls >= CLASSES || !look || look >= 600 || map.has(cls)) break
      map.set(cls, look)
    }
    if (map.size >= LOOK_PAIRS && [...classes].filter((c) => map.has(c)).length >= classes.size - LOOKS_MISSING) return map
  }
  return null
}

/** Les neuf quais : zones voisines, le simple en premier, chaque Super juste après son train. */
export function findSubwayZones(b: Buffer): number[] | null {
  for (let o = 0; o + MODES * 4 <= b.length; o += 4) {
    const a = b.readUInt32LE(o)
    if (a < 1 || a > 615) continue
    const want = [0, 2, 4, 4, 6, 1, 3, 5, 5]
    if (want.every((d, i) => b.readUInt32LE(o + i * 4) === a + d)) return want.map((d) => a + d)
  }
  return null
}

const cache = new WeakMap<NdsRom, SubwayData | null>()

function read(rom: NdsRom): SubwayData | null {
  const trainerFiles = rom.narc(TRAINERS)
  const sets = rom.narc(SETS)
  const rules = rom.narc(RULES)
  const texts = rom.narc('a/0/0/2')
  if (!trainerFiles || !sets || !rules || !texts) return null
  const trainers = trainerFiles.slice(1).map((f): SubwayTrainer => {
    const whole = (x: Buffer): boolean => x.length >= 4 && x.length >= 4 + x.readUInt16LE(2) * 2 && x.readUInt16LE(2) < 200
    const b = !whole(f) && (f[0] === 0x10 || f[0] === 0x11) ? lzDecompress(f) : f
    return b.length < 4 ? { cls: 0, sets: [] } : { cls: b.readUInt16LE(0), sets: u16s(b, 4, Math.min(b.readUInt16LE(2), (b.length - 4) >> 1)) }
  })
  const modules = [readArm9(rom), ...Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i))]
  const first = <T>(find: (b: Buffer) => T | null): T | null => {
    for (const m of modules) {
      const got = find(m)
      if (got) return got
    }
    return null
  }
  const classes = new Set(trainers.map((t) => t.cls).filter((c) => c > 0))
  const points = first(findSubwayPoints)
  const ranges = first(findSubwayRanges)
  const looks = first((b) => findSubwayLooks(b, classes))
  const zones = first(findSubwayZones)
  const ruleFirst = rules.findIndex((_, i) => [3, 4, 2].every((n, k) => rules[i + k]?.length === RULE_SIZE && rules[i + k][2] === n && rules[i + k][3] === n && rules[i + k][4] === 50))
  const counts = texts.map((f) => readGen5Text(f).length)
  const lines = counts.indexOf(trainers.length * LINES_PER_TRAINER)
  // les noms des dresseurs : une ligne chacun, juste avant leurs phrases dans le jeu (le premier qui a ce compte)
  const names = counts.indexOf(trainers.length)
  if (!points || !ranges || !looks || !zones || ruleFirst < 0 || lines < 0 || names < 0) return null
  return {
    trainers, setCount: sets.length, ranges, points, looks, zones, ruleFirst,
    rules: [0, 1, 2].map((i) => gen5Rule(rules[ruleFirst + i])),
    banks: { names, lines },
    set: (file) => sets[file]?.subarray(0, SET_SIZE)
  }
}

export function readUnysSubway(rom: NdsRom): SubwayData | null {
  let got = cache.get(rom)
  if (got === undefined) cache.set(rom, (got = read(rom)))
  return got
}
