// Générique de Sinnoh : texte du générique de la ROM DS, découpé en pages, et ses quatre vues de Bonaugure (héros ou héroïne).
import { unpacked, type NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { canvas, chars, drawScreen, palette, readScreen, type Img } from './gen4UiGfx'

const PER_PAGE = 8

// Vues : carte commune, puis 4 images et 4 palettes par personnage.
const SCREEN = 86
const HERO = [
  { chars: 87, palette: 91 },
  { chars: 95, palette: 99 }
]

export interface CreditsPage {
  title: string
  names: string
}

/** Pages du générique : une rubrique et ses noms (les codes de couleur et de position de la console sont retirés). */
export function creditPages(messages: string[]): CreditsPage[] {
  const pages: CreditsPage[] = []
  let title = ''
  let names: string[] = []
  const push = (): void => {
    if (title || names.length) pages.push({ title, names: names.join('\n') })
    names = []
  }
  for (const raw of messages) {
    const heading = /\{ff00:[12]\}/.test(raw)
    const line = raw.replace(/\{[^}]*\}/g, '').trim()
    if (!line) continue
    if (heading) {
      if (names.length) push()
      else if (title) {
        title = `${title}\n${line}`
        continue
      }
      title = line
    } else {
      names.push(line)
      if (names.length === PER_PAGE) push()
    }
  }
  push()
  return pages
}

export function readGen4Credits(rom: NdsRom): CreditsPage[] {
  const banks = rom.narc(TEXT_ARCHIVE)
  for (const bank of banks) {
    let texts: string[]
    try {
      texts = readGen4Text(bank)
    } catch {
      continue
    }
    if (texts.length > 200 && texts.length < 300 && texts.some((t) => t.includes('Ken Sugimori'))) return creditPages(texts)
  }
  return []
}

export function readGen4EndingViews(rom: NdsRom, girl: boolean): Img[] {
  const arc = rom.narc('graphic/ending.narc').map((b) => unpacked(b))
  const who = HERO[girl ? 1 : 0]
  const screen = readScreen(arc[SCREEN])
  return [0, 1, 2, 3].map((i) =>
    drawScreen(canvas(256, 192), screen, { chars: chars(arc[who.chars + i]), pal: palette(arc[who.palette + i]), eightBits: true })
  )
}
