// Police en pixels du cadre de PV (step 495) : « System » de Windows (Fonts\vgasys.fon), lue sur le PC du joueur.
// Un .fon est un petit exécutable 16 bits (en-tête NE) dont les ressources de type police (0x8008) sont des FNT :
// en-tête, table des caractères (largeur + position), puis l'image de chaque caractère rangée par bandes de 8 pixels.
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { PixelFont, PixelGlyph } from '@shared/pixelFont'

const RT_FONT = 0x8008

export function parseFnt(f: Buffer): PixelFont | null {
  if (f.length < 0x76) return null
  const version = f.readUInt16LE(0)
  if (version !== 0x200 && version !== 0x300) return null
  const h = f.readUInt16LE(0x58)
  const first = f[0x5f]
  const last = f[0x60]
  const table = version === 0x300 ? 0x94 : 0x76
  const entry = version === 0x300 ? 6 : 4
  const glyphs: Record<number, PixelGlyph> = {}
  for (let c = first; c <= last; c++) {
    const e = table + (c - first) * entry
    if (e + entry > f.length) return null
    const w = f.readUInt16LE(e)
    const at = version === 0x300 ? f.readUInt32LE(e + 2) : f.readUInt16LE(e + 2)
    const rows: string[] = []
    for (let y = 0; y < h; y++) {
      let r = ''
      for (let x = 0; x < w; x++) r += ((f[at + (x >> 3) * h + y] ?? 0) >> (7 - (x & 7))) & 1 ? '1' : '0'
      rows.push(r)
    }
    glyphs[c] = { w, rows }
  }
  return { h, glyphs }
}

// Toutes les polices d'un fichier .fon (en-tête MZ puis NE, table des ressources).
export function parseFon(b: Buffer): PixelFont[] {
  if (b.length < 0x40 || b.toString('latin1', 0, 2) !== 'MZ') return []
  const ne = b.readUInt32LE(0x3c)
  if (ne + 0x40 > b.length || b.toString('latin1', ne, ne + 2) !== 'NE') return []
  let p = ne + b.readUInt16LE(ne + 0x24)
  const shift = b.readUInt16LE(p)
  p += 2
  const out: PixelFont[] = []
  while (p + 8 <= b.length) {
    const type = b.readUInt16LE(p)
    if (!type) break
    const count = b.readUInt16LE(p + 2)
    p += 8
    for (let i = 0; i < count; i++, p += 12) {
      if (type !== RT_FONT) continue
      const font = parseFnt(b.subarray(b.readUInt16LE(p) << shift))
      if (font) out.push(font)
    }
  }
  return out
}

let cached: Promise<PixelFont | null> | null = null

// null si le fichier manque (autre système, Windows sans polices bitmap) : le cadre garde alors une police normale.
export function loadHudFont(): Promise<PixelFont | null> {
  cached ??= readFile(join(process.env.WINDIR ?? 'C:\\Windows', 'Fonts', 'vgasys.fon'))
    .then((b) => parseFon(b)[0] ?? null)
    .catch(() => null)
  return cached
}
