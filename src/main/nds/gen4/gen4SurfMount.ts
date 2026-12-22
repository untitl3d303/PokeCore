// Monture de Surf : sur la console c'est un petit modèle 3D posé sous le personnage. On le dessine ici en image,
// avec la même projection que le décor (x écran = X, y écran = Z - LIFT * hauteur ; une unité = un pixel).
import { parseBmd, type DsMeshPart, type DsModel } from '../../../shared/ds3d/mdl0'
import { unpacked, type NdsRom } from '../ndsRom'
import { LIFT } from './gen4Heights'
import type { Image } from './gen4Overworld'

const EFFECTS = 'data/mmodel/fldeff.narc'
const MODEL_NAME = 'sea_ride'
const WATER = 0 // sous cette hauteur, la monture est dans l'eau : pas dessinée

export function surfMountModel(rom: NdsRom): DsModel | null {
  for (const f of rom.narc(EFFECTS)) {
    const b = unpacked(f)
    if (b.toString('latin1', 0, 4) !== 'BMD0' || !b.includes(MODEL_NAME)) continue
    const m = parseBmd(b)
    if (m?.name === MODEL_NAME) return m
  }
  return null
}

export interface MountView {
  image: Image
  depth: Float32Array // avancée de chaque pixel vers le sud (Z), pour repasser devant le personnage
}

const wrap = (v: number, size: number, mode: number): number => {
  const i = Math.floor(v * size)
  if (mode === 1) return ((i % size) + size) % size
  if (mode === 2) {
    const k = ((i % (size * 2)) + size * 2) % (size * 2)
    return k < size ? k : size * 2 - 1 - k
  }
  return Math.max(0, Math.min(size - 1, i))
}

/** Vue de la monture tournée de `quarter` quarts de tour (0 sud, 1 est, 2 nord, 3 ouest), centre en (cx, cy). */
export function drawMount(model: DsModel, quarter: number, w: number, h: number, cx: number, cy: number): MountView {
  const rgba = new Uint8Array(w * h * 4)
  const depth = new Float32Array(w * h)
  const near = new Float32Array(w * h).fill(-Infinity)
  const cos = [1, 0, -1, 0][quarter]
  const sin = [0, 1, 0, -1][quarter]
  const triangle = (part: DsMeshPart, t: number): void => {
    const tex = model.textures[part.texture]
    const p = [0, 1, 2].map((k) => {
      const o = (t + k) * 3
      const x = part.pos[o] * cos + part.pos[o + 2] * sin
      const z = -part.pos[o] * sin + part.pos[o + 2] * cos
      const y = part.pos[o + 1]
      return { sx: cx + x, sy: cy + z - LIFT * y, y, z, near: y + LIFT * z, u: part.uv[(t + k) * 2], v: part.uv[(t + k) * 2 + 1], o }
    })
    const [a, b, c] = p
    const area = (b.sx - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (b.sy - a.sy)
    if (!area) return
    for (let py = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy))); py < Math.min(h, Math.ceil(Math.max(a.sy, b.sy, c.sy))); py++)
      for (let px = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx))); px < Math.min(w, Math.ceil(Math.max(a.sx, b.sx, c.sx))); px++) {
        const wb = ((px + 0.5 - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (py + 0.5 - a.sy)) / area
        const wc = ((b.sx - a.sx) * (py + 0.5 - a.sy) - (px + 0.5 - a.sx) * (b.sy - a.sy)) / area
        const wa = 1 - wb - wc
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue
        const mix = (k: 'y' | 'z' | 'near' | 'u' | 'v'): number => wa * a[k] + wb * b[k] + wc * c[k]
        const at = py * w + px
        const d = mix('near')
        if (mix('y') < WATER || d <= near[at]) continue
        const s = tex ? (wrap(mix('v'), tex.h, part.wrap[1]) * tex.w + wrap(mix('u'), tex.w, part.wrap[0])) * 4 : 0
        if (tex && !tex.rgba[s + 3]) continue
        near[at] = d
        depth[at] = mix('z')
        for (let k = 0; k < 3; k++) {
          const light = wa * part.color[a.o + k] + wb * part.color[b.o + k] + wc * part.color[c.o + k]
          rgba[at * 4 + k] = Math.min(255, Math.round((tex ? tex.rgba[s + k] : 255) * light))
        }
        rgba[at * 4 + 3] = 255
      }
  }
  for (const part of model.parts) for (let t = 0; t + 2 < part.pos.length / 3; t += 3) triangle(part, t)
  return { image: { w, h, rgba }, depth }
}
