// Lancer de Ball de Blanc 2 : les poses de la Ball (a/0/9/4, secousses comprises) et ses particules (a/0/0/6).
import { unpacked, type NdsRom } from '../ndsRom'
import { readNanr } from '../gen4/gen4BattleTrainers'
import { cell } from './gen5Cells'
import type { Img } from '../gen4/gen4UiGfx'
import type { Placed } from '../../../shared/unysMenus'
import type { UnysBallData } from '../../../shared/unysCapture'

const CELLS = 231
const ANIMS = 232
const CHERISH = 16
const DREAM = 25

/** `ball` : numéro du jeu (1 Master ... 16 Mémoire, 25 Rêve). */
export function gen5BallArt(rom: NdsRom, ball: number): UnysBallData<Placed<Img>> {
  const art = rom.narc('a/0/9/4')
  const spas = rom.narc('a/0/0/6')
  if (art.length !== 267 || spas.length !== 739) throw new Error('archives de combat inattendues')
  const sprite = ball === DREAM ? 17 : ball
  const [cells, anims, tiles, pal] = [CELLS, ANIMS, sprite * 2 + 231, sprite * 2 + 232].map((n) => unpacked(art[n]))
  const sequences = readNanr(anims).map((s) => s.frames.map((f) => ({ pose: f.pose, frames: f.duration })))
  const count = Math.max(...sequences.flat().map((f) => f.pose)) + 1
  const b = ball - 1
  const flash = ball === DREAM ? 16 : ball >= CHERISH ? 3 : b
  const spa = (n: number): Uint8Array => new Uint8Array(unpacked(spas[n]))
  return {
    poses: Array.from({ length: count }, (_, i) => cell(cells, tiles, pal, i)),
    sequences,
    spas: { fly: spa(48 + 4 * b), trap: spa(49 + 4 * b), glow: spa(46 + 4 * b), flash: spa(29 + flash), burst: spa(3 + b), stars: spa(28) }
  }
}
