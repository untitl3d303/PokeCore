import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Badges de la carte de dresseur : une image LZ77 de 0x400 octets (8 badges de 16x16, 4 bits, tuiles sur 16 colonnes),
// rangée juste à côté (dans le code) de deux grosses images LZ77 de la carte (0x1400 et 0x1800 octets).
// Palette : voir findBadgePalette.
// Émeraude référence deux jeux (carte Hoenn, et carte Kanto reçue en lien), déclarés dans cet ordre et chargés par le même bout de
// code : parmi les images de 0x400 octets de ce bout, on garde la plus basse en adresse, donc les badges de Hoenn. Rouge Feu ne référence que celui de Kanto.
export interface BadgeFile {
  name: string // badge-N.png (N de 0 à 7, 16x16)
  data: Buffer
  rgba: Buffer // pixels bruts 16x16 (tests)
}

export function findBadgeTiles(r: Reader): number | null {
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    if (lzSize(r, r.u32(p)) !== 0x400) continue
    let big = 0
    let best = r.off(r.u32(p))
    for (let d = -0x40; d <= 0x40; d += 4) {
      const q = p + d
      if (q < 0 || q + 4 > r.rom.length) continue
      const s = lzSize(r, r.u32(q))
      if (s === 0x1400 || s === 0x1800) big++
      if (s === 0x400) best = Math.min(best, r.off(r.u32(q))) // autre jeu de badges du même bout de code (Émeraude : Hoenn)
    }
    if (big >= 2) return best
  }
  return null
}

// Palette des badges : la carte de dresseur dessine les badges sur le fond 3 avec la palette 3, chargée par
// LoadPalette(pal, 48, 32) : dans le code, « ldr r0, =pal » suivi de « mov r1, #48 » (0x2130). Deux appels (carte Hoenn reçue
// en lien / carte Kanto) pointent sur deux copies identiques rangées juste avant les tuiles. Émeraude : deux palettes différentes
// (Hoenn puis Kanto, même ordre que les tuiles) : on garde la plus basse en adresse, celle des badges de Hoenn.
// Vérifié sur Rouge Feu FR (code 0x808AF5C, palettes 0x83C7104/0x83C7124) : les tuiles n'utilisent que les couleurs 1-4
// (blanc, gris) et 15 (contour) ; les couleurs 5-14 de la palette ne servent à aucun pixel (vérifié sur la ROM).
// Les badges de la carte de dresseur de Rouge Feu sont donc argentés.
function findBadgePalette(r: Reader, tiles: number): number | null {
  let found: number | null = null
  for (let o = 0; o + 4 <= r.rom.length; o += 2) {
    const h = r.u16(o)
    if ((h & 0xff00) !== 0x4800 || r.u16(o + 2) !== 0x2130) continue
    const lit = ((o + 4) & ~3) + (h & 0xff) * 4
    if (lit + 4 > r.rom.length) continue
    const v = r.u32(lit)
    if (!r.isPtr(v)) continue
    const p = r.off(v)
    if (p >= tiles - 0x800 && p + 0x20 <= tiles && r.u16(p + 2) === 0x7fff && (found === null || p < found)) found = p
  }
  return found
}

export function extractBadges(r: Reader): BadgeFile[] | null {
  const tilesOff = findBadgeTiles(r)
  if (tilesOff === null) return null
  const palOff = findBadgePalette(r, tilesOff)
  if (palOff === null) return null
  const pal: number[] = []
  for (let i = 0; i < 16; i++) pal.push(r.u16(palOff + i * 2) & 0x7fff)
  const tiles = decompressLz77(r.rom, tilesOff)
  const files: BadgeFile[] = []
  for (let b = 0; b < 8; b++) {
    const rgba = Buffer.alloc(16 * 16 * 4)
    for (let t = 0; t < 4; t++) {
      const tile = (t >> 1) * 16 + b * 2 + (t & 1) // 2x2 tuiles ; la 2e rangée de tuiles est 16 plus loin
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const byte = tiles[tile * 32 + y * 4 + (x >> 1)] ?? 0
          const ci = x & 1 ? byte >> 4 : byte & 15
          if (ci === 0) continue
          const c = pal[ci]
          const i = (((t >> 1) * 8 + y) * 16 + (t & 1) * 8 + x) * 4
          rgba[i] = Math.round(((c & 31) * 255) / 31)
          rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
          rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
          rgba[i + 3] = 255
        }
      }
    }
    files.push({ name: `badge-${b}.png`, data: encodePngRgba(16, 16, rgba), rgba })
  }
  return files
}
