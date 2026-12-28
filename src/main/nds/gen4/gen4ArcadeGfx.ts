// Images de la roulette de l'Arcade : les deux cadres, puis les cases et le curseur (36 animations). Les archives
// sont reconnues à la suite de leurs fichiers ; le rang des couleurs a été choisi à l'œil sur le rendu.
import { canvas, type Img } from '../../../shared/dsImg'
import type { ArcadeArt } from '../../../shared/sinnohArcade'
import { dsPng } from '../dsSprites'
import { unpacked, type NdsRom } from '../ndsRom'
import { readNanr } from './gen4BattleTrainers'
import { findArchive } from './gen4FactoryGfx'
import { cellImage, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

const ANIMS = 36
const TILES = 32832 // tuiles d'un écran entier : la 3e image de ce poids est celle de la roulette
const PALETTE = 552
const BOARD_PALETTE = 5 // 6e jeu de 256 couleurs du fond
const CELL_PALETTE = 4 // 5e jeu de couleurs des images

const magic = (b: Buffer): string => b.toString('latin1', 0, 4)

/** Banque de couleurs de la première pièce d'une pose (le découpage commun ne la garde pas). */
function bankOf(cells: Buffer, index: number): number {
  const count = cells.readUInt16LE(24)
  const stride = cells.readUInt16LE(26) & 1 ? 16 : 8
  const at = 24 + cells.readUInt32LE(28)
  const oam = at + count * stride + cells.readUInt32LE(at + index * stride + 4)
  return cells.readUInt16LE(oam + 4) >> 12
}

function boards(rom: NdsRom): Pick<ArcadeArt, 'board' | 'wheel'> {
  const files = findArchive(rom, 150, 250, 'GSSSGSSSSSSSSSG').map(unpacked)
  const whole = files.flatMap((f, i) => (magic(f) === 'RGCN' && f.length === TILES ? [i] : []))
  const k = whole[2]
  const pals = files.filter((f) => magic(f) === 'RLCN' && f.length === PALETTE)
  if (k === undefined || pals.length <= BOARD_PALETTE) throw new Error('Arcade de Combat : cadres introuvables')
  const paint = { chars: chars(files[k]), pal: palette(pals[BOARD_PALETTE]) }
  const draw = (i: number): string => dsPng(drawScreen(canvas(256, 192), readScreen(files[i]), paint))
  return { board: draw(k - 4), wheel: draw(k - 3) }
}

function tiles(rom: NdsRom): ArcadeArt['tiles'] {
  const files = findArchive(rom, 40, 100, 'GNEGNENENENEGNE').map(unpacked)
  const n = files.findIndex((f) => magic(f) === 'RNAN' && f.readUInt16LE(24) === ANIMS)
  const pals = files.filter((f) => magic(f) === 'RLCN')
  if (n < 1 || pals.length <= CELL_PALETTE) throw new Error('Arcade de Combat : cases introuvables')
  const pal = palette(pals[CELL_PALETTE])
  const cells = files[n + 1]
  const picture = (pose: number): { url: string; x: number; y: number } => {
    const img: Img & { x: number; y: number } = cellImage(cells, files[n - 1], pal, pose, bankOf(cells, pose))
    return { url: dsPng(img), x: img.x, y: img.y }
  }
  return readNanr(files[n]).map((s) => s.frames.map((f) => picture(f.pose)))
}

const cache = new WeakMap<NdsRom, ArcadeArt>()

export function arcadeArt(rom: NdsRom): ArcadeArt {
  let got = cache.get(rom)
  if (!got) cache.set(rom, (got = { ...boards(rom), tiles: tiles(rom) }))
  return got
}
