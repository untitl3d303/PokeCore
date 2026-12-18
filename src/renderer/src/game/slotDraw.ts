// Dessin d'une image de la machine à sous (240x160), dans l'ordre de la console :
// fond, écran numérique (fiche d'aide ouverte : retiré par la console, rejoué à la fermeture), fond des rouleaux, symboles
// (sprites priorité 3), meuble (fond 2), cache des rouleaux (fond 3, mélangé 9/16),
// chiffres des jetons et du gain, éclair du compteur Pikachu (sprites priorité 2).
import { SYMBOL_H, symbolAtRest, type SlotGfxMeta } from '@shared/slotMachine'
import type { SlotGame } from '@shared/slotGame'
import { boltAngle, type SlotMenuLayer } from './slotMenuLayer'
import type { SlotDisplayLayer } from './slotDisplayLayer'
import { drawReelTime, type RtImages } from './slotReelTimeLayer'

export interface SlotImages {
  menu: HTMLImageElement
  overlay: HTMLImageElement
  info: HTMLImageElement | null
  symbols: HTMLImageElement
  digits: HTMLImageElement
  bolt: HTMLImageElement | null
  live: SlotMenuLayer // meuble redessiné à chaque image (lumières, lignes misées, boutons, compteur)
  display: SlotDisplayLayer | null // écran numérique (scènes INSERT, STOP, WIN...)
  reelTime: RtImages | null // fenêtre Reel Time (Pikachu, rouleau de chiffres)
}

const css = (c: number): string => `rgb(${Math.round(((c & 31) * 255) / 31)},${Math.round((((c >> 5) & 31) * 255) / 31)},${Math.round((((c >> 10) & 31) * 255) / 31)})`

function drawNumber(ctx: CanvasRenderingContext2D, im: HTMLImageElement, xs: number[], y: number, n: number): void {
  let mult = 1
  for (const x of xs) {
    const d = Math.floor((n % (mult * 10)) / mult)
    ctx.drawImage(im, d * 8, 0, 8, 16, x - 4, y - 8, 8, 16)
    mult *= 10
  }
}

export function drawSlot(ctx: CanvasRenderingContext2D, g: SlotGame, gfx: SlotGfxMeta, im: SlotImages, showInfo: boolean): void {
  ctx.imageSmoothingEnabled = false
  // fond de l'écran, écran numérique, puis fond blanc des rouleaux devant lui (le texte qui passe dessous disparaît)
  ctx.fillStyle = css(gfx.reelBg.length ? gfx.screen : gfx.backdrop)
  ctx.fillRect(0, 0, 240, 160)
  if (im.display && !showInfo) ctx.drawImage(im.display.draw(g.disp), 0, 0)
  ctx.fillStyle = css(gfx.backdrop)
  for (const b of gfx.reelBg) ctx.fillRect(b.x, b.y, b.w, b.h)
  // 5 symboles par rouleau (un tous les 24 pixels sur 120), centre y = 28 + décalage
  for (let reel = 0; reel < 3; reel++) {
    for (let j = 0; j < 120; j += SYMBOL_H) {
      const d = (g.reels.px[reel] + j) % 120
      const sym = symbolAtRest(g.rules, g.reels, reel, Math.floor(d / SYMBOL_H))
      ctx.drawImage(im.symbols, sym * 32, 0, 32, 32, gfx.reelX[reel] - 16, g.shock[reel] + 28 + d - 16, 32, 32)
    }
  }
  if (showInfo && im.info) ctx.drawImage(im.info, 0, 0)
  else {
    ctx.drawImage(im.live.draw(g), 0, 0)
    ctx.globalAlpha = 9 / 16
    ctx.drawImage(im.overlay, 0, 0)
    ctx.globalAlpha = 1
  }
  drawNumber(ctx, im.digits, gfx.digits.credit, gfx.digits.y, g.coins)
  drawNumber(ctx, im.digits, gfx.digits.payout, gfx.digits.y, g.payout)
  // éclair qui tourne au-dessus de sa case (centre 8 * n + 20, 20 ; n = case à partir de 1)
  const b = g.fx.bolt
  if (b && im.bolt && !showInfo) {
    ctx.save()
    ctx.translate(8 * (b.cell + 1) + 20, 20)
    ctx.rotate(boltAngle(b.t))
    ctx.drawImage(im.bolt, -4, -4)
    ctx.restore()
  }
  // fenêtre Reel Time par-dessus tout le reste
  if (g.rtFrame && im.reelTime && gfx.reelTime && !showInfo) drawReelTime(ctx, g.rtFrame, gfx.reelTime, im.reelTime)
}
