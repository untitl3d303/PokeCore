// Message du mur des salles cachées des Ruines d'Alpha : la fenêtre du jeu (images) et la police aux lettres de ces
// {#Mon}, lues dans la ROM HeartGold. L'archive et la banque de textes sont reconnues à leur forme.
import { unpacked, type NdsRom } from '../ndsRom'
import { parseNarc } from '../narc'
import { readGen4Text } from '../gen4/gen4Text'
import { openGen4Sound } from '../gen4/gen4Sound'
import { fontArchive, readFont } from '../gen4/gen4UiFont'
import { canvas, chars, drawScreen, palette, pngUrl, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { UnownHint } from '../../../shared/johtoScenes'

const UNOWN_FONT = 3
const WINDOW = { x: 72, y: 80, w: 112, h: 16 } // fenêtre du texte : 14 x 2 tuiles
const FILL = 9
const INK = 15
const SHADE = 14

const kind = (b: Buffer): string => unpacked(b).toString('latin1', 0, 4)

/** Archive des décors animés : un modèle 3D d'abord, puis deux fenêtres (couleurs, tuiles, carte) en 12 à 17. */
export function hintArchive(rom: NdsRom): Buffer[] | null {
  for (const [name, [from, to]] of rom.files) {
    if (!name.startsWith('a/') || rom.read(from, 4).toString('latin1') !== 'NARC') continue
    try {
      const files = parseNarc(rom.read(from, to - from))
      if (files.length < 60 || kind(files[0]) !== 'BMD0') continue
      if ([12, 13, 14, 15, 16, 17].every((i) => kind(files[i]) === ['RLCN', 'RGCN', 'RCSN'][i % 3])) return files
    } catch {
      // fichier illisible : ce n'est pas elle
    }
  }
  return null
}

/** Les quatre messages, un par salle : quatre textes courts en capitales. */
export function hintTexts(rom: NdsRom): string[] | null {
  for (const bank of rom.narc('msgdata/pl_msg.narc')) {
    if (bank.length > 200 || bank.length < 4 || bank.readUInt16LE(0) !== 4) continue
    const t = readGen4Text(bank)
    if (t.every((s) => /^[A-Z][A-Z ]{1,11}$/.test(s))) return t
  }
  return null
}

/** Écran 256 x 192 : la fenêtre de pierre et le message `n` centré dedans. */
export function hintScreen(rom: NdsRom, n: number): Img | null {
  const files = hintArchive(rom)
  const text = hintTexts(rom)?.[n]
  if (!files || !text) return null
  const pal = palette(files[15])
  const img = drawScreen(canvas(256, 192), readScreen(files[17]), { chars: chars(files[16]), pal })
  const put = (x: number, y: number, c: number): void => img.rgba.set([...pal.subarray(c * 4, c * 4 + 3), 255], (y * img.width + x) * 4)
  for (let y = 0; y < WINDOW.h; y++) for (let x = 0; x < WINDOW.w; x++) put(WINDOW.x + x, WINDOW.y + y, FILL)
  const font = readFont(fontArchive(rom)[UNOWN_FONT])
  const letters = [...text]
  let at = WINDOW.x + ((WINDOW.w - letters.reduce((s, c) => s + (font.widths.get(c) ?? 0), 0)) >> 1)
  for (const c of letters) {
    const px = font.glyphs.get(c)
    const width = font.widths.get(c) ?? 0
    if (px) for (let y = 0; y < WINDOW.h; y++) for (let x = 0; x < width; x++) {
      const v = px[y * 16 + x]
      if (v === '1' || v === '2') put(at + x, WINDOW.y + y, v === '1' ? INK : SHADE)
    }
    at += width
  }
  return img
}

export function johtoUnownHint(rom: NdsRom, n: number): UnownHint | null {
  const img = hintScreen(rom, n)
  return img && { image: pngUrl(img), sound: openGen4Sound(rom)?.id('SEQ_SE_DP_SELECT') ?? -1 }
}
