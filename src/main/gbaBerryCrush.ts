// Croque-Baies (les deux jeux), lu dans la ROM du joueur par structure (jamais d'adresse en dur) :
// - la table des 4 feuilles de sprites se reconnaît à ses tailles et étiquettes ; les palettes la suivent ;
// - les 3 cartes du décor suivent les tuiles des chiffres ; la réserve de constantes qui cite la 1re donne aussi les tuiles
//   du broyeur et sa palette, et situe le code du jeu (phrases, bandes des noms, sons) ;
// - règles : tables d'octets reconnues à leur forme.
import type { CrushAssets, CrushRules, CrushSeatPos, CrushSounds } from '@shared/berryCrushTypes'
import { thumbCalls } from '@shared/romScan'
import { engineOf, type Reader } from './gbaMaps'
import { extractNormalFont } from './gbaBattleFont'
import { crushTexts, pointers } from './gbaBerryCrushText'
import { lzBytes } from './gbaRouletteCode'
import { BASE, isRom } from './gbaSpriteKit'
import { specialFunc } from './romSpecialScan'

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const SHEETS = [0x800, 0xe00, 0x700, 0x2c0]
const align4 = (n: number): number => (n + 3) & ~3

export function findCrushSheets(r: Reader): number | null {
  for (let o = 0; o + 40 <= r.rom.length; o += 4) {
    if (SHEETS.every((size, i) => r.u16(o + i * 8 + 4) === size && r.u16(o + i * 8 + 6) === i + 1 && isRom(r, r.u32(o + i * 8)))) return o
  }
  return null
}

// Fin d'un bloc compressé LZ77 (alignée sur 4)
function lzEnd(r: Reader, o: number): number {
  const n = r.u32(o) >>> 8
  let i = o + 4
  for (let got = 0; got < n && i < r.rom.length; ) {
    const flags = r.u8(i++)
    for (let b = 7; b >= 0 && got < n; b--) {
      if (flags & (1 << b)) {
        got += (r.u8(i) >> 4) + 3
        i += 2
      } else {
        got++
        i++
      }
    }
  }
  return align4(i)
}
const isLzAt = (r: Reader, v: number, size: number): boolean => isRom(r, v) && r.u8(r.off(v)) === 0x10 && r.u32(r.off(v)) >>> 8 === size
const colors = (r: Reader, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u16(o + i * 2) & 0x7fff)

export interface CrushArt {
  sheets: number // table des feuilles de sprites
  lid: number // cartes (décalages)
  cap: number
  bg: number
  ref: number // mot qui cite la carte du couvercle
  tiles: number
  pal: number
}

export function findCrushArt(r: Reader): CrushArt | null {
  const sheets = findCrushSheets(r)
  if (sheets === null) return null
  const lid = lzEnd(r, r.off(r.u32(sheets + 24)))
  const cap = lzEnd(r, lid)
  const bg = lzEnd(r, cap)
  for (let ref = 0; ref + 16 <= r.rom.length; ref += 4) {
    if (r.u32(ref) !== BASE + lid || !isRom(r, r.u32(ref - 4))) continue
    for (let o = ref - 0x200; o < ref; o += 4) {
      const v = r.u32(o)
      if (isLzAt(r, v, 0x2000)) return { sheets, lid, cap, bg, ref, tiles: r.off(v), pal: r.off(r.u32(ref - 4)) }
    }
  }
  return null
}

// Sons : les appels à PlaySE du jeu dans l'ordre du code : lancer, chute, couvercle, couvercle (fin), échec, choix, coup, coups
function sounds(r: Reader, ref: number): CrushSounds | null {
  const lo = Math.max(0, ref - 0x2000)
  const hi = Math.min(r.rom.length - 2, ref + 0x5000)
  const calls: { at: number; target: number; id: number | null }[] = []
  for (let a = lo & ~1; a < hi; a += 2) {
    if ((r.u16(a) & 0xff00) !== 0xb500) continue
    let end = a + 2
    while (end < hi && (r.u16(end) & 0xff00) !== 0xb500) end += 2
    for (let o = a; o < end; ) {
      for (const k of thumbCalls(r.rom, BASE + o, (end - o) >> 1).calls) calls.push({ at: k.at, target: k.target, id: k.args[0] })
      let p = o
      while (p < end && (r.u16(p) & 0xff00) !== 0x4700) p += 2
      o = p + 2
    }
  }
  calls.sort((x, y) => x.at - y.at)
  const targets = [...new Set(calls.map((c) => c.target))]
  for (const t of targets) {
    const se = calls.filter((c) => c.target === t && c.id !== null && c.id > 0 && c.id < 260) as { id: number }[]
    for (let i = 2; i + 4 < se.length; i++) {
      if (se[i].id !== se[i + 1].id || se[i - 1].id === se[i].id || se.length - i < 5) continue
      const [fail, select, hit, hits] = [se[i + 2].id, se[i + 3].id, se[i + 4]?.id, se[i + 5]?.id]
      if (hits === undefined || new Set([se[i - 2].id, se[i - 1].id, se[i].id, fail, select, hit, hits]).size !== 7) continue
      const music = calls.find((c) => c.target !== t && c.id !== null && c.id >= 260 && c.id <= 600)?.id ?? null
      return { ball: se[i - 2].id, fall: se[i - 1].id, crunch: se[i].id, fail, select, hit, hits, music }
    }
  }
  return null
}

// Tables des règles
export function crushRules(r: Reader): CrushRules | null {
  let berries: CrushRules['berries'] | null = null
  // table des baies : 5 entrées identiques puis 5 autres qui donnent plus
  for (let o = 0; o + 46 * 4 < r.rom.length && !berries; o += 2) {
    const [d, p] = [r.u16(o), r.u16(o + 2)]
    if (!d || !p || d > 100 || p > 100 || r.u32(o + 4) !== r.u32(o) || r.u32(o + 16) !== r.u32(o) || r.u16(o + 22) <= p) continue
    if (![1, 2, 3].every((i) => r.u32(o + 4 * i) === r.u32(o) && r.u32(o + 20 + 4 * i) === r.u32(o + 20))) continue
    const list = Array.from({ length: 43 }, (_, i) => ({ difficulty: r.u16(o + i * 4) & 0xff, powder: r.u16(o + i * 4 + 2) }))
    if (list.every((b, i) => b.difficulty > 0 && b.powder > 0 && (!i || i === 42 || b.powder >= list[i - 1].powder))) berries = list
  }
  const bytes = (o: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u8(o + i))
  const signed = (o: number, n: number): number[] => bytes(o, n).map((v) => (v << 24) >> 24)
  const at = (pat: number[], from = 0): number => Buffer.from(r.rom).indexOf(Buffer.from(pat), from)
  const bonus = at([0, 1, 2, 3, 5, 0, 0, 0, 4, 1, 0])
  // seuils d'étincelles : 4 rangées croissantes, 4 grands seuils croissants, puis les masques des joueurs reçus
  const rising = (o: number): boolean => r.u8(o) > 0 && r.u8(o) < r.u8(o + 1) && r.u8(o + 1) < r.u8(o + 2) && r.u8(o + 2) < r.u8(o + 3)
  let masks = at([3, 7, 15, 31])
  while (masks >= 20 && ![20, 16, 12, 8, 4].every((back) => rising(masks - back))) masks = at([3, 7, 15, 31], masks + 1)
  if (!berries || bonus < 0 || masks < 20) return null
  const intro = bonus + 8
  const shake = align4(intro + 35)
  return {
    berries,
    intro: [0, 1, 2, 3, 4].map((i) => [r.u8(intro + i * 7), ...signed(intro + i * 7 + 1, 6)]),
    shake: [0, 1, 2, 3, 4].map((i) => bytes(shake + i * 4, 4)),
    sparkle: [0, 1, 2, 3].map((i) => bytes(masks - 20 + i * 4, 4)),
    big: bytes(masks - 4, 4)
  }
}

// Places des joueurs : 5 entrées {numéro, fenêtre x, y, décalages de l'impact et de la baie}
function seatTable(r: Reader): CrushSeatPos[] | null {
  const s16 = (o: number): number => (r.u16(o) << 16) >> 16
  for (let o = 0; o + 60 <= r.rom.length; o += 4) {
    if (r.u8(o) !== 0 || r.u8(o + 12) !== 1 || r.u8(o + 24) !== 2 || r.u8(o + 36) !== 3 || r.u8(o + 48) !== 4) continue
    const seats = [0, 1, 2, 3, 4].map((i) => {
      const e = o + i * 12
      return { id: r.u8(e), winX: r.u8(e + 1), winY: r.u8(e + 2), impactX: s16(e + 4), impactY: s16(e + 6), berryX: s16(e + 8), berryDest: s16(e + 10) }
    })
    if (seats.every((p) => (p.winX === 0 || p.winX === 20) && p.winY <= 6 && p.winY % 3 === 0 && Math.abs(p.impactX) < 64 && Math.abs(p.impactY) < 64) && seats[1].impactX < 0 && seats[3].impactX > 0) return seats
  }
  return null
}

export function extractBerryCrush(r: Reader): CrushAssets | null {
  if (engineOf(r) !== 'firered' && engineOf(r) !== 'emerald') return null
  const art = findCrushArt(r)
  if (!art) return null
  const refs = pointers(r, art.ref - 0x2000, art.ref + 0x3000)
  const nameMap = refs.find((p) => isLzAt(r, BASE + p, 200))
  const t = crushTexts(r, refs)
  const se = sounds(r, art.ref)
  const rules = crushRules(r)
  const seats = seatTable(r)
  if (nameMap === undefined || !t || !se || !rules || !seats) return null
  const sheet = (i: number): string => b64(r.rom.subarray(r.off(r.u32(art.sheets + i * 8)), r.off(r.u32(art.sheets + i * 8)) + SHEETS[i]))
  // feuilles compressées : on les décompresse
  const unpack = (i: number): string => (r.u8(r.off(r.u32(art.sheets + i * 8))) === 0x10 ? b64(lzBytes(r, r.u32(art.sheets + i * 8))) : sheet(i))
  const pal = (i: number): number[] => colors(r, r.off(r.u32(art.sheets + 40 + i * 8)), 16)
  const map = (o: number): string => b64(lzBytes(r, BASE + o))
  return {
    tiles: map(art.tiles),
    pal: colors(r, art.pal, 192),
    lid: map(art.lid),
    cap: map(art.cap),
    bg: map(art.bg),
    nameMap: map(nameMap),
    core: unpack(0),
    impact: unpack(1),
    sparkle: unpack(2),
    digits: unpack(3),
    corePal: pal(0),
    effectPal: pal(1),
    timerPal: pal(2),
    seats,
    rules,
    texts: t,
    se,
    font: extractNormalFont(r)
  }
}

