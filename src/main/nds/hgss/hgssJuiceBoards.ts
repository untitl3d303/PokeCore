// Pokéathlon dans la ROM : prix des Cartes Mémo, carte demandée par chaque ligne de données, et les écrans des
// données, des médailles et des records. `rom` = la vue rendue par asGen4.
import { ATHLON_STATS } from '../../../shared/johtoAthlon'
import { CARD_COUNT, CARD_FIRST_DS, CARD_GROUP, DATA_LINES } from '../../../shared/johtoAthlonView'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { creatureIcon } from '../gen4/gen4Icons'
import { readGen4Text } from '../gen4/gen4Text'
import { readFonts } from '../gen4/gen4UiFont'
import { writeDiplomaText } from '../gen4/gen4Diploma'
import { blit, canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from '../gen4/gen4UiGfx'
import { hgssArt } from './hgssArt'
import { readMainCode } from './hgssRom'

const ART = 'a/1/7/7' // images des records du Pokéathlon (numéro supposé, rendu vérifié)
const TEXT_BANK = 277 // lignes de l'écran des données (contenu vérifié)

/** Prix des 27 cartes : lots de six (objet, prix) terminés par 0xFFFF. */
export function findCardPrices(code: Buffer): number[] | null {
  const prices: number[] = []
  for (let first = 0; first < CARD_COUNT; first += CARD_GROUP) {
    const count = Math.min(CARD_GROUP, CARD_COUNT - first)
    let found: number[] | null = null
    for (let at = 0; !found && at + count * 4 + 2 <= code.length; at += 2) {
      let ok = code.readUInt16LE(at + count * 4) === 0xffff
      for (let i = 0; ok && i < count; i++) ok = code.readUInt16LE(at + i * 4) === CARD_FIRST_DS + first + i
      if (ok) found = Array.from({ length: count }, (_, i) => code.readUInt16LE(at + i * 4 + 2))
    }
    if (!found) return null
    prices.push(...found)
  }
  return prices
}

/** Carte (1 à 27, 0 = aucune) de chacune des lignes : 32 octets où chaque carte figure une fois. */
export function findCardLines(code: Buffer): number[] | null {
  for (let at = 0; at + 32 <= code.length; at++) {
    if (code[at] || code[at + 6] || code[at + 29] || code[at + 30] || code[at + 31]) continue
    const seen = new Set<number>()
    for (let i = 1; i < 29; i++) if (i !== 6 && code[at + i] >= 1 && code[at + i] <= CARD_COUNT) seen.add(code[at + i])
    if (seen.size === CARD_COUNT) return [...code.subarray(at, at + 29)]
  }
  return null
}

const cached = <T>(make: (rom: NdsRom) => T): ((rom: NdsRom) => T) => {
  const done = new WeakMap<NdsRom, T>()
  return (rom) => {
    if (!done.has(rom)) done.set(rom, make(rom))
    return done.get(rom)!
  }
}

export const cardPrices = cached((rom) => findCardPrices(readMainCode(rom)))
export const cardLines = cached((rom) => {
  for (let i = 0; i < overlayCount(rom); i++) {
    const found = findCardLines(readOverlay(rom, i))
    if (found) return found
  }
  return null
})

type Write = (text: string, x: number, y: number) => void

// fond (`screen`, avec ses images et couleurs juste avant) et écriture en blanc
function page(rom: NdsRom, screen: number, chr: number, pal: number): { img: Img; files: Buffer[]; ink: Write; white: Write } {
  const files = rom.narc(ART)
  const img = canvas(256, 192)
  drawScreen(img, readScreen(files[screen]), { chars: chars(files[chr]), pal: palette(files[pal]) })
  const fonts = readFonts(hgssArt(rom))
  const pale = new Uint8Array(fonts.textPalette)
  pale.set([255, 255, 255, 255], 4)
  pale.set([64, 72, 96, 255], 8)
  return {
    img,
    files,
    ink: (text, x, y) => writeDiplomaText(img, fonts.system, fonts.textPalette, text, x, y),
    white: (text, x, y) => writeDiplomaText(img, fonts.system, pale, text, x, y)
  }
}

/** Les trois écrans de données : `owned(carte)` et `value(ligne)` viennent de la partie. */
export function dataImage(rom: NdsRom, kind: number, owned: (card: number) => boolean, value: (line: number) => number): string | null {
  const lines = cardLines(rom)
  if (!lines || !(kind >= 0 && kind < DATA_LINES.length)) return null
  const texts = readGen4Text(rom.narc('msgdata/pl_msg.narc')[TEXT_BANK])
  const { img, white } = page(rom, 35, 34, 33)
  for (let i = 0; i < DATA_LINES[kind]; i++) {
    const line = kind * 10 + i
    const card = lines[line]
    const y = 16 + i * 16
    if (card && !owned(card - 1)) {
      white(texts[3], 16, y)
      continue
    }
    white(texts[line + 4] ?? '', 16, y)
    const n = Math.min(9999999, value(line))
    const shown = line === 9 ? `${Math.min(999, Math.floor(n / 60))}:${String(n % 60).padStart(2, '0')}` : String(n)
    white(shown, 240 - shown.length * 7, y)
  }
  return pngUrl(img).split(',')[1]
}

// ordre des cinq médailles dans les images : Vitesse, Force, Endurance, Saut, Habileté (supposé)
const MEDAL_STATS = ['speed', 'power', 'stamina', 'jump', 'skill']

/** Cinq monstres par page, leur icône et leurs médailles (`has` dans l'ordre de ATHLON_STATS). */
export function medalImages(rom: NdsRom, title: string, rows: { species: number; name: string; has: boolean[] }[]): string[] {
  const pages: string[] = []
  for (let first = 0; first < Math.max(1, rows.length); first += 5) {
    const { img, files, ink, white } = page(rom, 53, 52, 51)
    ink(title, 12, 6)
    rows.slice(first, first + 5).forEach((row, i) => {
      const y = 40 + i * 28
      const icon = creatureIcon(hgssArt(rom), row.species)
      if (icon) blit(img, icon, 4, y - 20)
      white(row.name, 40, y - 8)
      MEDAL_STATS.forEach((stat, m) => {
        if (!row.has[(ATHLON_STATS as readonly string[]).indexOf(stat)]) return
        const medal = cellImage(files[6], files[5], palette(files[4]), m * 4, 0)
        blit(img, medal, 128 + m * 26 + medal.x, y + medal.y)
      })
    })
    pages.push(pngUrl(img).split(',')[1])
  }
  return pages
}

/** Un tableau des cinq meilleurs scores par parcours, sur les cinq rangs de la ROM. */
export function courseImages(rom: NdsRom, names: string[], scores: number[][]): string[] {
  return names.map((name, course) => {
    const { img, ink } = page(rom, 54, 52, 51)
    ink(name, 16, 8)
    for (let rank = 0; rank < 5; rank++) ink(String(scores[course]?.[rank] ?? '---'), 80 + rank * 8, 38 + rank * 32)
    return pngUrl(img).split(',')[1]
  })
}
