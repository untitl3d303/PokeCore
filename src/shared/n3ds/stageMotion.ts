// Mouvement d'un terrain : celui des modèles (os, textures qui glissent, maillages cachés), plus la section 5,
// propre aux décors : les couleurs constantes des matières qui changent (pluie, neige, scintillements).
import { MOTION_MAGIC, parseMotion } from './gfMotion'
import { Reader } from './reader'
import type { ColorTrack, StageMotion } from './stageTypes'
import type { Track } from './types'

const COLOR_SECTION = 5

interface Raw {
  material: string
  constant: number
  channels: (Track | null)[]
}

/** La section a la forme de celle des textures : on la fait lire par le même décodeur, champ par champ. */
function channels(motion: Uint8Array, flags: number, data: Uint8Array, frames: number): (Track | null)[] {
  const out: (Track | null)[] = []
  const r = new Reader(data)
  for (let i = 0; i < 4; i++) {
    const code = (flags >>> (i * 3)) & 7
    if (code === 0) out.push(null)
    else if (code === 1) out.push(0)
    else if (code === 2) out.push(1)
    else if (code === 3) out.push(r.f32())
    else {
      const count = r.u32()
      if (count > frames + 2) throw new Error(`couleur : ${count} clés pour ${frames} images`)
      const keys = Array.from({ length: count }, () => (frames > 255 ? r.u16() : r.u8()))
      r.align(4)
      const values: number[] = []
      const slopes: number[] = []
      const range = code === 4 ? r.floats(4) : null
      for (let k = 0; k < count; k++) {
        values.push(range ? (r.u16() / 0xffff) * range[0] + range[1] : r.f32())
        slopes.push(range ? (r.u16() / 0xffff) * range[2] + range[3] : r.f32())
      }
      r.align(4)
      out.push({ frames: keys, values, slopes })
    }
  }
  if (r.at !== data.length) throw new Error(`couleur : ${r.at - data.length} octets d'écart (${motion.length})`)
  return out
}

function colorSection(bytes: Uint8Array, at: number, frames: number): Raw[] {
  const r = new Reader(bytes, at)
  const n = r.u32()
  const length = r.u32()
  const counts = Array.from({ length: n }, () => r.u32())
  const end = r.at + length
  const names = Array.from({ length: n }, () => r.str())
  r.at = end
  return names.flatMap((material, m) =>
    Array.from({ length: counts[m] }, () => {
      const constant = r.u32()
      const flags = r.u32()
      const data = r.take(r.u32())
      return { material, constant, channels: channels(bytes, flags, data, frames) }
    })
  )
}

/** `order` : pour chaque matière, la couleur constante de la ROM lue par chaque étage (stageModel) */
export function parseStageMotion(bytes: Uint8Array, order: Record<string, number[]>): StageMotion {
  const motion = parseMotion(bytes)
  const r = new Reader(bytes)
  if (r.u32() !== MOTION_MAGIC) throw new Error('mouvement GF : magique absente')
  const sections = Array.from({ length: r.u32() }, () => ({ id: r.u32(), length: r.u32(), at: r.u32() }))
  const colors: ColorTrack[] = sections
    .filter((s) => s.id === COLOR_SECTION)
    .flatMap((s) => colorSection(bytes, s.at, motion.frames))
    .flatMap((c) =>
      (order[c.material] ?? []).flatMap((constant, stage) => (constant === c.constant ? [{ material: c.material, color: stage, channels: c.channels }] : []))
    )
  return { ...motion, colors }
}
