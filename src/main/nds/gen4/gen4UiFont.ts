// Polices de la 4e génération : glyphes 16x16 en 2 bits, une largeur par glyphe ; glyphe n = caractère n+1.
import { gameCode, type FontData } from '../../../shared/battleUi'
import type { NdsRom } from '../ndsRom'
import { archive, chars, cssColor, palette } from './gen4UiGfx'
import { decodeChars } from './gen4Text'

export const fontArchive = (rom: NdsRom): Buffer[] => archive(rom, ['graphic/pl_font.narc'], 8, { 4: 'RGCN', 6: 'RLCN', 7: 'RLCN' })

export interface DsGlyphs {
  widths: Map<string, number>
  glyphs: Map<string, string> // 256 valeurs : 0 rien, 1 encre, 2 ombre, 3 fond
}

/** Les 256 pixels du glyphe de rang g : 0 rien, 1 encre, 2 ombre, 3 fond. */
function glyphPixels(blob: Buffer, g: number): number[] {
  const px = new Array<number>(256).fill(0)
  for (let t = 0; t < 4; t++)
    for (let y = 0; y < 8; y++) {
      const row = blob.readUInt16LE(16 + g * 64 + t * 16 + y * 2)
      for (let x = 0; x < 8; x++) {
        // Dans chaque octet, le pixel de gauche est dans les bits hauts.
        const byte = x < 4 ? row >> 8 : row & 0xff
        px[((t >> 1) * 8 + y) * 16 + (t & 1) * 8 + x] = (byte >> (6 - (x & 3) * 2)) & 3
      }
    }
  return px
}

const ARROW = 287 // caractère « ▶ »
/** HeartGold écrit la flèche des menus avec sa police (Platine en a une image) : 8x16, fond transparent. */
export function fontArrow(rom: NdsRom): Uint8Array {
  const px = glyphPixels(fontArchive(rom)[0], ARROW - 1)
  return Uint8Array.from({ length: 128 }, (_, i) => px[(i >> 3) * 16 + (i & 7)] % 3)
}

export function readFont(blob: Buffer): DsGlyphs {
  const widthsAt = blob.readUInt32LE(4)
  const count = blob.readUInt32LE(8)
  if (blob.readUInt32LE(0) !== 16 || blob[14] !== 2 || blob[15] !== 2 || widthsAt !== 16 + count * 64 || widthsAt + count > blob.length)
    throw new Error('police DS invalide')
  const out: DsGlyphs = { widths: new Map(), glyphs: new Map() }
  for (let g = 0; g < count; g++) {
    const ch = decodeChars([g + 1])
    if (ch.length !== 1 || out.widths.has(ch)) continue
    out.widths.set(ch, blob[widthsAt + g])
    out.glyphs.set(ch, glyphPixels(blob, g).join(''))
  }
  return out
}

// Caractères que la table de l'interface sait désigner : tous sauf ceux qu'elle remplacerait par leur lettre de base.
const coded = (ch: string): boolean => {
  const code = gameCode(ch)
  if (ch === ' ') return true
  const base = ch.normalize('NFD')[0]
  return code !== 0 && (base === ch || code !== gameCode(base))
}

/**
 * Même format que la police de la ROM GBA (indices de `gameCode`), pour que l'affichage existant s'en serve.
 * Le fond (3) devient transparent. Un caractère sans code GBA (ou dont le code est pris) va dans `extra`, après la case 255.
 */
export function toFontData(font: DsGlyphs): { data: FontData } {
  const data: FontData = { widths: new Array(256).fill(0), glyphs: new Array(256).fill('0'.repeat(256)) }
  const taken = new Set<number>()
  const extra: Record<string, number> = {}
  // Les guillemets français partagent leur case avec les anglais : on sert les français d'abord.
  const order = [...font.glyphs].sort(([a], [b]) => Number('«»'.includes(b)) - Number('«»'.includes(a)))
  for (const [ch, glyph] of order) {
    let code = gameCode(ch)
    if (!coded(ch) || taken.has(code)) extra[ch] = code = data.widths.length
    else taken.add(code)
    data.widths[code] = font.widths.get(ch)!
    data.glyphs[code] = glyph.replace(/3/g, '0')
  }
  data.extra = extra
  return { data }
}

export interface DsFonts {
  system: DsGlyphs // noms et nombres des écrans
  message: DsGlyphs // boîtes de dialogue
  subscreen: DsGlyphs // gros boutons de l'écran du bas
  digits: Buffer // tuiles 8x8 : chiffres puis symboles (0 rien, 1 encre, 2 ombre)
  textPalette: Uint8Array // couleurs de texte des fenêtres
  text: { ink: string; shadow: string; paper: string }
}

export function readFonts(rom: NdsRom): DsFonts {
  const arc = fontArchive(rom)
  const textPalette = palette(arc[6])
  return {
    system: readFont(arc[0]),
    message: readFont(arc[1]),
    subscreen: readFont(arc[2]),
    digits: chars(arc[4]),
    textPalette,
    text: { ink: cssColor(textPalette, 1), shadow: cssColor(textPalette, 2), paper: cssColor(textPalette, 15) }
  }
}
