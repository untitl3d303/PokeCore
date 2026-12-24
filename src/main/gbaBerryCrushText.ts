// Croque-Baies : les phrases du jeu, lues dans la ROM par structure (tables de pointeurs, formes des phrases).
import type { CrushTexts } from '@shared/berryCrushTypes'
import { thumbCalls } from '@shared/romScan'
import type { Reader } from './gbaMaps'
import { blockWord } from './gbaSafariEm'
import { chr } from './gbaText'
import { BASE, isRom } from './gbaSpriteKit'
import { specialFunc } from './romSpecialScan'

const align4 = (n: number): number => (n + 3) & ~3

// Codes de mise en page (FC xx) : nombre d'octets d'argument
const CTRL: Record<number, number> = { 0x04: 3, 0x0b: 2, 0x10: 2, 0x07: 0, 0x09: 0, 0x0a: 0, 0x0f: 0, 0x15: 0, 0x16: 0, 0x17: 0, 0x18: 0 }

export function crushString(r: Reader, o: number): string {
  let s = ''
  for (let i = 0; i < 240 && o + i < r.rom.length; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) break
    if (b === 0x55) {
      s += blockWord(r)
      i += 4
    } else if (b === 0xfe || b === 0xfa) s += '\n'
    else if (b === 0xfb) s += '\f'
    else if (b === 0xfc) i += 1 + (CTRL[r.u8(o + i + 1)] ?? 1)
    else if (b === 0xfd) {
      const k = r.u8(o + ++i)
      if (k >= 2 && k <= 4) s += `{${k - 1}}`
    } else s += chr(b) ?? ''
  }
  return s
}
const rawLen = (r: Reader, o: number): number => {
  let n = 0
  while (o + n < r.rom.length && r.u8(o + n) !== 0xff && n < 240) n++
  return n
}
const has = (r: Reader, o: number, bytes: number[]): boolean => {
  const n = rawLen(r, o)
  for (let i = 0; i + bytes.length <= n; i++) if (bytes.every((b, k) => r.u8(o + i + k) === b)) return true
  return false
}

// Mots de la zone de code du jeu qui sont des pointeurs de données
export function pointers(r: Reader, from: number, to: number): number[] {
  const out: number[] = []
  for (let o = Math.max(0, from & ~3); o < Math.min(r.rom.length - 4, to); o += 4) {
    const v = r.u32(o)
    if (isRom(r, v) && (v & 1) === 0) out.push(r.off(v))
  }
  return out
}

function stringTable(r: Reader, o: number, n: number): number[] | null {
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const v = r.u32(o + i * 4)
    if (!isRom(r, v) || rawLen(r, r.off(v)) === 0 || rawLen(r, r.off(v)) >= 240) return null
    out.push(r.off(v))
  }
  return out
}

// Les 9 messages : table de 9 phrases dont la 3e cite deux tampons (poudre gagnée, total)
function messages(r: Reader, refs: number[]): string[] | null {
  for (const p of refs) {
    const t = stringTable(r, p, 9)
    if (t && has(r, t[2], [0xfc, 0x17]) && has(r, t[2], [0xfd, 0x02]) && has(r, t[2], [0xfd, 0x03]) && !has(r, t[0], [0xfd]) && t.every((v, i) => !i || v > t[i - 1])) return t.map((o) => crushString(r, o))
  }
  return null
}

// Titres des classements : table {« fois », « x,y », « BAIE x », 3 titres} ; les phrases des résultats se suivent à partir de la 1re
function resultStrings(r: Reader): string[] | null {
  for (let o = 0; o + 24 <= r.rom.length; o += 4) {
    const v = r.u32(o + 4)
    if (!isRom(r, v)) continue
    const d = r.off(v) // « {1},{2} » : deux tampons séparés par la virgule ou le point
    if (r.u8(d) !== 0xfd || r.u8(d + 1) !== 2 || r.u8(d + 3) !== 0xfd || r.u8(d + 4) !== 3 || r.u8(d + 5) !== 0xff) continue
    if (!isRom(r, r.u32(o))) continue
    const t = [r.off(r.u32(o)), ...(stringTable(r, o + 4, 5) ?? [])]
    if (t.length !== 6 || !has(r, t[2], [0xfd, 0x02]) || rawLen(r, t[3]) < 6 || rawLen(r, t[4]) < 6 || rawLen(r, t[5]) < 6) continue
    const out: string[] = []
    let p = t[0]
    while (out.length < 21) {
      out.push(crushString(r, p))
      const q = p + rawLen(r, p) + 1
      // phrases alignées sur 4 (bourrage à zéro) ; une phrase non alignée suit directement
      let pad = q
      while (pad < align4(q) && r.u8(pad) === 0) pad++
      p = pad === align4(q) ? pad : q
    }
    return out
  }
  return null
}

// « Il manque 1 / 2 / 3 joueurs » : les phrases « 2 » et « 3 » ne diffèrent que par le chiffre, la « 1 » les précède
function needTexts(r: Reader): string[] | null {
  const bytes = (o: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u8(o + i))
  for (let o = 0x100000; o + 64 < r.rom.length; o++) {
    if (r.u8(o) === 0xff) continue
    const before = o > 0 ? r.u8(o - 1) : 0
    if (before !== 0xff && before !== 0) continue
    const n = rawLen(r, o)
    if (n < 8 || n > 24) continue
    const two = bytes(o, n)
    const at = two.indexOf(0xa3)
    if (at < 0 || two.lastIndexOf(0xa3) !== at || !two.includes(0xfe)) continue
    let next = o + n + 1
    while (r.u8(next) === 0) next++
    if (rawLen(r, next) !== n || !two.every((v, i) => r.u8(next + i) === (i === at ? 0xa4 : v))) continue
    let end = o - 1
    while (r.u8(end) === 0) end--
    const one = two.map((v, i) => (i === at ? 0xa2 : v))
    const plural = one.findIndex((v, i) => v === 0xe7 && i > at) // anglais : « player » sans s
    for (const form of [one, plural < 0 ? one : one.filter((_, i) => i !== plural)]) {
      const start = end - form.length
      if (start >= 0 && form.every((v, i) => r.u8(start + i) === v)) return [crushString(r, start), crushString(r, o), crushString(r, next)]
    }
  }
  return null
}

// « Poudre » : phrase courte citée par les fonctions qu'appelle la fenêtre du marchand
function powderLabel(r: Reader): string | null {
  const f = specialFunc(r, 412)
  if (f === null) return null
  for (const call of thumbCalls(r.rom, f + BASE, 80).calls) {
    // (la phrase n'est pas alignée : son adresse peut être impaire)
    const start = r.off(call.target & ~1) & ~3
    for (let o = start; o < start + 0xc0; o += 4) {
      if (!isRom(r, r.u32(o))) continue
      const v = r.off(r.u32(o))
      const n = rawLen(r, v)
      const s = n >= 3 && n <= 12 ? crushString(r, v) : ''
      if (s.length === n && /^[A-Za-zÀ-ÿ]{3,}$/.test(s)) return s
    }
  }
  return null
}

export function crushTexts(r: Reader, refs: number[]): CrushTexts | null {
  const m = messages(r, refs)
  const s = resultStrings(r)
  const need = needTexts(r)
  const powder = powderLabel(r)
  if (!m || !s || !need || !powder) return null
  return {
    ready: m[0], waitPick: m[1], gained: m[2], saving: m[3], again: m[4], noBerries: m[5], dropped: m[6], timeUp: m[7], standby: m[8],
    times: s[0], decimal: s[1], berryName: s[2], time: s[3], speed: s[4], silk: s[5], min: s[7], sec: s[9], perSec: s[11], percent: s[12],
    pressRanking: s[13], results: s[14], neatRanking: s[15], coopRanking: s[16], powerRanking: s[17], title: s[18], speedRanking: s[19],
    playersCount: s[20], need, powder
  }
}
