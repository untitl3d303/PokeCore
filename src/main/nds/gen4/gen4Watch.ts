// Montre de Platine : écrans, chiffres et icônes de l'équipe lus dans la ROM (couleurs du premier thème).
import type { WatchArt } from '../../../shared/sinnohWatch'
import type { NdsRom } from '../ndsRom'
import { iconIndex } from './gen4Icons'
import { gen4WatchAppMore, watchTheme } from './gen4WatchAppMore'
import { gen4WatchApps } from './gen4WatchApps'
import { archive, canvas, cellImage, chars, drawScreen, drawTile, fill, palette, readScreen, type Img } from './gen4UiGfx'

const FILES = 126
const ICONS = 547
const ICON_AT = 7 // première icône de créature, après les palettes
const EGG = 494
const DARK = 1
const BACK = 4
const MID = 8
const INK = 15
const ICON_SHADES = [DARK, MID, INK, BACK] // du plus sombre au plus clair

const files = (rom: NdsRom): Buffer[] => archive(rom, ['poketch.narc'], FILES, { 0: 'RLCN', 14: 'RGCN', 15: 'RCSN' })
const color = (pal: Uint8Array, i: number): number[] => [...pal.subarray(i * 4, i * 4 + 3)]

export function gen4Watch(rom: NdsRom, theme = 0): WatchArt {
  const w = files(rom)
  const pal = watchTheme(palette(w[0]), theme)
  const paint = (file: number): { chars: Buffer; pal: Uint8Array; bank: number } => ({ chars: chars(w[file]), pal, bank: 0 })
  const lcd = (): Img => {
    const c = canvas(256, 192)
    fill(c, 0, 0, 256, 192, color(pal, BACK))
    return c
  }
  const digitMap = readScreen(w[25])
  const digits = Array.from({ length: 10 }, (_, d) => {
    const out = canvas(32, 72)
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 4; x++) drawTile(out, paint(23), digitMap.at((d % 8) * 4 + x, (d < 8 ? 0 : 9) + y), x * 8, y * 8)
    return out
  })
  const cell = (cells: number, tiles: number, n: number): { img: Img; x: number; y: number } => {
    const { x, y, ...img } = cellImage(w[cells], w[tiles], pal, n)
    return { img, x, y }
  }
  const party = lcd()
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) drawTile(party, paint(106), 5, x * 8, y * 8)
  const apps = gen4WatchApps(rom, w, pal)
  const extra = gen4WatchAppMore(w, pal)
  return {
    ...apps.art,
    screens: { clock: drawScreen(lcd(), readScreen(w[24]), paint(23)), steps: drawScreen(lcd(), readScreen(w[48]), paint(49)), party, ...apps.screens, ...extra.screens },
    more: extra.more,
    digits,
    small: Array.from({ length: 10 }, (_, d) => cell(3, 2, d)),
    reset: cell(50, 52, 0),
    dark: color(pal, DARK), mid: color(pal, MID), ink: color(pal, INK), back: color(pal, BACK)
  }
}

/** Icône d'équipe en quatre teintes de l'écran ; 0 = oeuf. `form` : forme de l'espèce (lettre de Zarbi). */
export function gen4WatchIcon(rom: NdsRom, species: number, form = 0, theme = 0): Img | null {
  const icons = archive(rom, ['pl_poke_icon.narc'], ICONS, { 0: 'RLCN' })
  const file = icons[ICON_AT + (species ? iconIndex(species, form) : EGG)]
  if (!file || species < 0 || species > EGG) return null
  const pal = watchTheme(palette(files(rom)[0]), theme)
  const iconPal = palette(icons[0])
  const data = chars(file)
  const out = canvas(32, 32)
  for (let t = 0; t < 16; t++)
    for (let p = 0; p < 64; p++) {
      const v = (data[t * 32 + (p >> 1)] >> ((p & 1) * 4)) & 15
      if (!v) continue
      const [r, g, b] = color(iconPal, v).map((c) => c >> 3)
      const shade = Math.min(3, ((r * 76 + g * 151 + b * 29) >> 8) >> 3)
      out.rgba.set([...color(pal, ICON_SHADES[shade]), 255], (((t >> 2) * 8 + (p >> 3)) * 32 + (t & 3) * 8 + (p & 7)) * 4)
    }
  return out
}
