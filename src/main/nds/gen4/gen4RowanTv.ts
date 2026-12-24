// Émission de télé de Platine (après le discours, avant la chambre) : images et texte lus dans la ROM du joueur.
// Quatre couches, de l'arrière vers l'avant : le plateau, le texte, les lignes de l'écran qui défilent, le poste.
import { textW, write } from '../../../shared/dsImg'
import type { RowanTvArt } from '../../../shared/rowanTv'
import { unpacked, type NdsRom } from '../ndsRom'
import { ARCHIVES } from './gen4Maps'
import { readGen4Text } from './gen4Text'
import { readFonts, toFontData } from './gen4UiFont'
import { canvas, chars, cssColor, drawScreen, fill, palette, readScreen, type Img } from './gen4UiGfx'

const ARCHIVE = 'demo/intro/intro_tv.narc'
// rang -> forme attendue (dessins, cartes de tuiles, couleurs)
const SHAPE: Record<number, string> = { 1: 'RGCN', 2: 'RGCN', 4: 'RCSN', 5: 'RCSN', 6: 'RLCN', 7: 'RCSN', 8: 'RGCN', 9: 'RLCN' }
const DARK = 7 // assombrissement de la console, sur 16, à partir de la 3e banque de couleurs

// La banque de l'émission : une seule réplique de sept lignes, la citation puis une ligne vide puis l'annonce.
function tvText(rom: NdsRom): string[] | null {
  const found = rom.narc(ARCHIVES.text).flatMap((bank) => {
    if (bank.readUInt16LE(0) !== 1) return []
    const lines = readGen4Text(bank)[0].split('\n')
    return lines.length === 7 && lines[0].startsWith('“') && lines[3] === '' ? [lines] : []
  })
  return found.length === 1 ? found[0] : null
}

function art(rom: NdsRom): RowanTvArt<Img> | null {
  const arc = rom.narc(ARCHIVE).map((b) => unpacked(b))
  if (Object.entries(SHAPE).some(([n, kind]) => arc[+n]?.toString('latin1', 0, 4) !== kind)) return null
  const lines = tvText(rom)
  if (!lines) return null
  const pal = palette(arc[6]).slice()
  pal.set(palette(arc[9]).subarray(32 * 4, 256 * 4), 32 * 4)
  for (let i = 32 * 4; i < pal.length; i++) if (i % 4 < 3) pal[i] = (pal[i] * (16 - DARK)) >> 4
  const layer = (tiles: number, map: number, h = 192, eightBits = false): Img =>
    drawScreen(canvas(256, h), readScreen(arc[map]), { chars: chars(arc[tiles]), pal, eightBits }, 0, 0, 32, h / 8)

  const back = canvas(256, 192)
  fill(back, 0, 0, 256, 192, [0, 0, 0])
  drawScreen(back, readScreen(arc[7]), { chars: chars(arc[8]), pal, eightBits: true })

  const fonts = readFonts(rom)
  const font = toFontData(fonts.system).data
  const tone = { ink: cssColor(fonts.textPalette, 15), shadow: cssColor(fonts.textPalette, 2), paper: null }
  const widest = Math.max(...lines.map((l) => textW(font, l)))
  const text = canvas(256, 192)
  lines.forEach((l, i) => write(text, font, l, (256 - widest) >> 1, ((192 - lines.length * 16) >> 1) + i * 16, tone))

  return { back, text, lines: layer(2, 5, 256), frame: layer(1, 4) }
}

/** null si la ROM n'a pas l'émission : on va alors droit à la chambre. */
export function buildRowanTv(rom: NdsRom): RowanTvArt<Img> | null {
  try {
    return art(rom)
  } catch (e) {
    console.warn('émission d’ouverture illisible', e)
    return null
  }
}
