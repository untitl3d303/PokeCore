// Rasteriseur logiciel : remplit des triangles pixel par pixel (projection sans perspective de Sinnoh).
// Écran : x = X, y = Z - LIFT * Y. À pixel fixe, le plus proche de la caméra est le plus haut (Y) : le tampon de
// profondeur est donc directement la hauteur de la surface visible.
import type { DsMeshPart, DsTextureImage } from '../../../shared/ds3d/mdl0'
import type { Recorder } from './gen4AnimCells'
import { LIFT } from './gen4Heights'
import type { PartAnim } from './gen4TileAnim'

export interface Canvas {
  w: number
  h: number
  x0: number // coin haut-gauche de l'image, en pixels d'écran
  y0: number
  color: Uint8Array // RGBA ; alpha 0 = rien
  height: Float32Array // hauteur Y de la surface opaque visible ; -Infinity = rien
  rec?: Recorder // note les pixels animés (images du décor qui bouge)
}

export function makeCanvas(x0: number, y0: number, w: number, h: number): Canvas {
  return { w, h, x0, y0, color: new Uint8Array(w * h * 4), height: new Float32Array(w * h).fill(-Infinity) }
}

export interface Triangle {
  p: ArrayLike<number> // 9 nombres : X Y Z des 3 sommets, repère du monde
  uv: ArrayLike<number> // 6
  color: ArrayLike<number> // 9, 0-1
  tex: DsTextureImage | null
  wrap: [number, number]
  alpha: number // 0-31
  cull: number // bit 0 : arrière montré, bit 1 : avant montré
  source?: number // place dans le journal des pixels animés
}

// recopie de celle du journal des pixels animés : appelée pour chaque pixel, elle reste ici
const wrapAt = (t: number, size: number, mode: number): number => {
  if (mode === 0) return t < 0 ? 0 : t >= size ? size - 1 : t
  if (mode === 1) return ((t % size) + size) % size
  const k = ((t % (size * 2)) + size * 2) % (size * 2)
  return k < size ? k : size * 2 - 1 - k
}

/** `solid` : la surface cache ce qui est dessous ; sinon elle se mélange sans écrire la profondeur. */
export function drawTriangle(c: Canvas, t: Triangle): void {
  const { p } = t
  const x0 = p[0] - c.x0
  const x1 = p[3] - c.x0
  const x2 = p[6] - c.x0
  const y0 = p[2] - LIFT * p[1] - c.y0
  const y1 = p[5] - LIFT * p[4] - c.y0
  const y2 = p[8] - LIFT * p[7] - c.y0
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
  if (Math.abs(area) < 1e-6) return
  // y vers le bas : une face avant (sens inverse des aiguilles d'une montre à l'écran) a une aire négative
  if (!(t.cull & (area < 0 ? 2 : 1))) return
  const minX = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5))
  const maxX = Math.min(c.w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5))
  const minY = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5))
  const maxY = Math.min(c.h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5))
  if (minX > maxX || minY > maxY) return
  const inv = 1 / area
  const eps = -1e-7
  const tex = t.tex
  const polyAlpha = t.alpha / 31
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const b = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * inv
      const g = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * inv
      const a = 1 - b - g
      if (a < eps || b < eps || g < eps) continue
      const i = y * c.w + x
      const h = a * p[1] + b * p[4] + g * p[7]
      if (h < c.height[i] - 0.05) continue
      let r = 255
      let gr = 255
      let bl = 255
      let al = polyAlpha
      if (c.rec && t.source !== undefined && c.rec.wants(i, t.source))
        c.rec.add(
          i,
          t.source,
          a * t.uv[0] + b * t.uv[2] + g * t.uv[4],
          a * t.uv[1] + b * t.uv[3] + g * t.uv[5],
          a * t.color[0] + b * t.color[3] + g * t.color[6],
          a * t.color[1] + b * t.color[4] + g * t.color[7],
          a * t.color[2] + b * t.color[5] + g * t.color[8],
          polyAlpha
        )
      if (tex) {
        const u = wrapAt(Math.floor((a * t.uv[0] + b * t.uv[2] + g * t.uv[4]) * tex.w + 1e-4), tex.w, t.wrap[0])
        const v = wrapAt(Math.floor((a * t.uv[1] + b * t.uv[3] + g * t.uv[5]) * tex.h + 1e-4), tex.h, t.wrap[1])
        const o = (v * tex.w + u) * 4
        if (!tex.rgba[o + 3]) continue
        r = tex.rgba[o]
        gr = tex.rgba[o + 1]
        bl = tex.rgba[o + 2]
        al *= tex.rgba[o + 3] / 255
      }
      r *= a * t.color[0] + b * t.color[3] + g * t.color[6]
      gr *= a * t.color[1] + b * t.color[4] + g * t.color[7]
      bl *= a * t.color[2] + b * t.color[5] + g * t.color[8]
      const o = i * 4
      if (al >= 0.999) {
        c.color[o] = r
        c.color[o + 1] = gr
        c.color[o + 2] = bl
        c.color[o + 3] = 255
        c.height[i] = h
        continue
      }
      const under = c.color[o + 3] / 255
      const out = al + under * (1 - al)
      if (out <= 0) continue
      c.color[o] = (r * al + c.color[o] * under * (1 - al)) / out
      c.color[o + 1] = (gr * al + c.color[o + 1] * under * (1 - al)) / out
      c.color[o + 2] = (bl * al + c.color[o + 2] * under * (1 - al)) / out
      c.color[o + 3] = out * 255
    }
  }
}

const partial = new WeakMap<DsTextureImage, boolean>()
function hasPartialAlpha(t: DsTextureImage): boolean {
  let v = partial.get(t)
  if (v === undefined) {
    v = false
    for (let i = 3; i < t.rgba.length && !v; i += 4) v = t.rgba[i] > 0 && t.rgba[i] < 255
    partial.set(t, v)
  }
  return v
}

export const isTranslucent = (part: DsMeshPart, textures: DsTextureImage[]): boolean =>
  part.alpha < 31 || (part.texture >= 0 && hasPartialAlpha(textures[part.texture]))

/** Tous les triangles d'un morceau de modèle, déplacés et agrandis. */
export function drawPart(c: Canvas, part: DsMeshPart, textures: DsTextureImage[], pos: ArrayLike<number>, scale: ArrayLike<number>, anim?: PartAnim): void {
  if (part.alpha === 0) return // fil de fer sur la console
  const p = new Float64Array(9)
  const tex = part.texture >= 0 ? textures[part.texture] : null
  const source = c.rec?.source(tex, part.wrap, anim)
  for (let t = 0; t * 9 < part.pos.length; t++) {
    for (let k = 0; k < 9; k++) p[k] = part.pos[t * 9 + k] * scale[k % 3] + pos[k % 3]
    // rejet rapide des triangles hors de l'image
    const xa = Math.min(p[0], p[3], p[6]) - c.x0
    const xb = Math.max(p[0], p[3], p[6]) - c.x0
    if (xb < 0 || xa > c.w) continue
    drawTriangle(c, {
      p,
      uv: part.uv.subarray(t * 6, t * 6 + 6),
      color: part.color.subarray(t * 9, t * 9 + 9),
      tex,
      wrap: part.wrap,
      alpha: part.alpha,
      cull: part.cull,
      source
    })
  }
}
