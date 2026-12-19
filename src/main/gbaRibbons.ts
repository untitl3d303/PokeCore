// Rubans (Émeraude) lus dans la ROM par structure :
// - images : structure {données LZ, taille 0x1800, étiquette} (12 icônes de 32 x 32, 4 bits) ;
// - palettes : 5 entrées {pointeur, étiquette} (pointeurs espacés de 32 octets, étiquettes qui se suivent) puis une entrée vide ;
// - descriptions : 25 paires de pointeurs de textes (2 lignes) ; les 4 rubans d'une même catégorie de concours partagent la 1re ligne.
import type { RibbonGfx } from '@shared/contestHallGfx'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { lzBytes } from './gbaRouletteCode'
import { isRom } from './gbaSpriteKit'

const ICON_BYTES = 0x1800
const PAIRS = 25

const isLz = (r: Reader, v: number): boolean => isRom(r, v) && r.u8(r.off(v)) === 0x10 && r.u32(r.off(v)) >>> 8 === ICON_BYTES

function findIcons(r: Reader): number | null {
  for (let o = 0; o + 8 <= r.rom.length; o += 4) {
    if (r.u16(o + 4) !== ICON_BYTES || !r.isPtr(r.u32(o)) || !isLz(r, r.u32(o))) continue
    return r.u32(o)
  }
  return null
}

function findPalettes(r: Reader): number[][] | null {
  for (let o = 0; o + 48 <= r.rom.length; o += 4) {
    const p0 = r.u32(o)
    if (!r.isPtr(p0) || r.u16(o + 6) !== 0 || r.u32(o + 40) !== 0 || r.u32(o + 44) !== 0) continue
    const tag = r.u16(o + 4)
    let ok = true
    for (let i = 1; i < 5 && ok; i++) ok = r.u32(o + i * 8) === p0 + i * 32 && r.u16(o + i * 8 + 4) === tag + i && r.u16(o + i * 8 + 6) === 0
    if (!ok) continue
    const at = r.off(p0)
    return Array.from({ length: 5 }, (_, k) => Array.from({ length: 16 }, (_, i) => r.u16(at + k * 32 + i * 2) & 0x7fff))
  }
  return null
}

function findDescriptions(r: Reader): string[][] | null {
  const text = (v: number): string => (r.isPtr(v) ? decode(r, r.off(v), true) ?? '' : '')
  for (let o = 0; o + PAIRS * 8 <= r.rom.length; o += 4) {
    // les rubans de concours d'une même catégorie : même 1re ligne (paires 1-4, 5-8, ..., 17-20)
    let ok = true
    for (let g = 0; g < 5 && ok; g++) {
      const a = r.u32(o + (1 + g * 4) * 8)
      ok = r.isPtr(a) && [1, 2, 3].every((k) => r.u32(o + (1 + g * 4 + k) * 8) === a)
    }
    if (!ok) continue
    const out: string[][] = []
    for (let i = 0; i < PAIRS && ok; i++) {
      const pair = [text(r.u32(o + i * 8)), text(r.u32(o + i * 8 + 4))]
      ok = pair.every((s) => s.length > 3)
      out.push(pair)
    }
    if (ok) return out
  }
  return null
}

export function extractRibbons(r: Reader): RibbonGfx | null {
  if (engineOf(r) !== 'emerald') return null
  const icons = findIcons(r)
  const pals = findPalettes(r)
  const desc = findDescriptions(r)
  if (icons === null || !pals || !desc) return null
  return { icons: Buffer.from(lzBytes(r, icons)).toString('base64'), pals, desc }
}
