// Dessin commun aux deux scènes d'Unys (évolution et éclosion) : sprite de 96 pixels, voile de couleur, particules de
// la ROM vues par la caméra en perspective de la scène, boîte de texte.
import { blit, cut, wrapDs, write, type Img } from './dsImg'
import { drawSystem, stamp } from './gen4Effect/draw'
import type { ParticleSystem } from './dsEffect/particles'
import type { UnysKit } from './unysMenus'

export const TAN = Math.tan((20 * Math.PI) / 180) // demi-ouverture de la caméra des deux scènes

/** Sprite ramené dans un carré de 96 pixels (centré). */
export function square(src: Img): Img {
  const out: Img = { width: 96, height: 96, rgba: new Uint8Array(96 * 96 * 4) }
  const k = Math.min(1, 96 / Math.max(src.width, src.height))
  stamp(out, src, { x: 48, y: 48, sx: k, sy: k })
  return out
}

/** Voile d'une couleur (255 blanc, 0 noir) sur l'image, de 0 à 1. */
export function veil(img: Img, value: number, amount: number): void {
  if (amount <= 0) return
  for (let i = 0; i < img.rgba.length; i += 4) for (let c = 0; c < 3; c++) img.rgba[i + c] += (value - img.rgba[i + c]) * Math.min(1, amount)
}

export const mon = (img: Img, src: Img, white: number, y = 96, dx = 0): void =>
  stamp(img, src, { x: 128 + dx, y, tint: white > 0 ? { color: 0x7fff, amount: Math.min(1, white) } : null })

/** Particules : caméra à 13 unités, objectif de la scène. */
export function sparks(img: Img, sys: ParticleSystem): void {
  drawSystem(img, sys, false, (v) => {
    const k = 96 / TAN / Math.max(1, 13 - v[2])
    return [128 + v[0] * k, 96 - v[1] * k]
  })
}

/** Boîte de texte du bas avec le cadre des menus. */
export function talk(img: Img, { art, font }: UnysKit, frame: Img, message: string): void {
  if (!message) return
  for (let y = 144; y < 192; y += 8)
    for (let x = 0; x < 256; x += 8) blit(img, cut(frame, x === 0 ? 0 : x === 248 ? 16 : 8, y === 144 ? 0 : y === 184 ? 16 : 8, 8, 8), x, y)
  wrapDs(font, message, 236).slice(0, 2).forEach((l, i) => write(img, font, l, 10, 153 + i * 16, art.ink))
}

/** Cases « oui / non » au-dessus de la boîte de texte. */
export const YES_NO = { x: 184, y: 96, w: 64, h: 24 }

export function drawYesNo(img: Img, { art, font }: UnysKit, frame: Img, labels: string[], yes: boolean, print: typeof write): void {
  for (let row = 0; row < 2; row++) {
    const y = YES_NO.y + row * YES_NO.h
    for (let j = 0; j < YES_NO.h; j += 8)
      for (let i = 0; i < YES_NO.w; i += 8)
        blit(img, cut(frame, i === 0 ? 0 : i === YES_NO.w - 8 ? 16 : 8, j === 0 ? 0 : j === YES_NO.h - 8 ? 16 : 8, 8, 8), YES_NO.x + i, y + j)
    print(img, font, (row === 0) === yes ? `> ${labels[row]}` : labels[row], YES_NO.x + 10, y + 5, art.ink)
  }
}

/** Décor de la scène sur une image noire ; `play` : avancée du mouvement, `loop` : images écoulées. */
export type Stage = (img: Img, play: number, loop: number) => void

export function base(stage: Stage, play: number, loop: number): Img {
  const out: Img = { width: 256, height: 192, rgba: new Uint8Array(256 * 192 * 4) }
  for (let i = 3; i < out.rgba.length; i += 4) out.rgba[i] = 255
  stage(out, play, loop)
  return out
}
