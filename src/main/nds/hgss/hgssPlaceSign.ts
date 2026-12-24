// Panneau d'entrée d'une zone de HeartGold : le décor de la ROM (17 x 4 tuiles) et le nom écrit avec sa police.
import type { NdsRom } from '../ndsRom'
import { readFont, fontArchive, type DsGlyphs } from '../gen4/gen4UiFont'
import { blit, canvas, chars, paint, palette, tile4, type Img } from '../gen4/gen4UiGfx'
import { hgssAreaIcons } from './hgssMaps'

const SIGNS = 'a/1/6/3' // décors en paires : morceaux puis palette
const WIDE = 17
const HIGH = 4
const TEXT_CENTER = 132
const INK = 1
const SHADOW = 2

/** Largeur d'un texte avec la police des écrans. */
const textWidth = (font: DsGlyphs, text: string): number => [...text].reduce((w, c) => w + (font.widths.get(c) ?? 0), 0)

function write(dst: Img, font: DsGlyphs, text: string, x: number, y: number, pal: Uint8Array): void {
  for (const c of text) {
    const glyph = font.glyphs.get(c)
    if (glyph)
      for (let i = 0; i < 256; i++) {
        const v = Number(glyph[i])
        const px = x + (i % 16)
        const py = y + (i >> 4)
        if ((v === 1 || v === 2) && px < dst.width && py < dst.height) dst.rgba.set(pal.subarray((v === 1 ? INK : SHADOW) * 4, (v === 1 ? INK : SHADOW) * 4 + 4), (py * dst.width + px) * 4)
      }
    x += font.widths.get(c) ?? 0
  }
}

/** `rom` = la vue de hgssArt (police rangée comme à Sinnoh). null : la zone n'a pas de panneau. */
export function hgssPlaceSign(rom: NdsRom, zone: number, name: string): Img | null {
  const style = hgssAreaIcons(rom)[zone] ?? 0
  if (!style || !rom.files.has(SIGNS)) return null
  const files = rom.narc(SIGNS)
  const tiles = chars(files[(style - 1) * 2])
  const pal = palette(files[(style - 1) * 2 + 1])
  const out = canvas(WIDE * 8, HIGH * 8)
  // la première tuile est vide : le panneau commence à la suivante
  for (let i = 0; i < WIDE * HIGH; i++) blit(out, paint(tile4(tiles, i + 1), 8, pal), (i % WIDE) * 8, Math.floor(i / WIDE) * 8)
  const font = readFont(fontArchive(rom)[0])
  const text = name.replace(/'/g, '’')
  write(out, font, text, Math.floor((TEXT_CENTER - textWidth(font, text)) / 2) + 4, 8, pal)
  return out
}
