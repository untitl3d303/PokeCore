// Roulette (Émeraude) : une image de l'écran (240 x 160) = fond, roue, sprites de priorité 2, grille, sprites de priorité 1,
// cadre de sélection, fondu d'ouverture / de fermeture. Le texte est posé par l'écran (cases HTML).
import type { RouletteGame } from '@shared/rouletteGame'
import { drawGrid, drawGridRect, drawWheel, fillBackdrop, framePalette, SCREEN_H, SCREEN_W, type RouletteRes } from './rouletteDrawBg'
import { collectSprites, drawSprites } from './rouletteDrawSprites'

export { buildRouletteRes, SCREEN_H, SCREEN_W, type RouletteRes } from './rouletteDrawBg'

// Luminosité de l'image : 16 images de fondu à l'ouverture et à la fermeture.
function brightness(g: RouletteGame): number {
  if (g.phase === 'fadeIn') return Math.min(1, g.timer / 16)
  if (g.phase === 'fadeOut') return Math.max(0, 1 - g.timer / 16)
  return g.phase === 'end' ? 0 : 1
}

export function drawRoulette(out: Uint8ClampedArray, g: RouletteGame, res: RouletteRes, frame: number): void {
  const pal = framePalette(res, g, frame)
  fillBackdrop(out, res, pal)
  drawWheel(out, res, pal, g)
  const sprites = collectSprites(g, res)
  drawSprites(out, res, sprites, 2)
  drawGrid(out, res, pal, g)
  drawSprites(out, res, sprites, 1)
  drawGridRect(out, res, pal, g)
  const k = brightness(g)
  if (k < 1) for (let i = 0; i < SCREEN_W * SCREEN_H * 4; i++) if (i % 4 < 3) out[i] *= k
}
