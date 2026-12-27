// Carte de Johto et Kanto (celle de l'appareil de poche) : couleurs, tuiles 8 bits et carte 512 x 512
// de l'archive a/1/4/2. Contrairement aux autres cartes de tuiles, les entrées se suivent ligne par ligne
// sur toute la largeur.
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, cellImage, chars, cut, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'

const ARCHIVE = 'a/1/4/2'
const COUNT = 31
const PALETTE = 6
const TILES = 7
const SCREEN = 8

/** L'image au plus juste : la région n'occupe que le haut de la carte. */
export function hgssRegionMap(rom: NdsRom): Img {
  const arc = rom.narc(ARCHIVE)
  if (arc.length !== COUNT) throw new Error(`archive inattendue : ${ARCHIVE}`)
  const s = readScreen(arc[SCREEN])
  const entries = unpacked(arc[SCREEN]).subarray(36)
  const linear = { width: s.width, height: s.height, at: (x: number, y: number) => entries.readUInt16LE((y * s.width + x) * 2) }
  const full = drawScreen(canvas(s.width * 8, s.height * 8), linear, { chars: chars(arc[TILES]), pal: palette(arc[PALETTE]), eightBits: true }, 0, 0, s.width, s.height)
  // Sous la carte, après une ligne vide, viennent les vignettes du zoom.
  const used = (x: number, y: number): boolean => full.rgba[(y * full.width + x) * 4 + 3] > 0
  let h = 0
  while (h < full.height && Array.from({ length: full.width }, (_, x) => x).some((x) => used(x, h))) h++
  let w = full.width
  while (w > 0 && !Array.from({ length: h }, (_, y) => y).some((y) => used(w - 1, y))) w--
  return cut(full, 0, 0, w, h)
}

// Repères de la carte de l'appareil (archive voisine) : cadre du curseur, tête du héros ou de l'héroïne.
const MARKS = 'a/1/4/4'

export function hgssMapMarks(rom: NdsRom, girl: boolean): { cursor: Img; player: Img } {
  const arc = rom.narc(MARKS)
  if (arc.length !== 70) throw new Error(`archive inattendue : ${MARKS}`)
  const cell = (index: number): Img => cellImage(arc[2], arc[1], palette(arc[0]), index)
  return { cursor: cell(0), player: cell(girl ? 3 : 2) }
}
