import { decompressLz77 } from '@shared/lz77'
import { findRuns, lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Images de l'oeuf, lues dans la ROM (rien n'est copié dans le projet) :
// - sa grande image 64x64 : l'entrée n° 412 (espèce « oeuf ») de la table des images de face, palette = entrée 412 de la table des palettes ;
// - l'animation d'éclosion : 4 images 32x32 (intact, 3 fissures) puis 4 éclats 8x8, rangés NON compressés juste derrière
//   la palette de l'oeuf (copie brute de 32 octets dans le code de la pension) ; on retrouve cette palette par son contenu.
const EGG = 412
const HATCH_BYTES = 4 * 512 // 4 images de 16 tuiles
const SHARD_BYTES = 4 * 32 // 4 tuiles

export interface EggGfx {
  files: { name: string; data: Buffer }[]
}

function findTables(r: Reader): { front: number; pal: number } | null {
  const isPic = (p: number): boolean => lzSize(r, r.u32(p)) > 0 && r.u16(p + 4) === 0x800
  const isPal = (p: number): boolean => {
    const n = lzSize(r, r.u32(p))
    return n >= 0x20 && n <= 0x80 && n % 0x20 === 0 && r.u16(p + 6) === 0
  }
  const front = findRuns(r, 8, isPic, EGG + 1)[0]
  const pal = findRuns(r, 8, isPal, EGG + 1).find((s) => r.u16(s.start + EGG * 8 + 4) === EGG)
  return front && pal ? { front: front.start, pal: pal.start } : null
}

// Tuiles 4 bits -> RGBA ; `tw` tuiles par ligne de l'image finale ; l'indice 0 est transparent.
function render(tiles: Uint8Array, pal: Uint8Array, w: number, h: number, tw: number): Buffer {
  const out = Buffer.alloc(w * h * 4)
  for (let t = 0; t < tiles.length / 32; t++) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const byte = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        const c = (pal[ci * 2] ?? 0) | ((pal[ci * 2 + 1] ?? 0) << 8)
        const i = (((Math.floor(t / tw) * 8 + y) * w) + (t % tw) * 8 + x) * 4
        out[i] = Math.round(((c & 31) * 255) / 31)
        out[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
        out[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
        out[i + 3] = 255
      }
    }
  }
  return out
}

export function extractEgg(r: Reader): EggGfx | null {
  const t = findTables(r)
  if (!t) return null
  const pal = decompressLz77(r.rom, r.off(r.u32(t.pal + EGG * 8)))
  if (pal.length < 32) return null
  const files: EggGfx['files'] = []
  const pic = decompressLz77(r.rom, r.off(r.u32(t.front + EGG * 8)))
  files.push({ name: 'egg-front.png', data: encodePngRgba(64, 64, render(pic, pal, 64, 64, 8)) })
  // palette brute dans la ROM : suivie de l'animation d'éclosion (4 images) puis des éclats
  const raw = Buffer.from(pal.subarray(0, 32))
  const at = r.rom.indexOf(raw)
  if (at >= 0 && at + 32 + HATCH_BYTES + SHARD_BYTES <= r.rom.length) {
    const tiles = r.rom.subarray(at + 32, at + 32 + HATCH_BYTES)
    const sheet = Buffer.alloc(128 * 32 * 4)
    for (let f = 0; f < 4; f++) {
      const fr = render(tiles.subarray(f * 512, (f + 1) * 512), pal, 32, 32, 4)
      for (let y = 0; y < 32; y++) fr.copy(sheet, (y * 128 + f * 32) * 4, y * 128, (y + 1) * 128)
    }
    files.push({ name: 'egg-hatch.png', data: encodePngRgba(128, 32, sheet) })
    const shards = r.rom.subarray(at + 32 + HATCH_BYTES, at + 32 + HATCH_BYTES + SHARD_BYTES)
    files.push({ name: 'egg-shard.png', data: encodePngRgba(32, 8, render(shards, pal, 32, 8, 4)) })
  }
  return { files }
}
