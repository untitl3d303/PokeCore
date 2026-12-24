// Générique de HeartGold : même écriture que celui de Platine, dans une banque un peu plus longue. La ROM garde le titre
// des deux versions en tête : seul le premier (celle du joueur) est montré.
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, chars, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import { creditPages, type CreditsPage } from '../gen4/gen4Ending'
import { ARCHIVES } from '../gen4/gen4Maps'
import { readGen4Text } from '../gen4/gen4Text'

const isTitle = (s: string): boolean => /^\{ff00:1\}/.test(s) && s.includes('Version')

export function hgssCredits(rom: NdsRom): CreditsPage[] {
  for (const bank of rom.narc(ARCHIVES.text)) {
    if (bank.readUInt16LE(0) < 250) continue
    let texts: string[]
    try {
      texts = readGen4Text(bank)
    } catch {
      continue
    }
    if (isTitle(texts[0]) && isTitle(texts[1]) && texts.some((t) => t.includes('Ken Sugimori'))) return creditPages([texts[0], ...texts.slice(2)])
  }
  return []
}

// Fonds du générique : six thèmes, chacun fait d'un cadre (au milieu blanc) posé sur sa teinte.
const PICTURES = 'a/2/6/3'
const PALETTE = 4
const TILES = 5
const SCREENS = 7 // douze cartes de tuiles : (cadre, teinte) six fois

export function hgssEndingViews(rom: NdsRom): Img[] {
  const arc = rom.narc(PICTURES).map((b) => unpacked(b))
  const paint = { chars: chars(arc[TILES]), pal: palette(arc[PALETTE]) }
  const draw = (i: number): Img => drawScreen(canvas(256, 192), readScreen(arc[i]), paint)
  return Array.from({ length: 6 }, (_, k) => {
    const frame = draw(SCREENS + 2 * k)
    const tint = draw(SCREENS + 2 * k + 1)
    const d = frame.rgba
    for (let p = 0; p < d.length; p += 4) if (!d[p + 3] || (d[p] > 244 && d[p + 1] > 244 && d[p + 2] > 244)) d.set(tint.rgba.subarray(p, p + 4), p)
    return frame
  })
}
