// Textes de la télé (Émeraude), trouvés par le code : DoTVShow saute par une table (genre d'émission - 1) vers un
// appel par genre ; la fonction de chaque genre cite son groupe de textes (table de pointeurs). Même principe pour
// l'émission des reporters, les mots de concours et « maman » / « papa » (specials de la table gSpecials).
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { SHOW_KINDS, TV_SPECIALS } from '@shared/tvShows'

const BASE = 0x08000000

export interface TvTexts {
  shows: Record<number, string[]>
  gabby: string[]
  std: string[] // mots de concours : 5 catégories puis 4 rangs
  mom: string
  dad: string
}

// Valeurs chargées (ldr r, [pc]) par la fonction, jusqu'au début de la suivante.
function literals(r: Reader, fn: number): number[] {
  const out: number[] = []
  for (let k = 0, o = fn; k < 0x300; k++, o += 2) {
    const h = r.u16(o)
    if (k > 0 && (h & 0xff00) === 0xb500) break
    if ((h & 0xf800) === 0x4800) out.push(r.u32(((o + 4) & ~3) + (h & 255) * 4))
  }
  return out
}

function textTable(r: Reader, fn: number, min: number, short = false): string[] | null {
  for (const v of literals(r, fn)) {
    if (!r.isPtr(v) || v & 3) continue
    const out: string[] = []
    for (let i = 0; i < 24; i++) {
      const p = r.u32(r.off(v) + i * 4)
      const s = r.isPtr(p) ? decode(r, r.off(p), short) : null
      if (s === null) break
      out.push(s)
    }
    if (out.length >= min) return out
  }
  return null
}

function callTarget(r: Reader, o: number): number | null {
  const h = r.u16(o)
  const l = r.u16(o + 2)
  if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) return null
  return o + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)
}

function showTexts(r: Reader): Record<number, string[]> | null {
  const fn = specialFunc(r, TV_SPECIALS.doShow)
  if (fn === null) return null
  const table = literals(r, fn).find((v) => r.isPtr(v) && r.off(v) > fn && r.off(v) < fn + 0x100)
  if (table === undefined) return null
  const out: Record<number, string[]> = {}
  for (const kind of SHOW_KINDS) {
    const at = r.u32(r.off(table) + (kind - 1) * 4)
    if (!r.isPtr(at)) return null
    const target = callTarget(r, r.off(at))
    const texts = target === null ? null : textTable(r, target, 5)
    if (!texts) return null
    out[kind] = texts
  }
  return out
}

export function readTvTexts(r: Reader): TvTexts | null {
  const shows = showTexts(r)
  const gabbyFn = specialFunc(r, TV_SPECIALS.gabbyShow)
  const categoryFn = specialFunc(r, TV_SPECIALS.contestString)
  const momFn = specialFunc(r, TV_SPECIALS.momDad)
  if (!shows || gabbyFn === null || categoryFn === null || momFn === null) return null
  const gabby = textTable(r, gabbyFn, 9)
  // le mot de la catégorie vient d'une fonction appelée par le special
  let std: string[] | null = null
  for (let o = categoryFn; o < categoryFn + 0x60 && !std; o += 2) {
    const t = callTarget(r, o)
    if (t !== null) std = textTable(r, t, 9, true)
  }
  const names = [...new Set(literals(r, momFn)
    .filter((v) => r.isPtr(v))
    .map((v) => decode(r, r.off(v), true))
    .filter((s): s is string => !!s && s.length >= 3 && s.length <= 8))]
  if (!gabby || !std || names.length < 2) return null
  return { shows, gabby, std: std.slice(0, 9), mom: names[0], dad: names[1] }
}
