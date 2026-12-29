// Archive générale des sons de la 3DS (« CSAR », sans les noms ici) : sons -> séquence « CSEQ » + banque « CBNK »
// -> ondes rangées dans des « CWAR ».

export interface SoundEntry {
  /** fichier de la séquence */
  file: Buffer
  start: number
  volume: number
  bank: number
}

export interface Bcsar {
  count: number
  /** les noms que la séquence porte en elle */
  label(sound: number): string[]
  /** null si ce n'est pas une séquence */
  sound(index: number): SoundEntry | null
  /** la banque et de quoi retrouver ses ondes */
  bank(index: number): Buffer | null
  wave(arc: number, index: number): Buffer | null
}

export function openBcsar(b: Buffer): Bcsar {
  if (b.toString('latin1', 0, 4) !== 'CSAR') throw new Error('archive de sons illisible')
  const blocks = new Map<number, number>()
  for (let i = 0; i < b.readUInt16LE(16); i++) blocks.set(b.readUInt16LE(20 + i * 12), b.readUInt32LE(24 + i * 12))
  const info = blocks.get(0x2001)! + 8
  const data = blocks.get(0x2002)! + 8
  const tables = new Map<number, number>()
  for (let i = 0; i < 8; i++) tables.set(b.readUInt16LE(info + i * 8), info + b.readInt32LE(info + i * 8 + 4))
  const size = (t: number): number => b.readUInt32LE(tables.get(t)!)
  const item = (t: number, i: number): number | null => {
    const at = tables.get(t)!
    return i >= 0 && i < b.readUInt32LE(at) ? at + b.readInt32LE(at + 8 + i * 8) : null
  }
  const file = (id: number): Buffer | null => {
    const at = item(0x2106, id)
    if (at === null || b.readUInt16LE(at) !== 0x220c) return null
    const ref = at + b.readUInt32LE(at + 4)
    const off = b.readInt32LE(ref + 4)
    return b.readUInt16LE(ref) && off >= 0 ? b.subarray(data + off, data + off + b.readUInt32LE(ref + 8)) : null
  }
  const sound = (index: number): SoundEntry | null => {
    const at = item(0x2100, index)
    if (at === null || b.readUInt16LE(at + 12) !== 0x2203) return null
    const detail = at + b.readUInt32LE(at + 16)
    const banks = detail + b.readUInt32LE(detail + 4)
    const found = file(b.readUInt32LE(at))
    if (!found) return null
    return {
      file: found,
      volume: b[at + 8],
      bank: b.readUInt32LE(banks + 4) & 0xffffff,
      start: b.readUInt32LE(detail + 12) & 1 ? b.readUInt32LE(detail + 16) : 0
    }
  }
  return {
    count: size(0x2100),
    sound,
    label(index) {
      const f = sound(index)?.file
      const at = f?.indexOf('LABL', 0, 'latin1') ?? -1
      return at < 0 ? [] : [...f!.toString('latin1', at + 8).matchAll(/[A-Za-z_][A-Za-z0-9_]{2,}/g)].map((m) => m[0])
    },
    bank(index) {
      const at = item(0x2101, index)
      return at === null ? null : file(b.readUInt32LE(at))
    },
    wave(arc, index) {
      const at = item(0x2103, arc & 0xffffff)
      const f = at === null ? null : file(b.readUInt32LE(at))
      if (!f) return null
      let table = 0
      let waves = 0
      for (let i = 0; i < f.readUInt16LE(16); i++) {
        const block = f.readUInt32LE(24 + i * 12)
        if (f.readUInt16LE(20 + i * 12) === 0x6800) table = block + 8
        else waves = block + 8
      }
      if (!table || index >= f.readUInt32LE(table)) return null
      const start = waves + f.readUInt32LE(table + 8 + index * 12)
      return f.subarray(start, start + f.readUInt32LE(table + 12 + index * 12))
    }
  }
}
