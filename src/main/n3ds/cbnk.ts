// Banque d'instruments « CBNK » : programme et note -> onde, hauteur, enveloppe, panoramique.

export interface Zone {
  arc: number
  wave: number
  key: number
  volume: number
  pan: number
  pitch: number
  attack: number
  decay: number
  sustain: number
  release: number
}

export type Instruments = (program: number, note: number) => Zone | null

export function parseCbnk(b: Buffer): Instruments {
  const info = b.readUInt32LE(24) + 8
  const waves = info + b.readInt32LE(info + 4)
  const programs = info + b.readInt32LE(info + 12)
  const follow = (at: number): number => at + b.readInt32LE(at + 4)
  /** un choix par touche ou par vélocité : direct, par bornes, ou un par valeur */
  const pick = (at: number, value: number): number | null => {
    const kind = b.readUInt16LE(at)
    const set = follow(at)
    let ref: number
    if (kind === 0x6000) ref = set
    else if (kind === 0x6001) {
      const count = b.readUInt32LE(set)
      let i = 0
      while (i < count && value > b[set + 4 + i]) i++
      if (i === count) return null
      ref = set + 4 + ((count + 3) & ~3) + i * 8
    } else if (kind === 0x6002) {
      if (value < b[set] || value > b[set + 1]) return null
      ref = set + 4 + (value - b[set]) * 8
    } else return null
    // les références d’un choix partent de son début
    return b.readInt32LE(ref + 4) < 0 ? null : set + b.readInt32LE(ref + 4)
  }
  return (program, note) => {
    if (program < 0 || program >= b.readUInt32LE(programs)) return null
    const slot = programs + 4 + program * 8
    if (b.readUInt16LE(slot) !== 0x5900) return null
    const keys = pick(programs + b.readInt32LE(slot + 4), note)
    const velocities = keys === null ? null : pick(keys, 127)
    if (velocities === null) return null
    const id = waves + 4 + b.readUInt32LE(velocities) * 8
    const flags = b.readUInt32LE(velocities + 4)
    let p = velocities + 8
    const option = (bit: number): number | null => (flags & (1 << bit) ? (p += 4) - 4 : null)
    const key = option(0)
    const volume = option(1)
    const pan = option(2)
    const pitch = option(3)
    for (let bit = 4; bit < 9; bit++) option(bit)
    const envelope = option(9)
    let adsr = [127, 127, 127, 127]
    if (envelope !== null) {
      const ref = velocities + b.readUInt32LE(envelope)
      const at = follow(ref)
      adsr = [b[at], b[at + 1], b[at + 2], b[at + 4]]
    }
    return {
      arc: b.readUInt32LE(id),
      wave: b.readUInt32LE(id + 4),
      key: key === null ? 60 : b[key],
      volume: volume === null ? 127 : b[volume],
      pan: pan === null ? 64 : b[pan],
      pitch: pitch === null ? 1 : b.readFloatLE(pitch),
      attack: adsr[0],
      decay: adsr[1],
      sustain: adsr[2],
      release: adsr[3]
    }
  }
}
