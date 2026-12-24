// Données des concours de Platine lues dans la ROM : adversaires, juges, habillage, effets des capacités,
// table de l'IA, musiques de danse, textes. Chaque table se reconnaît à sa forme.
import type { ContestJudge, ContestOpponent, Placed } from '../../../shared/sinnohContest'
import type { AiRule } from '../../../shared/sinnohContestAi'
import type { DanceSong } from '../../../shared/sinnohContestDance'
import { blzDecompress, readArm9 } from '../ndsIcons'
import { unpacked, type NdsRom } from '../ndsRom'
import { findContestShop, findFashionBanks, type AccessoryTrade } from './gen4ContestShop'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export const CONTEST_EFFECTS = 24
const AI_RULES = 165

export interface Gen4Contest {
  opponents: ContestOpponent[]
  judges: ContestJudge[]
  outfits: { items: Placed[]; backdrop: number }[]
  themeValues: number[][] // [thème][accessoire]
  effects: { points: number; text: string; help: string }[] // points : 10 = un cœur ; text : deux lignes ; help : phrase entière
  move: (n: number) => { effect: number; type: number }
  ai: AiRule[]
  songs: DanceSong[]
  songOf: (rank: number, type: number) => { song: number; layout: number } // layout 0 : 16 temps, 1 : 12 temps
  shop: AccessoryTrade[]
  names: { accessories: string[]; backdrops: string[]; themes: string[]; judges: string[]; opponents: string[] }
}

/** Overlay du processeur principal, décompressé s'il l'est. */
export function readOverlay(rom: NdsRom, id: number): Buffer {
  const h = rom.read(0, 0x200)
  const t = rom.read(h.readUInt32LE(0x50) + id * 32, 32)
  const at = rom.read(h.readUInt32LE(0x48) + t.readUInt32LE(24) * 8, 8)
  const b = rom.read(at.readUInt32LE(0), at.readUInt32LE(4) - at.readUInt32LE(0))
  return t.readUInt32LE(28) >>> 24 & 1 ? blzDecompress(b) : b
}

const scan = (a: Buffer, size: number, ok: (o: number) => boolean): number => {
  for (let o = 0; o + size <= a.length; o += 4) if (ok(o)) return o
  return -1
}

// 24 fiches de 26 octets : la première vide, puis deux textes à la file (0-1, 2-3...) et des points ronds.
function findEffects(a: Buffer): number[] {
  const ok = (o: number): boolean => {
    for (let i = 1; i < CONTEST_EFFECTS; i++) {
      const at = o + i * 26
      if (a.readUInt16LE(at) !== (i - 1) * 2 || a.readUInt16LE(at + 2) !== i * 2 - 1 || a[at + 4] > 30 || a[at + 4] % 10) return false
    }
    return a.subarray(o, o + 26).every((v) => !v)
  }
  for (let o = 0; o + CONTEST_EFFECTS * 26 <= a.length; o += 2) if (ok(o)) return Array.from({ length: CONTEST_EFFECTS }, (_, i) => a[o + i * 26 + 4])
  throw new Error('table des effets de concours introuvable')
}

// 165 règles de 12 octets : tour (1 à 4, croissant au début), condition (1 à 28), cible, mode, quatre notes.
function findAi(a: Buffer): AiRule[] {
  const rule = (o: number): boolean => a[o] >= 1 && a[o] <= 4 && a[o + 1] >= 1 && a[o + 1] <= 28 && a[o + 3] <= 3 && [4, 6, 8, 10].every((k) => Math.abs(a.readInt16LE(o + k)) <= 1000)
  const o = scan(a, AI_RULES * 12, (s) => a[s] === 1 && Array.from({ length: AI_RULES }, (_, i) => s + i * 12).every(rule))
  if (o < 0) throw new Error("table de l'IA des concours introuvable")
  return Array.from({ length: AI_RULES }, (_, i) => {
    const at = o + i * 12
    return { turn: a[at], cond: a[at + 1], target: a[at + 2], mode: a[at + 3], score: [0, 1, 2, 3].map((k) => a.readInt16LE(at + 4 + k * 2)) }
  })
}

// 7 fiches de 12 octets : morceau, tempo, 2, pas par danseur, marges (temps), quatre seuils croissants.
function findSongs(a: Buffer): DanceSong[] {
  const ok = (o: number): boolean => {
    const bpm = a.readUInt16LE(o + 2)
    return a.readUInt16LE(o) > 1000 && bpm >= 60 && bpm <= 180 && a[o + 4] === 2 && [5, 6, 7].every((k) => a[o + k] >= 3 && a[o + k] <= 4) &&
      a[o + 8] >= 1 && a[o + 8] <= a[o + 9] && a[o + 9] <= a[o + 10] && a[o + 10] <= a[o + 11] && a[o + 11] <= 5
  }
  const o = scan(a, 84, (s) => Array.from({ length: 7 }, (_, i) => s + i * 12).every(ok))
  if (o < 0) throw new Error('musiques de danse introuvables')
  return Array.from({ length: 7 }, (_, i) => {
    const at = o + i * 12
    return { seq: a.readUInt16LE(at), bpm: a.readUInt16LE(at + 2), steps: a[at + 5], windows: [a[at + 8], a[at + 9], a[at + 10], a[at + 11]] }
  })
}

// 4 rangs x 5 catégories de couples (musique, découpage) : rang 0 nul, rang 1 tout (1, 0), rangs 2 et 3 identiques.
function findSongMap(a: Buffer): number[] {
  const u = (o: number, i: number): number => a.readUInt32LE(o + i * 4)
  const o = scan(a, 160, (s) => {
    for (let i = 0; i < 40; i++) if (i < 10 ? u(s, i) !== 0 : i < 20 ? u(s, i) !== (i % 2 ? 0 : 1) : u(s, i) > (i % 2 ? 1 : 6)) return false
    for (let i = 20; i < 30; i++) if (u(s, i) !== u(s, i + 10)) return false
    return u(s, 20) === 2
  })
  if (o < 0) throw new Error('choix des musiques de danse introuvable')
  return Array.from({ length: 40 }, (_, i) => u(o, i))
}

function findNames(banks: string[][]): Gen4Contest['names'] & { effects: string[] } {
  const short = (t: string[], max: number): boolean => t.every((s) => s.length <= max && !/[\n\r\f]/.test(s))
  const fashion = findFashionBanks(banks)
  const judges = banks.find((t) => t.length === 12 && short(t, 12) && [0, 1, 2].every((i) => t[i] && t[i] === t[i + 3] && t[i] === t[i + 6]))
  const opponents = banks.find((t) => t.length === 192 && short(t, 12))
  const effects = banks.find((t) => t.length === 69 && short(t.slice(0, 46), 30) && !short(t.slice(46), 30))
  const dress = banks.find((t) => t.length === 49 && /: $/.test(t[6] ?? ''))
  if (fashion.backdrops < 0 || !judges || !opponents || !effects || !dress) throw new Error('textes des concours introuvables')
  return { accessories: banks[fashion.accessories], backdrops: banks[fashion.backdrops], themes: dress.slice(7, 19), judges, opponents, effects }
}

const cache = new WeakMap<NdsRom, Gen4Contest>()

export function readGen4Contest(rom: NdsRom): Gen4Contest {
  const known = cache.get(rom)
  if (known) return known
  const d = rom.narc('contest/data/contest_data.narc').map(unpacked)
  const rows = <T>(b: Buffer, size: number, f: (r: Buffer) => T): T[] => Array.from({ length: Math.floor(b.length / size) }, (_, i) => f(b.subarray(i * size, (i + 1) * size)))
  const opponents = rows(d[0], 48, (r): ContestOpponent => {
    const f = r.readUInt16LE(32)
    return {
      gfx: r.readUInt16LE(8), moves: [0, 1, 2, 3].map((i) => r.readUInt16LE(12 + i * 2)),
      species: r.readUInt16LE(20), nickname: r.readUInt16LE(22), trainer: r.readUInt16LE(24),
      cond: { cool: r[26], beauty: r[27], cute: r[28], smart: r[29], tough: r[30], sheen: r[31] },
      rank: f & 7, types: [0, 1, 2, 3, 4].map((i) => !!(f >> (3 + i) & 1)),
      only: f >> 8 & 1 ? 'visual-dance-acting' : f >> 9 & 1 ? 'practice' : null,
      story: f >> 10 & 3, gender: f >> 12 & 3, skill: f >> 14 & 3,
      outfits: [...r.subarray(34, 46)], fame: r[46]
    }
  })
  const judges = rows(d[1], 8, (r): ContestJudge => {
    const f = r.readUInt16LE(4)
    return { name: r.readUInt16LE(0), flags: [0, 1, 2, 3, 4].map((i) => f >> (i * 2) & 3), rank: f >> 10 & 3 }
  })
  const outfits = rows(d[2], 84, (r) => ({
    items: Array.from({ length: Math.min(r[80], 20) }, (_, i): Placed => ({ id: r[i * 4], x: r[i * 4 + 1], y: r[i * 4 + 2], priority: r.readInt8(i * 4 + 3) })),
    backdrop: r.readInt8(81)
  }))
  const names = findNames(rom.narc(TEXT_ARCHIVE).map(readGen4Text))
  const points = findEffects(readArm9(rom))
  const effects = points.map((p, i) => ({ points: p, text: i ? `${names.effects[(i - 1) * 2]} ${names.effects[i * 2 - 1]}` : '', help: i ? names.effects[45 + i] : '' }))
  const waza = rom.narc('poketool/waza/pl_waza_tbl.narc')
  const ov17 = readOverlay(rom, scanOverlay(rom))
  const map = findSongMap(ov17)
  const data: Gen4Contest = {
    opponents, judges, outfits, effects,
    themeValues: d.slice(3, 15).map((b) => [...b]),
    move: (n) => ({ effect: waza[n]?.[12] ?? 0, type: waza[n]?.[13] ?? 0 }),
    ai: findAi(ov17),
    songs: findSongs(ov17),
    songOf: (rank, type) => ({ song: map[(rank * 5 + type) * 2], layout: map[(rank * 5 + type) * 2 + 1] }),
    shop: findContestShop(rom),
    names
  }
  cache.set(rom, data)
  return data
}

// L'overlay des épreuves : le premier qui contient la table de l'IA.
function scanOverlay(rom: NdsRom): number {
  const count = rom.read(0x54, 4).readUInt32LE(0) / 32
  for (let id = 0; id < count; id++) {
    const a = readOverlay(rom, id)
    if (a.length < AI_RULES * 12) continue
    try { findAi(a); return id } catch { /* pas celui-là */ }
  }
  throw new Error('overlay des concours introuvable')
}
