import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { titleCase } from './gbaNames'

// Entrées du dex : 36 octets chacune, indexées par numéro national (entrée 0 = vide) : catégorie (12 octets de texte),
// taille (dm, 16 bits), poids (hg, 16 bits), pointeurs vers les 2 pages de la description (+16 et +20). Retrouvées par les mesures de Bulbizarre,
// Herbizarre et Florizarre (0,7 m / 6,9 kg ; 1,0 m / 13,0 kg ; 2,0 m / 100,0 kg), sans adresse en dur.
export interface DexEntry {
  category: string
  height: number // décimètres
  weight: number // hectogrammes
  text: string
}

// Rouge Feu / Vert Feuille : 36 octets, 2 pointeurs de description ; Émeraude : 32 octets, un seul pointeur (+16).
const SIZES = [36, 32]

export function extractDex(r: Reader): DexEntry[] | null {
  const want = [
    [7, 69],
    [10, 130],
    [20, 1000]
  ]
  for (const SIZE of SIZES)
  for (let o = SIZE; o + SIZE * 387 < r.rom.length; o += 4) {
    if (!want.every(([h, w], i) => r.u16(o + i * SIZE + 12) === h && r.u16(o + i * SIZE + 14) === w && r.isPtr(r.u32(o + i * SIZE + 16)))) continue
    const base = o - SIZE // entrée 0
    const out: DexEntry[] = []
    for (let n = 0; n <= 386; n++) {
      const b = base + n * SIZE
      const p = r.u32(b + 16)
      out.push({
        category: r.isPtr(p) ? titleCase(readCategory(r, b)) : '',
        height: r.u16(b + 12),
        weight: r.u16(b + 14),
        text: (SIZE === 36 ? [p, r.u32(b + 20)] : [p])
          .filter((q) => r.isPtr(q))
          .map((q) => decode(r, r.off(q)) ?? '')
          .join(' ')
      })
    }
    return out
  }
  return null
}

function readCategory(r: Reader, o: number): string {
  const copy = Buffer.alloc(13, 0xff)
  r.rom.copy(copy, 0, o, o + 12)
  const fake = { ...r, rom: copy, off: (v: number) => v, u8: (i: number) => copy[i] } as unknown as Reader
  return decode(fake, 0) ?? ''
}
