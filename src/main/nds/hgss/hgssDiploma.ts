// Diplômes du {#Dex} de HeartGold (Johto, National) : images et textes de la ROM, un écran de 256 x 192.
// Archive, rangs et places des textes lus dans la décompilation : supposés, à vérifier en image.
import { unpacked, type NdsRom } from '../ndsRom'
import { ARCHIVES } from '../gen4/gen4Maps'
import { readGen4Text } from '../gen4/gen4Text'
import { readFonts } from '../gen4/gen4UiFont'
import { writeDiplomaText } from '../gen4/gen4Diploma'
import { canvas, chars, drawScreen, palette, pngUrl, readScreen } from '../gen4/gen4UiGfx'

export const HGSS_DIPLOMA_ZONE = 'T07R0203'
const ART = 'a/1/2/6'
const BANK = 4

/** Banque des diplômes : six phrases, la quatrième signée par le studio. */
function texts(rom: NdsRom): string[] {
  const banks = rom.narc(ARCHIVES.text)
  const fits = (b: Buffer | undefined): string[] | null => {
    if (!b || b.readUInt16LE(0) !== 6) return null
    const t = readGen4Text(b)
    return t[3].includes('GAME FREAK') ? t : null
  }
  const found = fits(banks[BANK]) ?? banks.map(fits).find((t) => t !== null)
  if (!found) throw new Error('textes des diplômes absents')
  return found
}

/** Les deux diplômes, PNG en base64, au nom du joueur. */
export function hgssDiplomaImages(rom: NdsRom, name: string): [string, string] {
  const a = rom.narc(ART).map((b) => unpacked(b))
  // images 0 à 5, palettes 6 à 11, cartes 12 à 17 : documents Johto, National, feuilles, puis leurs trois fonds
  const layer = (n: number): [ReturnType<typeof readScreen>, { chars: Buffer; pal: Uint8Array; bank: number }] => [readScreen(a[12 + n]), { chars: chars(a[n]), pal: palette(a[6 + n]), bank: 0 }]
  const t = texts(rom)
  const fonts = readFonts(rom)
  const build = (nat: number): string => {
    const img = canvas(256, 192)
    const [blank, back] = layer(3 + nat)
    drawScreen(img, blank, back)
    const [doc, ink] = layer(nat)
    drawScreen(img, doc, ink)
    const say = (text: string, x: number, y: number): void => writeDiplomaText(img, fonts.system, fonts.textPalette, text, x, y)
    say(t[0].replace(/\{[0-9a-f]+:[^}]*\}/, name), 48, 32)
    say(t[1 + nat], 64, 64)
    say(t[3], 138, 144)
    return pngUrl(img).split(',')[1]
  }
  return [build(0), build(1)]
}
