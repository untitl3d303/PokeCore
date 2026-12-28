// Jus de Noigrumes dans la ROM : tableau des goûts et jus du comptoir (trouvés par leur forme), textes et
// écran de la Boîte Noigrume. `rom` = la vue rendue par asGen4.
import { APRICORN_COUNT } from '../../../shared/johtoApricorns'
import type { Juice } from '../../../shared/johtoJuice'
import type { NdsRom } from '../ndsRom'
import { readGen4Text } from '../gen4/gen4Text'
import { readFonts } from '../gen4/gen4UiFont'
import { writeDiplomaText } from '../gen4/gen4Diploma'
import { blit, canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from '../gen4/gen4UiGfx'
import { hgssArt } from './hgssArt'
import { readMainCode } from './hgssRom'

const ART = 'a/2/1/8' // images de la Boîte Noigrume (numéro supposé, rendu vérifié)
export const JUICE_TEXT_BANK = 21 // textes de la Boîte Noigrume (contenu vérifié)

export interface StandJuice extends Juice {
  base: number // entre dans le prix
}

export interface JuiceTables {
  table: number[][] // [couleur][goût]
  stand: StandJuice[] // les cinq jus du comptoir
}

/** Cinq rangs (+a, -b) qui tournent, un rang tout négatif, un tout positif ; les jus suivent. */
export function findJuiceTables(code: Buffer): JuiceTables | null {
  for (let at = 0; at + 76 <= code.length; at++) {
    const a = code.readInt8(at)
    const b = code.readInt8(at + 1)
    if (a <= 0 || b >= 0) continue
    const table = Array.from({ length: APRICORN_COUNT }, (_, r) => Array.from({ length: 5 }, (_, f) => code.readInt8(at + r * 5 + f)))
    const turning = table.slice(0, 5).every((row, r) => row.every((v, f) => v === (f === r ? a : f === (r + 1) % 5 ? b : 0)))
    if (!turning || !table[5].every((v) => v < 0 && v === table[5][0]) || !table[6].every((v) => v > 0 && v === table[6][0])) continue
    const stand = Array.from({ length: 5 }, (_, i) => {
      const o = at + 36 + i * 8 // un octet de calage après le tableau
      return { base: code.readUInt16LE(o), mellow: code[o + 2], flavors: [...code.subarray(o + 3, o + 8)] }
    })
    return { table, stand }
  }
  return null
}

const tables = new WeakMap<NdsRom, JuiceTables | null>()

export function juiceTables(rom: NdsRom): JuiceTables | null {
  if (!tables.has(rom)) tables.set(rom, findJuiceTables(readMainCode(rom)))
  return tables.get(rom)!
}

const texts = new WeakMap<NdsRom, string[]>()

/** Phrase `n` de la Boîte Noigrume, les trous {..:rang} remplis par `args[rang]`. */
export function juiceText(rom: NdsRom, n: number, args: (string | number)[] = []): string {
  let t = texts.get(rom)
  if (!t) texts.set(rom, (t = readGen4Text(rom.narc('msgdata/pl_msg.narc')[JUICE_TEXT_BANK])))
  return (t[n] ?? '').replace(/\{[0-9a-f]+:(\d+)(?:,\d+)*\}/g, (_, i) => String(args[Number(i)] ?? ''))
}

// centres des sept cases de l'écran (les quatre de gauche, puis les trois de droite)
const SLOTS = [[26, 48], [26, 80], [26, 112], [26, 144], [74, 64], [74, 96], [74, 128]]

function sprite(files: Buffer[], dst: Img, cell: number, bank: number, x: number, y: number): void {
  const img = cellImage(files[9], files[8], palette(files[7]), cell, bank)
  blit(dst, img, x + img.x, y + img.y)
}

/** Écran de la Boîte : Noigrumes en poche, Shaker et verre (`glass` : 0 sans goût, 1 à 5, null sans jus). */
export function juiceBoxImage(rom: NdsRom, stock: number[], shaker: boolean, glass: number | null, inside: number): string {
  const files = rom.narc(ART)
  const img = canvas(256, 192)
  drawScreen(img, readScreen(files[5]), { chars: chars(files[4]), pal: palette(files[3]) })
  const fonts = readFonts(hgssArt(rom))
  const write = (text: string, x: number, y: number): void => writeDiplomaText(img, fonts.system, fonts.textPalette, text, x, y)
  stock.slice(0, APRICORN_COUNT).forEach((n, color) => {
    const [x, y] = SLOTS[color]
    // deux images alternent : rouge, bleu, rose / jaune, vert, blanc ; le noir prend la dernière teinte
    sprite(files, img, color === 6 ? 9 : 8 + (color % 2), color === 6 ? 4 : (color >> 1) + 1, x, y)
    write(String(n), x + (n > 9 ? 16 : 19), y + 1)
  })
  write(juiceText(rom, 0), 20, 8)
  if (shaker) sprite(files, img, 19, 5, 188, 90)
  if (glass !== null) sprite(files, img, 15, glass ? 4 + glass : 10, 188, 158)
  if (inside) write(`×${inside}`, 232, 90)
  return pngUrl(img).split(',')[1] // base64 seul, comme les images de carte
}

/** Fiche des performances du jour sur le fond de l'écran du haut ; une étoile = « * » de la police. */
export function juiceStarsImage(rom: NdsRom, title: string, lines: { label: string; stars: number }[]): string {
  const files = rom.narc(ART)
  const img = canvas(256, 192)
  drawScreen(img, readScreen(files[2]), { chars: chars(files[1]), pal: palette(files[0]) })
  const fonts = readFonts(hgssArt(rom))
  const write = (text: string, x: number, y: number): void => writeDiplomaText(img, fonts.system, fonts.textPalette, text, x, y)
  write(title, 24, 8)
  lines.forEach((line, i) => {
    write(line.label, 40, 32 + i * 18)
    write('*'.repeat(Math.max(0, line.stars)), 150, 32 + i * 18)
  })
  return pngUrl(img).split(',')[1] // base64 seul, comme les images de carte
}
