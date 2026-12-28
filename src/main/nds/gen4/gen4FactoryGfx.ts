// Images de l'écran de location de l'Usine de Combat (Platine et HeartGold). Les deux archives de la zone sont
// reconnues à la suite de leurs fichiers, pas à leur chemin.
import { canvas } from '../../../shared/dsImg'
import type { FactoryArt } from '../../../shared/sinnohFactory'
import { dsPng } from '../dsSprites'
import { unpacked, type NdsRom } from '../ndsRom'
import { cellImage, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

const BALL_CELL = 8 // la Ball du tapis dans les poses de l'écran

const kind = (b: Buffer): string => {
  try {
    return unpacked(b).toString('latin1', 0, 4)
  } catch {
    return ''
  }
}

// G : tuiles, S : carte, N : animation, E : poses
const LETTER: Record<string, string> = { RGCN: 'G', RCSN: 'S', RNAN: 'N', RECN: 'E', RLCN: 'L' }
const shape = (files: Buffer[], n: number): string => files.slice(0, n).map((f) => LETTER[kind(f)] ?? '?').join('')

export function findArchive(rom: NdsRom, min: number, max: number, want: string): Buffer[] {
  const seen = new Set<number>()
  for (const [path, [start]] of rom.files) {
    if (seen.has(start)) continue
    seen.add(start)
    const h = rom.read(start, 28)
    if (h.length < 28 || h.toString('latin1', 0, 4) !== 'NARC') continue
    const n = h.readUInt16LE(24)
    if (n < min || n > max) continue
    const files = rom.narc(path)
    if (shape(files, want.length) === want) return files
  }
  throw new Error('Usine de Combat : images introuvables')
}

const cache = new WeakMap<NdsRom, FactoryArt>()

export function factoryArt(rom: NdsRom): FactoryArt {
  let got = cache.get(rom)
  if (got) return got
  // fonds : la série de la salle (tuiles et 3 cartes), puis celle de l'écran (tuiles et 9 cartes)
  const bg = findArchive(rom, 150, 250, 'GSSSGSSSSSSSSSG')
  const obj = findArchive(rom, 40, 100, 'GNEGNENENENEGNE')
  const palettes = (files: Buffer[]): Buffer[] => files.filter((f) => kind(f) === 'RLCN')
  // palettes du 2e fond et des Balls (4e jeu de poses)
  const bgPal = palette(palettes(bg)[1])
  // Couches communes aux deux jeux : la roue, le tapis, puis le haut de la carte de la fiche (grand cadre ;
  // plus bas, la console masque cette couche)
  const paint = { chars: chars(bg[4]), pal: bgPal }
  const img = canvas(256, 192)
  for (const i of [7, 8]) drawScreen(img, readScreen(bg[i]), paint)
  drawScreen(img, readScreen(bg[10]), paint, 0, 0, 32, 11)
  const screen = dsPng(img)
  got = { back: screen, ball: dsPng(cellImage(obj[17], obj[15], palette(palettes(obj)[2]), BALL_CELL)) }
  cache.set(rom, got)
  return got
}
