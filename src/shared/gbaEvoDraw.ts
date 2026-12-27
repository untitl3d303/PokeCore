// Dessin de la scène d'évolution GBA : décor, fond animé, points sous un voile de couleur, images rétrécies.
import type { Img } from './dsImg'
import { sin } from './gbaEvoSparkles'

export const GBA_SCENE = { w: 240, h: 112, box: 48 }

export interface Veil {
  y: number // 0..16
  to: number // couleur 0..255 sur les trois composantes (0 noir, 255 blanc)
}

export interface Background {
  terrain: Img
  veil: Veil
  anim: { angle: number; tiles: Uint8Array; maps: Uint8Array[]; palette: number[]; backdrop: number } | null
}

export function drawBackground(out: Img, ox: number, oy: number, bg: Background): void {
  const { width: cols, height: rows, rgba } = out
  const { anim, veil } = bg
  if (!anim) {
    // décor de la ROM, prolongé par ses rangées et colonnes de bord
    const t = bg.terrain
    for (let y = 0; y < rows; y++) {
      const ty = Math.max(0, Math.min(GBA_SCENE.h - 1, y - oy))
      for (let x = 0; x < cols; x++) {
        const tx = Math.max(0, Math.min(t.width - 1, x - ox))
        const s = (ty * t.width + tx) * 4
        put(out, (y * cols + x) * 4, t.rgba[s] >> 3, t.rgba[s + 1] >> 3, t.rgba[s + 2] >> 3, veil)
      }
    }
    return
  }
  // les deux cartes tournent en sens opposés et se mêlent à parts égales ; elles se répètent d'elles-mêmes
  const scroll = (a: number): [number, number] => [sin(a + 64, 4) + 8, sin(a, 4) + 16]
  const layers = [scroll(anim.angle), scroll(anim.angle + 128)]
  const back = anim.backdrop
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const c = layers.map(([sx, sy], k) => mapPixel(anim.tiles, anim.maps[k], (x - ox + sx) & 255, (y - oy + sy) & 255))
      const i = (y * cols + x) * 4
      if (!c[0] && !c[1]) {
        rgba[i] = back >> 16
        rgba[i + 1] = (back >> 8) & 255
        rgba[i + 2] = back & 255
        rgba[i + 3] = 255
        continue
      }
      const a = anim.palette[c[0] || c[1]]
      const b = anim.palette[c[1] || c[0]]
      put(out, i, ((a & 31) + (b & 31)) >> 1, (((a >> 5) & 31) + ((b >> 5) & 31)) >> 1, (((a >> 10) & 31) + ((b >> 10) & 31)) >> 1, veil)
    }
}

function mapPixel(tiles: Uint8Array, map: Uint8Array, x: number, y: number): number {
  const i = ((y >> 3) * 32 + (x >> 3)) * 2
  const e = map[i] | (map[i + 1] << 8)
  const px = e & 0x400 ? 7 - (x & 7) : x & 7
  const py = e & 0x800 ? 7 - (y & 7) : y & 7
  const b = tiles[(e & 0x3ff) * 32 + py * 4 + (px >> 1)] ?? 0
  return px & 1 ? b >> 4 : b & 15
}

// Point d'une couleur 15 bits sous un voile.
export function put(out: Img, i: number, r: number, g: number, b: number, veil: Veil): void {
  if (veil.y) {
    const t = veil.to >> 3
    r += ((t - r) * veil.y) >> 4
    g += ((t - g) * veil.y) >> 4
    b += ((t - b) * veil.y) >> 4
  }
  out.rgba[i] = (r << 3) | (r >> 2)
  out.rgba[i + 1] = (g << 3) | (g >> 2)
  out.rgba[i + 2] = (b << 3) | (b >> 2)
  out.rgba[i + 3] = 255
}

// Image centrée, rétrécie comme le fait la console (au plus proche, sans lissage).
export function paste(out: Img, src: Img, cx: number, cy: number, scale: number, veil: Veil): void {
  const half = src.width / 2
  for (let dy = -half; dy < half; dy++)
    for (let dx = -half; dx < half; dx++) {
      const u = Math.floor((dx * 256) / scale) + half
      const v = Math.floor((dy * 256) / scale) + half
      if (u < 0 || v < 0 || u >= src.width || v >= src.height) continue
      const s = (v * src.width + u) * 4
      const x = cx + dx
      const y = cy + dy
      if (!src.rgba[s + 3] || x < 0 || y < 0 || x >= out.width || y >= out.height) continue
      put(out, (y * out.width + x) * 4, src.rgba[s] >> 3, src.rgba[s + 1] >> 3, src.rgba[s + 2] >> 3, veil)
    }
}
