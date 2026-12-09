import type { Reader } from './gbaMaps'
import { readName, titleCase } from './gbaNames'

// Noms des lieux (sections de carte) : table de pointeurs de 4 octets vers des textes, une entrée par numéro de section
// à partir de la première section de Kanto (celle de Bourg Palette). Retrouvée par sa structure : la première suite
// d'au moins `need` pointeurs consécutifs vers des textes lisibles.
export function extractMapNames(r: Reader, firstSection: number, need: number): Record<number, string> | null {
  const textAt = (v: number): string | null => {
    if (!r.isPtr(v)) return null
    const o = r.off(v)
    if (o < 0 || o + 32 >= r.rom.length) return null
    let len = 0
    while (len < 32 && r.u8(o + len) !== 0xff) len++
    if (len < 2 || len >= 32) return null
    const s = readName(r, o, len)
    return s.includes('?') || s.replace(/ /g, '').length < 2 ? null : s
  }
  for (let o = 0; o + need * 4 < r.rom.length; o += 4) {
    if (textAt(r.u32(o)) === null) continue
    let n = 0
    while (o + n * 4 + 4 <= r.rom.length && textAt(r.u32(o + n * 4)) !== null) n++
    if (n >= need && (o < 4 || textAt(r.u32(o - 4)) === null)) {
      const out: Record<number, string> = {}
      for (let k = 0; k < n; k++) out[firstSection + k] = titleCase(textAt(r.u32(o + k * 4)) as string)
      return out
    }
    o += Math.max(0, n - 1) * 4
  }
  return null
}
