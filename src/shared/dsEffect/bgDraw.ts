// Dessin du fond plein écran d'une animation DS (couche BG 3) dans un tableau RGBA (logique pure) : palettes
// (animation de palette, fondu), décalage, vague ligne par ligne comme l'interruption de ligne du jeu.
// Écran large : la carte de 512 pixels se répète, comme sur la console quand elle défile.
import { sinIdx } from './fx'
import type { DsEffectBg } from './bundle'
import type { Fade, Wave } from './vmScreen'
import { fxMul } from './vmTween'

const FIRST_PAL = 8

/** Fondu de palette du jeu : chaque composante 5 bits va vers la cible de evy/16. */
export function fade555(c: number, evy: number, to: number): number {
  let out = 0
  for (const sh of [0, 5, 10]) {
    const a = (c >> sh) & 31
    const b = (to >> sh) & 31
    out |= (a + (((b - a) * evy) >> 4)) << sh
  }
  return out
}

const to8 = (v: number): number => ((v & 31) * 255 + 15) / 31

/** Couleurs RGBA (256 x 4) du fond : palette du fichier, rangée animée posée sur la palette 8, fondu. */
export function bgPalette(
  bg: DsEffectBg,
  palAnim: { file: number; row: number } | null,
  palColors: Record<number, Uint16Array>,
  fade: Fade | null
): Uint8Array {
  const c = new Uint16Array(256)
  c.set(bg.colors.subarray(0, 256))
  const anim = palAnim ? palColors[palAnim.file] : undefined
  if (anim && palAnim) {
    const from = (palAnim.row - FIRST_PAL) * 16
    if (from >= 0) c.set(anim.subarray(from, from + 16), 0)
  }
  const out = new Uint8Array(256 * 4)
  for (let i = 0; i < 256; i++) {
    const v = fade && fade.shown ? fade555(c[i], fade.shown, fade.color) : c[i]
    out[i * 4] = to8(v)
    out[i * 4 + 1] = to8(v >> 5)
    out[i * 4 + 2] = to8(v >> 10)
    out[i * 4 + 3] = 255
  }
  return out
}

/** Amplitude de la vague à son image courante (montée, descente), comme la table refaite par le jeu. */
export function waveAmplitude(w: Wave): number {
  const step = w.fadeFrames > 0 ? Math.trunc((w.amplitude * 4096) / (w.fadeFrames * 4096)) : w.amplitude
  const n = w.counter - 1 // image traitée par la tâche du jeu avant l'incrément
  const fadeIn = w.fadeMode === 1 || w.fadeMode === 3
  const fadeOut = w.fadeMode === 2 || w.fadeMode === 3
  if (fadeOut && n > w.frames - w.fadeFrames) return fxMul(step, (w.frames - n) * 4096)
  if (fadeIn) return fxMul(step, Math.min(n, w.fadeFrames - 1) * 4096)
  return w.amplitude
}

/** Décalage de la vague pour chaque ligne de l'écran DS (192 lignes). */
export function waveTable(w: Wave): Int16Array {
  const amp = waveAmplitude(w)
  const lines = w.horizontal ? 192 : 256
  const step = Math.floor((0xffff * w.step) / 360) & 0xffff
  const table = new Int16Array(lines)
  let angle = 0
  for (let i = 0; i < lines; i++) {
    table[i] = fxMul(sinIdx(angle), amp) >> 12
    angle = (angle + step) & 0xffff
  }
  const out = new Int16Array(192)
  for (let y = 0; y < 192; y++) out[y] = table[(y + w.shift + 1) % lines]
  return out
}

/**
 * Dessine le fond dans out (largeur outW, hauteur outH en pixels DS) ; left = abscisse DS du bord gauche de out
 * (négative en écran large). x, y : décalage de la couche ; wave : vague en cours.
 */
export function drawBg(
  out: Uint8ClampedArray,
  outW: number,
  outH: number,
  left: number,
  bg: DsEffectBg,
  pal: Uint8Array,
  x: number,
  y: number,
  wave: Wave | null
): void {
  const table = wave ? waveTable(wave) : null
  const { w, h, px } = bg
  for (let r = 0; r < outH; r++) {
    const dx = table && wave?.horizontal ? table[r % 192] : 0
    const dy = table && !wave?.horizontal ? table[r % 192] : 0
    const sy = (((r + y + dy) % h) + h) % h
    const row = sy * w
    let o = r * outW * 4
    for (let c = 0; c < outW; c++, o += 4) {
      const sx = (((c + left + x + dx) % w) + w) % w
      const i = px[row + sx]
      if (i === 0xff) {
        out[o + 3] = 0
        continue
      }
      out[o] = pal[i * 4]
      out[o + 1] = pal[i * 4 + 1]
      out[o + 2] = pal[i * 4 + 2]
      out[o + 3] = 255
    }
  }
}
