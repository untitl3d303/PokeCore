// Les 8 badges de Sinnoh, lus dans l'écran des badges de la ROM DS : une pose par badge, une palette par badge.
import type { NdsRom } from '../ndsRom'
import { archive, cellImage, palette, type Img } from './gen4UiGfx'

const PALETTES = 16 // palette du 1er badge ; les 7 autres suivent
const CHARS = 33
const CELLS = 44
// La palette a 4 bancs, du plus brillant au plus terni ; un badge tout juste gagné prend le 2e (éclat normal).
const NEW_SHINE = 1

const caseArc = (rom: NdsRom): Buffer[] =>
  archive(rom, ['trainer_case.narc'], 66, { [PALETTES]: 'RLCN', [PALETTES + 7]: 'RLCN', [CHARS]: 'RGCN', [CELLS]: 'RECN' })

export function readGen4Badge(rom: NdsRom, n: number): Img {
  const arc = caseArc(rom)
  return cellImage(arc[CELLS], arc[CHARS], palette(arc[PALETTES + n]), n, NEW_SHINE)
}
