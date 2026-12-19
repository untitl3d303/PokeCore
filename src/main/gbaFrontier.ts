// Zone de Combat d'Émeraude (Tour de Combat) lue dans la ROM, rien en dur :
// - dresseurs (300 fiches de 52 octets, comme celles de la tente) puis monstres (882 fiches de 16 octets) : on cherche le bloc
//   de 300 fiches valides qui est suivi de 882 fiches de monstres valides (objets tenus : table de la tente) ;
// - tranches de dresseurs par série : 8 couples (début, fin) croissants, suivis des 8 couples « difficiles » ;
// - Points de Combat : lignes de 28 octets [installation 7][mode 4] ; séries d'apparition des maîtres : 7 lignes de 4 octets ;
// - équipes des maîtres : fiches de 20 octets {espèce, objet, IV, nature, PE, attaques}, la Tour en premier ;
// - image du maître en salle de combat : 7 couples (image, femme ? 1 : 0).
import { nationalOf } from '@shared/dexOrder'
import type { TentData, TentMon, TentTrainer } from '@shared/battleTent'
import { FACILITIES, FACILITY_CLASS_ANABEL, type BrainMon, type FrontierData } from '@shared/frontier'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { findEasyChatTable } from './gbaEasyChat'
import { MON_SIZE, TRAINER_SIZE, readMon, readTrainer, tentHeldTable } from './gbaBattleTent'
import { extractTrainers } from './gbaTrainers'

export const FRONTIER_TRAINERS = 300
export const FRONTIER_MONS = 882
const BRAIN_SIZE = 20
const STREAK_ROW = 4

export function find(rom: Uint8Array, pat: number[], from = 0, step = 1): number {
  const n = pat.length
  for (let p = from; p + n <= rom.length; p += step) {
    let i = 0
    while (i < n && rom[p + i] === pat[i]) i++
    if (i === n) return p
  }
  return -1
}

// 300 fiches de dresseurs valides qui précèdent 882 fiches de monstres valides.
export function findBlocks(r: Reader, held: number[], order: number[] | null, ec: number | null): { trainers: TentTrainer[]; mons: TentMon[] } | null {
  const rom = r.rom
  const monsAfter = FRONTIER_TRAINERS * TRAINER_SIZE
  for (let p = 0; p + monsAfter + FRONTIER_MONS * MON_SIZE < rom.length; p += 4) {
    if (rom[p] >= 82 || rom[p + 1] !== 0 || rom[p + 2] !== 0 || rom[p + 3] !== 0 || !r.isPtr(r.u32(p + 48))) continue
    if (!readTrainer(r, p, null, order, FRONTIER_MONS)) continue
    const m0 = readMon(r, p + monsAfter, held, order)
    if (!m0) continue
    const trainers: TentTrainer[] = []
    for (let i = 0; i < FRONTIER_TRAINERS; i++) {
      const t = readTrainer(r, p + i * TRAINER_SIZE, ec, order, FRONTIER_MONS)
      if (!t) break
      trainers.push(t)
    }
    if (trainers.length !== FRONTIER_TRAINERS) continue
    const mons: TentMon[] = []
    for (let i = 0; i < FRONTIER_MONS; i++) {
      const m = readMon(r, p + monsAfter + i * MON_SIZE, held, order)
      if (!m) break
      mons.push(m)
    }
    if (mons.length === FRONTIER_MONS) return { trainers, mons }
  }
  return null
}

// 16 entiers de 16 bits : 8 couples croissants (début <= fin < 300), l'indice de départ (0) du premier et les tranches suivantes se chevauchent.
export function findRanges(r: Reader): { ranges: number[][]; hard: number[][] } | null {
  const rom = r.rom
  for (let p = 0; p + 64 < rom.length; p += 2) {
    const v = Array.from({ length: 32 }, (_, i) => r.u16(p + i * 2))
    if (v[0] !== 0 || v.some((x) => x >= FRONTIER_TRAINERS)) continue
    const pairs = Array.from({ length: 16 }, (_, i) => [v[i * 2], v[i * 2 + 1]])
    if (!pairs.every((x) => x[0] < x[1]) || !pairs.slice(1, 8).every((x, i) => x[0] > pairs[i][0] && x[1] > pairs[i][1])) continue
    if (!pairs.slice(9, 15).every((x, i) => x[0] > pairs[8 + i][0] && x[1] > pairs[8 + i][1])) continue
    if (pairs[7][1] !== FRONTIER_TRAINERS - 1 || pairs[15][1] !== FRONTIER_TRAINERS - 1) continue
    return { ranges: pairs.slice(0, 8), hard: pairs.slice(8) }
  }
  return null
}

// Lignes de 28 octets [7][4] qui ne baissent jamais, de 1 à 15 (Points de Combat), en partant de la ligne « 1, 2, 3, 3, 1, 1... ».
export function findPoints(r: Reader): number[] | null {
  const first = [1, 2, 3, 3, 1, 1, 0, 0, 4, 5, 0, 0, 1, 0, 0, 0, 3, 4, 0, 0, 1, 0, 0, 0, 5, 0, 0, 0]
  const at = find(r.rom, first)
  if (at < 0) return null
  const out: number[] = []
  for (let row = 0; row < 64; row++) {
    const cur = Array.from(r.rom.subarray(at + row * 28, at + row * 28 + 28))
    const prev = out.slice(-28)
    if (cur.some((x) => x > 15) || (prev.length && cur.some((x, i) => x < prev[i] && !(row > 0 && x === 0)))) break
    out.push(...cur)
  }
  return out.length >= 28 * 8 ? out : null
}

export function findBrainMons(r: Reader, order: number[] | null): BrainMon[][] | null {
  const rom = r.rom
  const one = (o: number): BrainMon | null => {
    const species = nationalOf(order, r.u16(o))
    const item = r.u16(o + 2)
    const moves = [0, 1, 2, 3].map((k) => r.u16(o + 12 + k * 2)).filter((m) => m > 0)
    const evs = Array.from(rom.subarray(o + 6, o + 12))
    if (species < 1 || item > 376 || r.u8(o + 4) < 20 || r.u8(o + 4) > 31 || r.u8(o + 5) > 24 || moves.length === 0 || moves.some((m) => m > 354)) return null
    if (evs.reduce((a, b) => a + b, 0) > 510) return null
    return { species, item, iv: r.u8(o + 4), nature: r.u8(o + 5), evs, moves }
  }
  for (let p = 0; p + 6 * BRAIN_SIZE < rom.length; p += 2) {
    const a = one(p)
    if (!a || !one(p + BRAIN_SIZE) || !one(p + 5 * BRAIN_SIZE)) continue
    const list = Array.from({ length: 6 }, (_, i) => one(p + i * BRAIN_SIZE))
    if (list.every((x): x is BrainMon => x !== null)) return [list.slice(0, 3), list.slice(3, 6)]
  }
  return null
}

// Image des maîtres en salle : 7 couples (image, drapeau 1/0/0/1/0/1/0 = femme ?), images toutes différentes ; les six premières se suivent
// (personnages voisins dans la table des images).
export function findBrainGfx(r: Reader): number | null {
  const flags = [1, 0, 0, 1, 0, 1, 0]
  const rom = r.rom
  for (let p = 0; p + 14 < rom.length; p += 2) {
    const ids = flags.map((_, i) => rom[p + i * 2])
    if (!flags.every((f, i) => rom[p + i * 2 + 1] === f) || ids.some((x) => x === 0 || x >= 240) || new Set(ids).size !== 7 || Math.max(...ids.slice(0, 6)) - Math.min(...ids.slice(0, 6)) > 8) continue
    return ids[0]
  }
  return null
}

export function extractFrontier(r: Reader, tent: TentData): FrontierData | null {
  const held = tentHeldTable(r)
  const order = findDexOrder(r)
  const ec = findEasyChatTable(r)
  if (!held) return null
  const blocks = findBlocks(r, held, order, ec)
  const ranges = findRanges(r)
  const bp = findPoints(r)
  const streakAt = find(r.rom, [35, 70, 35, 1, 4, 9, 5, 0, 21, 42, 21, 1, 28, 56, 28, 1, 21, 42, 21, 1, 28, 140, 56, 1, 21, 70, 35, 0])
  const brainMons = findBrainMons(r, order)
  const brainGfx = findBrainGfx(r)
  const cls = tent.trainerClass[FACILITY_CLASS_ANABEL]
  const pic = tent.trainerPic[FACILITY_CLASS_ANABEL]
  const raw = extractTrainers(r)?.find((t) => t.cls === cls && t.pic === pic)
  if (!blocks || !ranges || !bp || streakAt < 0 || !brainMons || brainGfx === null || cls === undefined || pic === undefined || !raw) return null
  const streaks = Array.from({ length: FACILITIES }, (_, i) => Array.from(r.rom.subarray(streakAt + i * STREAK_ROW, streakAt + (i + 1) * STREAK_ROW)))
  return { ...blocks, ranges: ranges.ranges, hardRanges: ranges.hard, bp, streaks, brainMons, brainGfx, brain: { cls, pic, name: raw.name } }
}

