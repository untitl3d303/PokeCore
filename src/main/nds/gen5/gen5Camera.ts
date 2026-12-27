// Caméra d'origine de la 5e génération : réglages des zones et des rails, et un petit dessin en perspective. Sert à
// comparer avec notre décor à plat, pas au jeu.
import { isTranslucent } from '../gen4/gen4Raster'
import type { NdsRom } from '../ndsRom'
import type { Gen5RailFile } from './gen5RailFile'
import type { Gen5Instance } from './gen5Scene'

const SETUPS = 'a/0/5/9'
const SIZE = 0x2c
const FX = 4096
const TURN = (2 * Math.PI) / 65536

type V3 = [number, number, number]
export interface Gen5View {
  eye: V3
  target: V3
  fov: number // demi-angle vertical, en radians
  near: number // rien n'est dessiné plus près
}
export interface Gen5Setup {
  distance: number
  pitch: number // 65536 = un tour
  yaw: number
  fov: number
  near: number
  follow: boolean // suit le héros ; `target` est alors un décalage
  target: V3
}

export function readGen5Setup(rom: NdsRom, id: number): Gen5Setup {
  const b = rom.narc(SETUPS)[0]
  const o = id * SIZE
  if (o + SIZE > b.length) throw new Error(`caméra absente : ${id}`)
  return {
    distance: b.readInt32LE(o),
    pitch: b.readUInt32LE(o + 4),
    yaw: b.readUInt32LE(o + 8),
    fov: b.readUInt16LE(o + 18) * TURN,
    near: b.readInt32LE(o + 20) / FX,
    follow: b.readUInt32LE(o + 28) !== 0,
    target: [32, 36, 40].map((k) => b.readInt32LE(o + k) / FX) as V3
  }
}

// œil placé à une distance de la cible, dans la direction des deux angles
function turned(base: V3, pitch: number, yaw: number, distance: number, shift: V3, s: Gen5Setup): Gen5View {
  const flat = Math.abs(Math.cos(pitch * TURN))
  const dir: V3 = [Math.sin(yaw * TURN) * flat, Math.sin(pitch * TURN), Math.cos(yaw * TURN) * flat]
  return {
    eye: [0, 1, 2].map((k) => base[k] + dir[k] * distance) as V3, // le décalage ne bouge que la cible
    target: [0, 1, 2].map((k) => base[k] + shift[k]) as V3,
    fov: s.fov,
    near: s.near
  }
}

/** Vue d'une zone ordinaire quand le héros est au point donné. */
export const setupView = (s: Gen5Setup, hero: V3): Gen5View =>
  s.follow ? turned(hero, s.pitch, s.yaw, s.distance, s.target, s) : turned(s.target, s.pitch, s.yaw, s.distance, [0, 0, 0], s)

/** Vue d'un lieu à rails quand le héros est sur un de ses points. */
export function railView(f: Gen5RailFile, point: number, s: Gen5Setup): Gen5View {
  const at = f.points[point]
  const { kind, params: p } = f.cameras[at.camera]
  const v = (k: number): V3 => [p[k] / FX, p[k + 1] / FX, p[k + 2] / FX]
  const hero: V3 = [at.x, at.y, at.z]
  if (kind === 1) return turned(hero, p[0], p[1], p[2] / FX, s.target, s)
  if (kind === 17) return turned(hero, p[0], p[1], p[2] / FX, v(3), s)
  if (kind === 3) return { eye: v(0), target: v(3), fov: s.fov, near: s.near }
  if (kind === 5 || kind === 6) {
    const target = v(2)
    const yaw = Math.atan2(at.x - target[0], at.z - target[2]) / TURN
    return turned(target, p[0], yaw, p[1] / FX, [0, 0, 0], s)
  }
  throw new Error(`caméra de rails de genre ${kind} pas encore lue`)
}

interface Vertex {
  v: V3 // repère de la caméra, z vers l'avant
  a: number[] // u v r g b
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// garde ce qui est devant la caméra
function clipNear(tri: Vertex[], near: number): Vertex[] {
  const out: Vertex[] = []
  tri.forEach((p, i) => {
    const q = tri[(i + 1) % 3]
    if (p.v[2] >= near) out.push(p)
    if (p.v[2] >= near === q.v[2] >= near) return
    const t = (near - p.v[2]) / (q.v[2] - p.v[2])
    const mix = (x: number[], y: number[]): number[] => x.map((n, k) => n + (y[k] - n) * t)
    out.push({ v: mix(p.v, q.v) as V3, a: mix(p.a, q.a) })
  })
  return out
}

const wrapAt = (t: number, size: number, mode: number): number => {
  if (mode === 0) return Math.min(size - 1, Math.max(0, t))
  const k = ((t % (size * mode)) + size * mode) % (size * mode)
  return k < size ? k : size * 2 - 1 - k
}

/** Image RGBA en perspective ; `clear` = couleur du fond. */
export function drawGen5View(list: Gen5Instance[], view: Gen5View, w: number, h: number, clear: V3): Uint8Array {
  const color = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) color.set([...clear, 255], i * 4)
  const depth = new Float32Array(w * h).fill(Infinity)
  const front = unit([0, 1, 2].map((k) => view.target[k] - view.eye[k]) as V3)
  const right = unit(cross(front, [0, 1, 0]))
  const up = cross(right, front)
  const zoom = h / 2 / Math.tan(view.fov)
  for (const translucent of [false, true])
    for (const { model, pos } of list)
      for (const part of model.parts) {
        if (part.alpha === 0 || isTranslucent(part, model.textures) !== translucent) continue
        const tex = part.texture >= 0 ? model.textures[part.texture] : null
        for (let t = 0; t * 9 < part.pos.length; t++) {
          const tri = [0, 1, 2].map((k): Vertex => {
            const p = [0, 1, 2].map((n) => part.pos[t * 9 + k * 3 + n] + pos[n] - view.eye[n])
            return { v: [dot(p, right), dot(p, up), dot(p, front)], a: [part.uv[t * 6 + k * 2], part.uv[t * 6 + k * 2 + 1], ...part.color.subarray(t * 9 + k * 3, t * 9 + k * 3 + 3)] }
          })
          const poly = clipNear(tri, view.near)
          for (let k = 2; k < poly.length; k++) fill([poly[0], poly[k - 1], poly[k]])
        }
        function fill(tri: Vertex[]): void {
          const [a, b, c] = tri.map(({ v }) => [w / 2 + (v[0] * zoom) / v[2], h / 2 - (v[1] * zoom) / v[2], 1 / v[2]])
          const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
          if (Math.abs(area) < 1e-6 || !(part.cull & (area < 0 ? 2 : 1))) return
          const x1 = Math.min(w - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))
          const y1 = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))
          for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y <= y1; y++)
            for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); x <= x1; x++) {
              const px = x + 0.5 - a[0]
              const py = y + 0.5 - a[1]
              const kb = (px * (c[1] - a[1]) - (c[0] - a[0]) * py) / area
              const kc = ((b[0] - a[0]) * py - px * (b[1] - a[1])) / area
              const ka = 1 - kb - kc
              if (ka < -1e-7 || kb < -1e-7 || kc < -1e-7) continue
              const z = 1 / (ka * a[2] + kb * b[2] + kc * c[2])
              const i = y * w + x
              if (z > depth[i] * 1.00005) continue
              const at = (n: number): number => (ka * a[2] * tri[0].a[n] + kb * b[2] * tri[1].a[n] + kc * c[2] * tri[2].a[n]) * z
              let al = part.alpha / 31
              let o = -1
              if (tex) {
                const u = wrapAt(Math.floor(at(0) * tex.w + 1e-4), tex.w, part.wrap[0])
                o = (wrapAt(Math.floor(at(1) * tex.h + 1e-4), tex.h, part.wrap[1]) * tex.w + u) * 4
                al *= tex.rgba[o + 3] / 255
              }
              if (al <= 0) continue
              for (let n = 0; n < 3; n++) color[i * 4 + n] = (o < 0 ? 255 : tex!.rgba[o + n]) * at(2 + n) * al + color[i * 4 + n] * (1 - al)
              if (al >= 0.999) depth[i] = z
            }
        }
      }
  return color
}
