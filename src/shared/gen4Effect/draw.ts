// Dessin logiciel d'une image de combat de Platine (256 x 192) : sert aux planches de contrôle et de repli
// sans carte graphique. Les particules sont rendues au plus simple (quadrilatères texturés).
import { drawParticles, type Mat43, type Quad } from '../dsEffect/particleDraw'
import type { ParticleSystem } from '../dsEffect/particles'
import type { Img } from '../dsImg'

export const VIEW = { width: 256, height: 192 }
const VIEW_MATRIX: Mat43 = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]]
const SCALE = 4096 / 172 // pixels par unité du monde

export interface Place {
  x: number // centre
  y: number
  sx?: number
  sy?: number
  rot?: number // degrés, sens horaire
  alpha?: number
  tint?: { color: number; amount: number } | null
  line?: (screenY: number) => number
  mosaic?: number
  rows?: [number, number] // lignes de l'image montrées (de, à)
  wave?: { phase: number; amplitude: number; step: number }
}

export const rgb555 = (c: number): [number, number, number] => [((c & 31) * 255) / 31, (((c >> 5) & 31) * 255) / 31, (((c >> 10) & 31) * 255) / 31]

/** Colle une image centrée en (x, y), avec échelle, rotation, transparence et teinte. */
export function stamp(dst: Img, src: Img, p: Place): void {
  const { x, y, sx = 1, sy = 1, rot = 0, alpha = 1, tint = null, wave, line, mosaic = 0, rows } = p
  if (!sx || !sy || alpha <= 0) return
  const cos = Math.cos((rot * Math.PI) / 180)
  const sin = Math.sin((rot * Math.PI) / 180)
  const r = Math.ceil(Math.hypot(src.width * sx, src.height * sy) / 2) + 1 + (wave ? Math.ceil(Math.abs(wave.amplitude)) : 0) + (line ? 48 : 0)
  const c = tint ? rgb555(tint.color) : null
  for (let dy = Math.max(0, Math.floor(y - r)); dy < Math.min(dst.height, y + r); dy++)
    for (let dx = Math.max(0, Math.floor(x - r)); dx < Math.min(dst.width, x + r); dx++) {
      const px = dx + 0.5 - x - (wave ? wave.amplitude * Math.sin(((dy * wave.step + wave.phase) * Math.PI) / 180) : 0) - (line ? line(dy) : 0)
      const py = dy + 0.5 - y
      let u = Math.floor((px * cos + py * sin) / sx + src.width / 2)
      let v = Math.floor((py * cos - px * sin) / sy + src.height / 2)
      if (u < 0 || v < 0 || u >= src.width || v >= src.height || (rows && (v < rows[0] || v >= rows[1]))) continue
      if (mosaic) (u -= u % (mosaic + 1)), (v -= v % (mosaic + 1))
      const s = (v * src.width + u) * 4
      const a = (src.rgba[s + 3] / 255) * alpha
      if (!a) continue
      const d = (dy * dst.width + dx) * 4
      for (let k = 0; k < 3; k++) {
        let col = src.rgba[s + k]
        if (c) col += (c[k] - col) * tint!.amount
        dst.rgba[d + k] = dst.rgba[d + k] + (col - dst.rgba[d + k]) * a
      }
      dst.rgba[d + 3] = 255
    }
}

export function particleQuads(sys: ParticleSystem): Quad[] {
  return drawParticles(sys, VIEW_MATRIX)
}

const wrap = (t: number, size: number, repeat: boolean, mirror: boolean): number => {
  let n = Math.floor(t * size)
  if (!repeat) return Math.max(0, Math.min(size - 1, n))
  const odd = Math.floor(n / size) & 1
  n = ((n % size) + size) % size
  return mirror && odd ? size - 1 - n : n
}

/** Particules d'un système ; `flip` = caméra retournée (demi-tour à l'écran). */
export function drawSystem(dst: Img, sys: ParticleSystem, flip = false, project?: (v: readonly number[]) => number[]): void {
  const side = flip ? -1 : 1
  for (const q of particleQuads(sys)) {
    const tex = sys.spa.textures[q.texture]
    if (!tex) continue
    const p = q.v.map((v) => project?.(v) ?? [128 + v[0] * SCALE * side, 96 - v[1] * SCALE * side])
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
      const [x0, y0] = p[a]
      const [ux, uy] = [p[b][0] - x0, p[b][1] - y0]
      const [wx, wy] = [p[c][0] - x0, p[c][1] - y0]
      const det = ux * wy - uy * wx
      if (!det) continue
      const xs = [x0, p[b][0], p[c][0]]
      const ys = [y0, p[b][1], p[c][1]]
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(dst.height, Math.max(...ys)); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(dst.width, Math.max(...xs)); x++) {
          const s = ((x + 0.5 - x0) * wy - (y + 0.5 - y0) * wx) / det
          const t = ((y + 0.5 - y0) * ux - (x + 0.5 - x0) * uy) / det
          if (s < 0 || t < 0 || s + t > 1) continue
          const u = q.uv[a][0] + s * (q.uv[b][0] - q.uv[a][0]) + t * (q.uv[c][0] - q.uv[a][0])
          const v = q.uv[a][1] + s * (q.uv[b][1] - q.uv[a][1]) + t * (q.uv[c][1] - q.uv[a][1])
          const i = (wrap(v, tex.h, tex.repeatT, tex.flipT) * tex.w + wrap(u, tex.w, tex.repeatS, tex.flipS)) * 4
          const alpha = (tex.rgba[i + 3] / 255) * (q.alpha / 31)
          if (!alpha) continue
          const d = (y * dst.width + x) * 4
          for (let k = 0; k < 3; k++) dst.rgba[d + k] += ((tex.rgba[i + k] * q.color[k]) / 31 - dst.rgba[d + k]) * alpha
          dst.rgba[d + 3] = 255
        }
    }
  }
}

/** Motif défilant posé sur la seule silhouette d'une créature (changements de stats). */
export function stampOverlay(dst: Img, mon: Img, pattern: Img, cx: number, cy: number, scroll: number, alpha: number): void {
  const x0 = Math.round(cx - mon.width / 2)
  const y0 = Math.round(cy - mon.height / 2)
  for (let y = 0; y < mon.height; y++)
    for (let x = 0; x < mon.width; x++) {
      const dx = x0 + x
      const dy = y0 + y
      if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height || !mon.rgba[(y * mon.width + x) * 4 + 3]) continue
      const sy = (((dy + scroll) % pattern.height) + pattern.height) % pattern.height
      const s = (sy * pattern.width + (dx % pattern.width)) * 4
      const a = (pattern.rgba[s + 3] / 255) * alpha
      const d = (dy * dst.width + dx) * 4
      for (let k = 0; k < 3; k++) dst.rgba[d + k] += (pattern.rgba[s + k] - dst.rgba[d + k]) * a
    }
}
