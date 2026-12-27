// Annonce d'un lieu (a/0/8/3) : un fond à pois montré à travers deux formes biaisées (haut et bas de l'écran), la
// saison en bas à droite et le signe du lieu devant son nom.
import type { NdsRom } from '../ndsRom'
import { canvas, chars, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import { cell } from './gen5Cells'
import type { UnysPlaceArt } from '../../../shared/unysPlace'
import { files } from './gen5Screens'

// écran, couleurs, tuiles de la blanche (la noire a les trois premiers)
const [SCREEN_CHARS, SCREEN_PAL, SCREEN] = [3, 4, 5]
const [CELLS, TILES, SEASON_PAL, TEXT_PAL] = [7, 8, 9, 10]
const [ICON_CELLS, ICON_PAL] = [24, 26]
const FIRST_ICON = 13 // puis un signe tous les 4 fichiers

export function gen5PlaceArt(rom: NdsRom): UnysPlaceArt<Img> {
  const arc = files(rom, 'a/0/8/3', 121)
  const screen = canvas(256, 192)
  drawScreen(screen, readScreen(arc[SCREEN]), { chars: chars(arc[SCREEN_CHARS]), pal: palette(arc[SCREEN_PAL]) })
  // la forme sert de fenêtre : on ne voit du fond que ce qu'elle couvre
  const window = (index: number, y: number, h: number): Img => {
    const shape = cell(arc[CELLS], arc[TILES], arc[TEXT_PAL], index)
    const out = canvas(256, h)
    for (let at = 0; at < 256 * h; at++) {
      const k = at * 4
      if (shape.img.rgba[k + 3]) out.rgba.set(screen.rgba.subarray((y * 256 + at) * 4, (y * 256 + at) * 4 + 4), k)
    }
    return out
  }
  const ink = palette(arc[TEXT_PAL])
  const css = (i: number): string => '#' + [0, 1, 2].map((k) => ink[i * 4 + k].toString(16).padStart(2, '0')).join('')
  const icons: Record<number, Img> = {}
  for (let m = FIRST_ICON; m < arc.length; m += 4) if (arc[m].toString('latin1', 0, 4) === 'RGCN' && arc[m].length === arc[FIRST_ICON].length) icons[m - 2] = cell(arc[ICON_CELLS], arc[m], arc[ICON_PAL]).img
  return {
    top: window(0, 0, 40),
    bottom: window(1, 160, 32),
    seasons: [2, 3, 4, 5].map((i) => cell(arc[CELLS], arc[TILES], arc[SEASON_PAL], i).img),
    icons,
    ink: { ink: css(15), shadow: css(2), paper: null }
  }
}
