// Montre de Platine : écrans et poses des applis en plus, lus dans poketch.narc (rangs des fichiers « supposés »).
import type { WatchArt, WatchSprite } from '../../../shared/sinnohWatchArt'
import { canvas, cellImage, chars, drawScreen, drawTile, fill, readScreen, type Img } from './gen4UiGfx'

/** Thème de couleur de la montre : 16 couleurs par thème dans la palette ; absent ou trop court = le premier. */
export function watchTheme(pal: Uint8Array, theme = 0): Uint8Array {
  const at = theme * 64
  return theme > 0 && theme < 8 && at + 64 <= pal.length ? pal.slice(at, at + 64) : pal.slice(0, 64)
}

const BACK = 4
type MoreScreens = Pick<WatchArt['screens'], 'memo' | 'counter' | 'analog' | 'link' | 'coin' | 'calendar' | 'dotart' | 'roulette' | 'kitchen' | 'color'>

export function gen4WatchAppMore(w: Buffer[], pal: Uint8Array): { screens: MoreScreens; more: WatchArt['more'] } {
  const back = [...pal.subarray(BACK * 4, BACK * 4 + 3)]
  const sheet = (tiles: number): { chars: Buffer; pal: Uint8Array; bank: number } => ({ chars: chars(w[tiles]), pal, bank: 0 })
  const lcd = (width = 256, height = 192): Img => {
    const c = canvas(width, height)
    fill(c, 0, 0, width, height, back)
    return c
  }
  const screen = (map: number, tiles: number): Img => drawScreen(lcd(), readScreen(w[map]), sheet(tiles))
  // une pose absente donne une image vide : l'appli reste utilisable
  const cell = (cells: number, tiles: number, n: number): WatchSprite => {
    try {
      const { x, y, ...img } = cellImage(w[cells], w[tiles], pal, n)
      return { img, x, y }
    } catch {
      return { img: canvas(1, 1), x: 0, y: 0 }
    }
  }
  const cells = (c: number, t: number, count: number): WatchSprite[] => Array.from({ length: count }, (_, i) => cell(c, t, i))

  // calendrier : chiffres et mois sont des tuiles de la planche 111
  const cal = sheet(111)
  const block = (first: number, width: number, height: number, step: number): Img => {
    const out = lcd(width * 8, height * 8)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) drawTile(out, cal, first + y * step + x, x * 8, y * 8)
    return out
  }
  const square = (tile: number): Img => {
    const out = lcd(16, 16)
    for (let i = 0; i < 4; i++) drawTile(out, cal, tile, (i & 1) * 8, (i >> 1) * 8)
    return out
  }
  return {
    screens: {
      memo: screen(31, 30), counter: screen(43, 44), analog: screen(26, 23), link: screen(95, 96), coin: screen(53, 54),
      calendar: screen(110, 111), dotart: lcd(), roulette: screen(85, 86), kitchen: screen(90, 91), color: screen(65, 66)
    },
    more: {
      hands: cells(27, 29, 2),
      counter: cells(45, 47, 2),
      coin: cells(55, 57, 3),
      memo: cells(33, 32, 4),
      link: cells(97, 99, 11),
      roulette: cells(87, 89, 7),
      kitchen: cells(92, 94, 12),
      slider: cell(67, 69, 0),
      calendar: {
        box: cell(112, 114, 0),
        marked: square(143),
        unmarked: square(131),
        months: [0, 4, 8, 24, 28, 32, 48, 52, 56, 72, 76, 80].map((t) => block(t, 4, 2, 12)),
        digits: [96, 120].map((first) => Array.from({ length: 10 }, (_, d) => block(first + d, 1, 2, 12)))
      }
    }
  }
}
