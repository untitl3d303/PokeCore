// Le grand écran du stade : ce que la ROM donne pour présenter les deux dresseurs.
import { blit, canvas, type Img } from './dsImg'

export interface StadiumSide {
  face: Img | null
  name: string
  cls: string
}

export interface StadiumData {
  player: StadiumSide
  foe: StadiumSide
}

const [W, H] = [128, 80]
const PLAYER_BACK = [40, 88, 168]
const FOE_BACK = [168, 48, 56]
export const STADIUM_HEIGHT = H + 8

const zoom = (src: Img): Img => {
  const out = canvas(src.width * 2, src.height * 2)
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const at = ((y >> 1) * src.width + (x >> 1)) * 4
      out.rgba.set(src.rgba.subarray(at, at + 4), (y * out.width + x) * 4)
    }
  return out
}

/** Bandeau de 256 de large : joueur à gauche, adversaire à droite. mode 0 les deux, 1 le joueur, 2 l'adversaire. */
export function drawStadium(data: StadiumData, mode: number, text: ((out: Img, s: string, x: number, y: number) => void) | null): Img {
  const out = canvas(W * 2, STADIUM_HEIGHT)
  const panel = (side: StadiumSide, left: number, color: number[]): void => {
    for (let y = 4; y < H + 4; y++)
      for (let x = left + 2; x < left + W - 2; x++) {
        const edge = y < 6 || y >= H + 2 || x < left + 4 || x >= left + W - 4
        out.rgba.set(edge ? [248, 248, 248, 255] : [...color, 235], (y * out.width + x) * 4)
      }
    if (side.face) blit(out, zoom(side.face), left + 4, 0)
    text?.(out, side.cls, left + 8, 66)
    text?.(out, side.name, left + (side.face ? 70 : 8), 28)
  }
  if (mode !== 2) panel(data.player, 0, PLAYER_BACK)
  if (mode !== 1) panel(data.foe, W, FOE_BACK)
  return out
}
