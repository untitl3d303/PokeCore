// Concours (Émeraude) : images de l'écran lues dans la ROM par structure (jamais d'adresse en dur).
// Ancre : les fonctions du fichier du jeu qui cite la table des attaques de concours (mot-pointeur dans leur pool de littéraux) ; de là,
// - chargement des fonds : décompressions LZ vers le début de la mémoire vidéo (cases d'interface) puis 0x2000 plus loin (public),
//   copies de grilles (fond 3 = public, fond 2 = interface, fond 1 = rideau) et palette de 512 octets ;
// - feuilles de sprites : structures {données, taille, étiquette} de tailles connues (suivantes de nom, applaudimètre, juge, symboles, cœur).
import { lzBytes } from './gbaRouletteCode'
import { engineOf, type Reader } from './gbaMaps'
import { BASE, isRom } from './gbaSpriteKit'
import { thumbCalls, type ThumbCall } from '@shared/romScan'
import { CONTEST_SHEET_SIZES, type ContestGfx } from '@shared/contestGfxTypes'
import { CONTEST_SE_NUMBERS, type ContestSe, type ContestSeKey } from '@shared/contestLayout'
import { findContestTables } from './gbaContest'

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const isLz = (r: Reader, v: number | null): v is number => isRom(r, v) && r.u8(r.off(v)) === 0x10 && (r.u32(r.off(v)) >>> 8) >= 0x20
const VRAM = 0x06000000
const SPAN = 0x7000

// Fonctions autour des citations de la table des attaques
export function contestFuncs(r: Reader): number[] {
  const t = findContestTables(r)
  if (!t) return []
  const word = (BASE + t.moves) >>> 0
  const set = new Set<number>()
  for (let o = 0; o + 4 <= r.rom.length; o += 4) {
    if (r.u32(o) !== word) continue
    for (let a = Math.max(0, o - SPAN) & ~1; a < o + SPAN; a += 2) if ((r.u16(a) & 0xff00) === 0xb500) set.add(BASE + a)
  }
  return [...set].sort((a, b) => a - b)
}

export function contestCalls(r: Reader): ThumbCall[] {
  const out: ThumbCall[] = []
  for (const f of contestFuncs(r)) out.push(...thumbCalls(r.rom, f, 700).calls)
  return out
}

// Octet de fin d'un flux LZ (alignée sur 4) : les images se suivent dans le fichier de données du jeu
export function lzEnd(r: Reader, ptr: number): number {
  const o = r.off(ptr)
  const size = r.u32(o) >>> 8
  let p = o + 4
  let out = 0
  while (out < size) {
    const flags = r.u8(p++)
    for (let bit = 7; bit >= 0 && out < size; bit--) {
      if (flags & (1 << bit)) {
        const n = (r.u8(p) >> 4) + 3
        p += 2
        out += n
      } else {
        p++
        out++
      }
    }
  }
  return (BASE + ((p + 3) & ~3)) >>> 0
}

export interface ContestBgPtrs {
  ifGfx: number
  audGfx: number
  audMap: number
  ifMap: number
  curtainMap: number
  pal: number
}

export function findBgPtrs(r: Reader, calls: ThumbCall[]): ContestBgPtrs | null {
  const ifGfx = calls.find((k) => k.args[1] === VRAM && isLz(r, k.args[0]))?.args[0]
  const audGfx = calls.find((k) => k.args[1] === VRAM + 0x2000 && isLz(r, k.args[0]))?.args[0]
  const map = (bg: number): number | undefined => calls.find((k) => k.args[0] === bg && isLz(r, k.args[1]) && k.args[2] === 0 && k.args[3] === 0)?.args[1] ?? undefined
  const pal = calls.find((k) => k.args[1] === 0 && k.args[2] === 0x200 && isLz(r, k.args[0]))?.args[0]
  const [audMap, ifMap, curtainMap] = [map(3), map(2), map(1)]
  if (ifGfx == null || audGfx == null || audMap == null || ifMap == null || curtainMap == null || pal == null) return null
  return { ifGfx, audGfx, audMap, ifMap, curtainMap, pal }
}


const pal16 = (bytes: Uint8Array): number[] => Array.from({ length: bytes.length >> 1 }, (_, i) => (bytes[i * 2] | (bytes[i * 2 + 1] << 8)) & 0x7fff)

// Feuille de sprites compressée : structure {données LZ, taille, étiquette} dont la taille est celle de l'image décompressée
function findSheet(r: Reader, calls: ThumbCall[], size: number): number | null {
  for (const k of calls) {
    const a = k.args[0]
    if (!isRom(r, a) || (a & 3) !== 0) continue
    const o = r.off(a)
    if (o + 8 > r.rom.length) continue
    const data = r.u32(o)
    if (r.u16(o + 4) === size && isLz(r, data) && r.u32(r.off(data)) >>> 8 === size) return data
  }
  return null
}

// Chansons : seuls les numéros qu'on retrouve comme argument d'un appel du code de l'écran sont gardés
export function verifiedSounds(calls: ThumbCall[]): ContestSe {
  const used = new Set(calls.map((k) => k.args[0]))
  const out: ContestSe = {}
  for (const [k, n] of Object.entries(CONTEST_SE_NUMBERS)) if (used.has(n)) out[k as ContestSeKey] = n
  return out
}

export function extractContestGfx(r: Reader): ContestGfx | null {
  if (engineOf(r) !== 'emerald') return null
  const calls = contestCalls(r)
  const bg = findBgPtrs(r, calls)
  if (!bg) return null
  const ptr: Record<keyof typeof CONTEST_SHEET_SIZES, number | null> = {
    nextTurn: findSheet(r, calls, CONTEST_SHEET_SIZES.nextTurn),
    applause: findSheet(r, calls, CONTEST_SHEET_SIZES.applause),
    judge: findSheet(r, calls, CONTEST_SHEET_SIZES.judge),
    symbols: findSheet(r, calls, CONTEST_SHEET_SIZES.symbols)
  }
  const judgePal = calls.find((k) => k.args[1] === 0x110 && k.args[2] === 0x20 && isLz(r, k.args[0]))?.args[0]
  if (ptr.nextTurn === null || ptr.applause === null || ptr.judge === null || ptr.symbols === null || judgePal == null) return null
  const raw = (at: number, n: number): Uint8Array => r.rom.subarray(r.off(at), r.off(at) + n)
  // les images brutes suivent leur feuille dans le fichier de données du jeu
  const numbersAt = lzEnd(r, ptr.nextTurn)
  const meterAt = lzEnd(r, ptr.applause)
  const symPalAt = lzEnd(r, ptr.symbols)
  if (!isLz(r, symPalAt)) return null
  const heartAt = lzEnd(r, symPalAt)
  const sheets: Record<string, string> = {}
  for (const k of Object.keys(ptr) as (keyof typeof ptr)[]) sheets[k] = b64(lzBytes(r, ptr[k]!))
  sheets.numbers = b64(raw(numbersAt, 128))
  sheets.random = b64(raw(numbersAt + 128, 32))
  sheets.meter = b64(raw(meterAt, 128))
  sheets.heart = b64(raw(heartAt, 32))
  return {
    bg: { ifTiles: b64(lzBytes(r, bg.ifGfx)), audTiles: b64(lzBytes(r, bg.audGfx)), audMap: b64(lzBytes(r, bg.audMap)), ifMap: b64(lzBytes(r, bg.ifMap)), curtainMap: b64(lzBytes(r, bg.curtainMap)), pal: pal16(lzBytes(r, bg.pal)) },
    sheets: sheets as ContestGfx['sheets'],
    se: verifiedSounds(calls),
    pals: { judge: pal16(lzBytes(r, judgePal)), symbols: pal16(lzBytes(r, symPalAt)), misc: pal16(raw(meterAt + 128, 32)) }
  }
}
