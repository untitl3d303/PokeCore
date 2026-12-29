// Mouvement « GF » (magique 0x00060000) : en-tête, squelette, matières (textures qui bougent), visibilité.
import { Reader } from './reader'
import type { BoneTrack, MaterialTrack, Motion, Track, VisibilityTrack } from './types'

export const MOTION_MAGIC = 0x00060000

/**
 * Valeurs des codes 1 et 2 (piste constante sans donnée). Établi sur la ROM en comparant à la pose de repos :
 * rotations et translations : voir motion.test.ts.
 */
export const CONSTANTS = { 1: 0, 2: 1 } as const

function track(r: Reader, code: number, frames: number): Track | null {
  if (code === 0) return null
  if (code === 1 || code === 2) return CONSTANTS[code]
  if (code === 3) return r.f32()
  if (code !== 4 && code !== 5) throw new Error(`piste de code ${code} inconnue`)
  const count = r.u32()
  if (count > frames + 2) throw new Error(`piste : ${count} clés pour ${frames} images`)
  const keys = Array.from({ length: count }, () => (frames > 255 ? r.u16() : r.u8()))
  r.align(4)
  const values: number[] = []
  const slopes: number[] = []
  if (code === 4) {
    const [scale, offset, slopeScale, slopeOffset] = r.floats(4)
    for (let i = 0; i < count; i++) {
      values.push((r.u16() / 0xffff) * scale + offset)
      slopes.push((r.u16() / 0xffff) * slopeScale + slopeOffset)
    }
  } else
    for (let i = 0; i < count; i++) {
      values.push(r.f32())
      slopes.push(r.f32())
    }
  r.align(4)
  return { frames: keys, values, slopes }
}

function channels(r: Reader, n: number, frames: number): (Track | null)[] & { flags: number } {
  const flags = r.u32()
  const length = r.u32()
  const end = r.at + length
  const out = Array.from({ length: n }, (_, i) => track(r, (flags >>> (i * 3)) & 7, frames)) as (Track | null)[] & { flags: number }
  if (r.at !== end) throw new Error(`piste : ${r.at - end} octets d'écart`)
  out.flags = flags
  return out
}

const names = (r: Reader, count: number): string[] => {
  const length = r.u32()
  const end = r.at + length
  const out = Array.from({ length: count }, () => r.str())
  r.at = end
  return out
}

export function parseMotion(bytes: Uint8Array): Motion {
  const r = new Reader(bytes)
  if (r.u32() !== MOTION_MAGIC) throw new Error('mouvement GF : magique absente')
  const count = r.u32()
  const sections = Array.from({ length: count }, () => ({ id: r.u32(), length: r.u32(), at: r.u32() }))
  const head = sections.find((s) => s.id === 0)
  if (!head) throw new Error('mouvement GF : en-tête absent')
  r.at = head.at
  const frames = r.u32()
  const loop = (r.u16() & 1) !== 0
  const bones: BoneTrack[] = []
  const materials: MaterialTrack[] = []
  const visibility: VisibilityTrack[] = []
  for (const s of sections) {
    r.at = s.at
    if (s.id === 1) {
      for (const bone of names(r, r.u32())) {
        const c = channels(r, 9, frames)
        bones.push({ bone, axisAngle: c.flags >>> 31 === 0, channels: c.slice(0, 9) })
      }
    } else if (s.id === 3) {
      const n = r.u32()
      const length = r.u32()
      const units = Array.from({ length: n }, () => r.u32())
      const end = r.at + length
      const list = Array.from({ length: n }, () => r.str())
      r.at = end
      list.forEach((material, m) => {
        for (let k = 0; k < units[m]; k++) {
          const unit = r.u32()
          materials.push({ material, unit, channels: channels(r, 5, frames).slice(0, 5) })
        }
      })
    } else if (s.id === 6) {
      for (const mesh of names(r, r.u32())) {
        const bits = r.take(Math.ceil((frames + 1) / 8))
        visibility.push({ mesh, visible: Array.from({ length: frames + 1 }, (_, i) => ((bits[i >> 3] >> (i & 7)) & 1) === 1) })
      }
    }
    if (s.id !== 0 && r.at > s.at + s.length) throw new Error(`mouvement GF : section ${s.id} dépassée`)
  }
  return { frames, loop, bones, materials, visibility }
}
