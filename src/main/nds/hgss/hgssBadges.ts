// Les 16 badges de la carte de dresseur de HeartGold : une image commune (16 poses de face, toutes les 14 poses),
// une palette par badge de Johto ; ceux de Kanto gardent la seconde banque de la palette de la planche.
import type { NdsRom } from '../ndsRom'
import { archive, cellImage, palette, type Img } from '../gen4/gen4UiGfx'

const CASE = 'a/0/4/9'
const CHARS = 46
const CELLS = 58
const SHEET_PALETTE = 30
const JOHTO_PALETTES = 32 // une par badge, la banque 0 = badge bien astiqué
const POSES = 14

/** `n` : 0 à 7 Johto, 8 à 15 Kanto. */
export function readHgssBadge(rom: NdsRom, n: number): Img {
  const arc = archive(rom, [CASE], 78, { [SHEET_PALETTE]: 'RLCN', [JOHTO_PALETTES + 7]: 'RLCN', [CHARS]: 'RGCN', [CELLS]: 'RECN' })
  const kanto = n >= 8
  return cellImage(arc[CELLS], arc[CHARS], palette(arc[kanto ? SHEET_PALETTE : JOHTO_PALETTES + n]), n * POSES, kanto ? 1 : 0)
}
