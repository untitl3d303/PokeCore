// Émission de télé d'ouverture de Sinnoh : assemblage d'une image à partir des couches lues dans la ROM.
import { blit, canvas, type Img } from './dsImg'

export interface RowanTvArt<I> {
  back: I // plateau, 256x192
  text: I // réplique, 256x192
  lines: I // lignes de l'écran, 256x256 : elles défilent
  frame: I // poste de télé, 256x192
}

const SHOWN = 4 // poids des lignes sur 16
/** Vitesse de défilement des lignes, en pixels par seconde (un pixel toutes les quatre images de la console). */
export const TV_SCROLL = 7.5

/** `scroll` : décalage des lignes en pixels ; `light` : 0 (noir) à 1. */
export function composeTv(art: RowanTvArt<Img>, scroll: number, light = 1): Img {
  const out = blit(blit(canvas(256, 192), art.back, 0, 0), art.text, 0, 0)
  const s = Math.floor(scroll)
  for (let y = 0; y < 192; y++) {
    const from = ((y + s) % art.lines.height) * art.lines.width
    for (let x = 0; x < 256; x++) {
      const i = (from + x) * 4
      if (!art.lines.rgba[i + 3]) continue
      const o = (y * 256 + x) * 4
      for (let c = 0; c < 3; c++) out.rgba[o + c] = (art.lines.rgba[i + c] * SHOWN + out.rgba[o + c] * (16 - SHOWN)) >> 4
    }
  }
  blit(out, art.frame, 0, 0)
  if (light < 1) for (let i = 0; i < out.rgba.length; i++) if (i % 4 < 3) out.rgba[i] = out.rgba[i] * light
  return out
}
