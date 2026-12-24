// Phrases des candidats partenaires de la Tour de Combat (combat multi), lues dans la ROM par structure : table d'entrées
// {classe de dresseur sur 32 bits, pointeur vers 5 pointeurs de texte} (salut, 1er monstre, 2e monstre, accord, refus).
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'

const CLASSES = 82
const LINES = 5
const MIN_ENTRIES = 40

export function findPartnerTexts(r: Reader): Record<number, string[]> | null {
  const entry = (p: number): string[] | null => {
    if (r.u32(p) >= CLASSES || !r.isPtr(r.u32(p + 4))) return null
    const list = r.off(r.u32(p + 4))
    const out: string[] = []
    for (let i = 0; i < LINES; i++) {
      const ptr = r.u32(list + i * 4)
      const text = r.isPtr(ptr) ? decode(r, r.off(ptr)) : null
      if (text === null) return null
      out.push(text)
    }
    return out
  }
  for (let p = 0; p + MIN_ENTRIES * 8 < r.rom.length; p += 4) {
    if (r.rom[p] >= CLASSES || r.rom[p + 1] || r.rom[p + 2] || r.rom[p + 3] || !entry(p)) continue
    const out: Record<number, string[]> = {}
    let n = 0
    for (let q = p; q + 8 <= r.rom.length; q += 8) {
      const lines = entry(q)
      if (!lines || out[r.u32(q)]) break
      out[r.u32(q)] = lines
      n++
    }
    // le nom du candidat figure dans son salut : écarte d'autres tables de textes par classe
    if (n >= MIN_ENTRIES && Object.values(out).filter((l) => l[1].includes('{STR') && l[2].includes('{STR')).length >= MIN_ENTRIES) return out
  }
  return null
}
