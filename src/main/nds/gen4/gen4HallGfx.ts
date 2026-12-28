// Grille des types du Hall de Combat (Platine et HeartGold) : images de la ROM.
import { canvas } from '../../../shared/dsImg'
import type { HallArt } from '../../../shared/sinnohHall'
import { dsPng } from '../dsSprites'
import { unpacked, type NdsRom } from '../ndsRom'
import { findArchive } from './gen4FactoryGfx'
import { chars, drawScreen, palette, readScreen } from './gen4UiGfx'

// Rangs dans l'archive des fonds de la zone (les mêmes dans les deux jeux) ; les palettes forment un bloc à la fin,
// la grille a la sixième. La couleur grise des cases fermées est la quatrième banque (supposé).
const TILES = 23
const MAP = 24
const PALETTE = 5
const GRAY_BANK = 3

const cache = new WeakMap<NdsRom, HallArt | null>()

const magic = (b: Buffer | undefined): string => (b ? unpacked(b).toString('latin1', 0, 4) : '')

export function hallArt(rom: NdsRom): HallArt | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  try {
    const bg = findArchive(rom, 150, 250, 'GSSSGSSSSSSSSSG')
    const first = bg.findIndex((b) => {
      try {
        return magic(b) === 'RLCN'
      } catch {
        return false
      }
    })
    if (first < 0 || magic(bg[TILES]) !== 'RGCN' || magic(bg[MAP]) !== 'RCSN') throw new Error('grille absente')
    const map = readScreen(bg[MAP])
    // quatre cases pareilles sur la première rangée : c'est bien la grille
    for (let x = 0; x < 8; x++) if ([8, 16, 24].some((dx) => (map.at(x, 1) & 0x3ff) !== (map.at(x + dx, 1) & 0x3ff))) throw new Error('grille inattendue')
    const paint = { chars: chars(bg[TILES]), pal: palette(bg[first + PALETTE]) }
    const png = (bank?: number): string => dsPng(drawScreen(canvas(256, 192), map, { ...paint, bank }))
    got = { grid: png(), gray: png(GRAY_BANK) }
  } catch {
    got = null
  }
  cache.set(rom, got)
  return got
}
