// Entrée animée des créatures (Émeraude) : ce que l'écran rejoue, une case par image de la console (60 par seconde).

/** [image (0 ou 1), décalage x, décalage y (pixels console), matrice écran -> image pa pb pc pd (8.8), force du fondu 0-16, couleur 15 bits, caché] */
export type MonTick = [number, number, number, number, number, number, number, number, number, number]

export interface MonAnims {
  // feuille 128x64 : les deux images de face ; `still` = la première seule, celle que la console montre au repos
  front: { sheet: string; still: string; ticks: MonTick[] }
  back: { sheet: string; ticks: MonTick[][]; natureMod: number[] } // image de dos 64x64 ; 3 mouvements selon la nature
}

export const AFFINE_SIZE = 128 // surface d'une image déformée sur la console : le double de l'image

// Image déformée comme le fait la console : chaque point de la surface 128x128 va chercher son point dans l'image 64x64
// par la matrice (au plus proche, sans lissage), puis le fondu de couleur est appliqué par composante de 5 bits.
export function drawTick(src: Uint8ClampedArray, srcW: number, tick: MonTick, out: Uint8ClampedArray): void {
  const [img, , , pa, pb, pc, pd, coeff, color, hidden] = tick
  out.fill(0)
  if (hidden) return
  const target = [color & 31, (color >> 5) & 31, (color >> 10) & 31]
  const half = AFFINE_SIZE / 2
  for (let y = -half; y < half; y++)
    for (let x = -half; x < half; x++) {
      const u = ((pa * x + pb * y) >> 8) + 32
      const v = ((pc * x + pd * y) >> 8) + 32
      if (u < 0 || v < 0 || u >= 64 || v >= 64) continue
      const s = (v * srcW + img * 64 + u) * 4
      if (!src[s + 3]) continue
      const d = ((y + half) * AFFINE_SIZE + x + half) * 4
      for (let k = 0; k < 3; k++) {
        const c = Math.round((src[s + k] * 31) / 255)
        out[d + k] = Math.round(((c + (((target[k] - c) * coeff) >> 4)) * 255) / 31)
      }
      out[d + 3] = 255
    }
}
