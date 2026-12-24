// Petite caméra en perspective pour la scène de la mallette : modèles DS -> image RGBA avec tampon de profondeur.
import { canvas, type Img } from '../../../shared/dsImg'
import type { DsModel } from '../../../shared/ds3d/mdl0'

export interface View {
  elevation: number // degrés au-dessus du sol
  distance: number
  targetZ: number
  drop?: number // image décalée vers le bas, en pixels (cadrage)
  halfFov?: number // demi-angle vertical en degrés (22 par défaut)
}

export interface Place {
  at: [number, number, number]
  scale?: [number, number, number]
  turn?: boolean // demi-tour autour de la verticale
}

export interface Shot {
  img: Img
  depth: Float32Array // 1 / distance ; plus grand = plus près
}

const HALF_FOV = 22

export const shot = (w: number, h: number): Shot => ({ img: canvas(w, h), depth: new Float32Array(w * h) })

const wrap = (t: number, size: number, mode: number): number => {
  if (mode === 0) return t < 0 ? 0 : t >= size ? size - 1 : t
  if (mode === 1) return ((t % size) + size) % size
  const k = ((t % (size * 2)) + size * 2) % (size * 2)
  return k < size ? k : size * 2 - 1 - k
}

/** Ordonnée du point le plus haut du modèle (pixels de l'image, négative s'il dépasse en haut). */
export function topOf(height: number, view: View, model: DsModel): number {
  const e = (view.elevation * Math.PI) / 180
  const focal = height / 2 / Math.tan((HALF_FOV * Math.PI) / 180)
  let top = Infinity
  for (const part of model.parts)
    for (let n = 0; n * 3 < part.pos.length; n++) {
      const y = part.pos[n * 3 + 1] - view.distance * Math.sin(e)
      const z = part.pos[n * 3 + 2] - view.targetZ - view.distance * Math.cos(e)
      const deep = -y * Math.sin(e) - z * Math.cos(e)
      if (deep > 0) top = Math.min(top, height / 2 - ((y * Math.cos(e) - z * Math.sin(e)) / deep) * focal)
    }
  return top
}

export function drawScene(s: Shot, view: View, model: DsModel, place: Place = { at: [0, 0, 0] }): void {
  const { width: W, height: H, rgba } = s.img
  const e = (view.elevation * Math.PI) / 180
  const sin = Math.sin(e)
  const cos = Math.cos(e)
  const focal = H / 2 / Math.tan(((view.halfFov ?? HALF_FOV) * Math.PI) / 180)
  const eye = [0, view.distance * sin, view.targetZ + view.distance * cos]
  const scale = place.scale ?? [1, 1, 1]
  const flip = place.turn ? -1 : 1
  for (const part of model.parts) {
    const tex = part.texture >= 0 ? model.textures[part.texture] : null
    const vertex = (n: number) => {
      const x = part.pos[n * 3] * scale[0] * flip + place.at[0] - eye[0]
      const y = part.pos[n * 3 + 1] * scale[1] + place.at[1] - eye[1]
      const z = part.pos[n * 3 + 2] * scale[2] * flip + place.at[2] - eye[2]
      const deep = -y * sin - z * cos
      return { x: W / 2 + (x / deep) * focal, y: H / 2 + (view.drop ?? 0) - ((y * cos - z * sin) / deep) * focal, q: 1 / deep, n }
    }
    for (let t = 0; t * 3 < part.pos.length / 3; t++) {
      const [a, b, c] = [vertex(t * 3), vertex(t * 3 + 1), vertex(t * 3 + 2)]
      if (!(a.q > 0 && b.q > 0 && c.q > 0)) continue
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
      if (Math.abs(area) < 1e-6 || !(part.cull & (area < 0 ? 2 : 1))) continue
      const x1 = Math.min(W - 1, Math.floor(Math.max(a.x, b.x, c.x) - 0.5))
      const y1 = Math.min(H - 1, Math.floor(Math.max(a.y, b.y, c.y) - 0.5))
      for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5)); y <= y1; y++)
        for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 0.5)); x <= x1; x++) {
          const px = x + 0.5 - a.x
          const py = y + 0.5 - a.y
          const wb = (px * (c.y - a.y) - (c.x - a.x) * py) / area
          const wc = ((b.x - a.x) * py - px * (b.y - a.y)) / area
          const wa = 1 - wb - wc
          if (wa < -1e-7 || wb < -1e-7 || wc < -1e-7) continue
          const q = wa * a.q + wb * b.q + wc * c.q
          const i = y * W + x
          if (q < s.depth[i] * 0.9999) continue
          const mix = (arr: Float32Array, size: number, k: number): number => (wa * a.q * arr[a.n * size + k] + wb * b.q * arr[b.n * size + k] + wc * c.q * arr[c.n * size + k]) / q
          let r = 255
          let g = 255
          let bl = 255
          let al = part.alpha / 31
          if (tex) {
            const u = wrap(Math.floor(mix(part.uv, 2, 0) * tex.w + 1e-4), tex.w, part.wrap[0])
            const v = wrap(Math.floor(mix(part.uv, 2, 1) * tex.h + 1e-4), tex.h, part.wrap[1])
            const o = (v * tex.w + u) * 4
            if (!tex.rgba[o + 3]) continue
            r = tex.rgba[o]
            g = tex.rgba[o + 1]
            bl = tex.rgba[o + 2]
            al *= tex.rgba[o + 3] / 255
          }
          r *= mix(part.color, 3, 0)
          g *= mix(part.color, 3, 1)
          bl *= mix(part.color, 3, 2)
          const o = i * 4
          if (al >= 0.999) {
            rgba.set([Math.round(r), Math.round(g), Math.round(bl), 255], o)
            s.depth[i] = q
            continue
          }
          const under = rgba[o + 3] / 255
          const out = al + under * (1 - al)
          if (out <= 0) continue
          rgba[o] = (r * al + rgba[o] * under * (1 - al)) / out
          rgba[o + 1] = (g * al + rgba[o + 1] * under * (1 - al)) / out
          rgba[o + 2] = (bl * al + rgba[o + 2] * under * (1 - al)) / out
          rgba[o + 3] = out * 255
        }
    }
  }
}
