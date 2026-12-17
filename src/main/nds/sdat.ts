// Lecture d'une archive sonore DS (SDAT) : noms (SYMB), enregistrements (INFO), positions (FAT),
// archives de vagues (SWAR -> SWAV) et décodage PCM8 / PCM16 / IMA-ADPCM.
// Seules les petites tables sont gardées en mémoire ; les échantillons sont lus à la demande
// (le fichier fait ~89 Mo) et jamais écrits sur disque.
import type { NdsRom } from './ndsRom'

export interface SeqInfo { fileId: number; bank: number; vol: number; player: number }
export interface BankInfo { fileId: number; waveArcs: number[] } // numéros d'archives de vagues (0xFFFF = aucun)
export interface Swav { type: number; loop: boolean; rate: number; loopStart: number; length: number; data: Buffer } // positions en mots de 4 octets

export interface Sdat {
  seqs: (SeqInfo | null)[]
  banks: (BankInfo | null)[]
  waveArcs: (number | null)[] // numéro de fichier de chaque archive de vagues
  names: { seq: string[]; bank: string[]; waveArc: string[] }
  file(id: number): Buffer // fichier complet (lecture ciblée dans la ROM)
  waveCount(arc: number): number
  wave(arc: number, index: number): Swav | null
}

const tables = (b: Buffer, base: number): number[][] => {
  // 8 listes (SEQ, SEQARC, BANK, WAVEARC, PLAYER, GROUP, STRM_PLAYER, STRM) de décalages relatifs à base
  const out: number[][] = []
  for (let t = 0; t < 8; t++) {
    const lo = base + b.readUInt32LE(base + 8 + t * 4)
    const n = b.readUInt32LE(lo)
    const l: number[] = []
    for (let i = 0; i < n; i++) l.push(b.readUInt32LE(lo + 4 + i * 4))
    out.push(l)
  }
  return out
}

export function openSdat(rom: NdsRom, path = 'swan_sound_data.sdat'): Sdat {
  const at = rom.files.get(path)
  if (!at) throw new Error(`fichier absent de la ROM : ${path}`)
  const start = at[0]
  const head = rom.read(start, 0x40)
  if (head.toString('latin1', 0, 4) !== 'SDAT') throw new Error('pas une archive SDAT')
  const symbOff = head.readUInt32LE(0x10), symbSize = head.readUInt32LE(0x14)
  const infoOff = head.readUInt32LE(0x18), infoSize = head.readUInt32LE(0x1c)
  const fatOff = head.readUInt32LE(0x20), fatSize = head.readUInt32LE(0x24)
  const info = rom.read(start + infoOff, infoSize)
  const fat = rom.read(start + fatOff, fatSize)
  const it = tables(info, 0)

  const seqs = it[0].map((o): SeqInfo | null =>
    o ? { fileId: info.readUInt32LE(o), bank: info.readUInt16LE(o + 4), vol: info[o + 6], player: info[o + 9] } : null)
  const banks = it[2].map((o): BankInfo | null =>
    o ? { fileId: info.readUInt32LE(o), waveArcs: [0, 1, 2, 3].map((k) => info.readUInt16LE(o + 4 + k * 2)) } : null)
  const waveArcs = it[3].map((o) => (o ? info.readUInt32LE(o) : null))

  const names = { seq: [] as string[], bank: [] as string[], waveArc: [] as string[] }
  if (symbOff && symbSize) {
    const sy = rom.read(start + symbOff, symbSize)
    const st = tables(sy, 0)
    const str = (o: number): string => { let e = o; while (sy[e]) e++; return sy.toString('latin1', o, e) }
    names.seq = st[0].map(str)
    names.bank = st[2].map(str)
    names.waveArc = st[3].map(str)
  }

  const file = (id: number): Buffer => {
    if (id * 16 + 28 > fat.length) throw new Error(`fichier SDAT absent : ${id}`)
    return rom.read(start + fat.readUInt32LE(12 + id * 16), fat.readUInt32LE(16 + id * 16))
  }
  // Cache de la table d'offsets de chaque archive (petite) ; les échantillons restent lus à la demande.
  const heads = new Map<number, { off: number[]; base: number } | null>()
  const headOf = (arc: number): { off: number[]; base: number } | null => {
    if (heads.has(arc)) return heads.get(arc)!
    let res: { off: number[]; base: number } | null = null
    const fid = waveArcs[arc]
    if (fid != null && fid * 16 + 28 <= fat.length) {
      const base = start + fat.readUInt32LE(12 + fid * 16)
      const h = rom.read(base, 0x3c)
      if (h.toString('latin1', 0, 4) === 'SWAR') {
        const n = h.readUInt32LE(0x38)
        const t = rom.read(base + 0x3c, n * 4)
        const off: number[] = []
        for (let i = 0; i < n; i++) off.push(t.readUInt32LE(i * 4))
        res = { off, base }
      }
    }
    heads.set(arc, res)
    return res
  }
  return {
    seqs, banks, waveArcs, names, file,
    waveCount: (arc) => headOf(arc)?.off.length ?? 0,
    wave: (arc, index) => {
      const h = headOf(arc)
      if (!h || index >= h.off.length || !h.off[index]) return null
      const p = h.base + h.off[index]
      const w = rom.read(p, 12)
      const loopStart = w.readUInt16LE(6), length = w.readUInt32LE(8)
      return {
        type: w[0], loop: w[1] !== 0, rate: w.readUInt16LE(2), loopStart, length,
        data: rom.read(p + 12, (loopStart + length) * 4)
      }
    }
  }
}

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107,
  118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894,
  6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767
]
const IDX = [-1, -1, -1, -1, 2, 4, 6, 8]

// IMA-ADPCM variante DS : 4 octets d'en-tête (valeur s16, indice de pas), puis 2 échantillons par octet, bits faibles d'abord.
export function decodeAdpcm(d: Buffer): Int16Array {
  if (d.length < 4) return new Int16Array(0)
  let pred = d.readInt16LE(0)
  let idx = Math.min(88, d.readUInt16LE(2) & 0x7f)
  const out = new Int16Array((d.length - 4) * 2)
  let n = 0
  for (let i = 4; i < d.length; i++) {
    for (let h = 0; h < 2; h++) {
      const nib = h === 0 ? d[i] & 15 : d[i] >> 4
      const step = STEPS[idx]
      let diff = step >> 3
      if (nib & 1) diff += step >> 2
      if (nib & 2) diff += step >> 1
      if (nib & 4) diff += step
      pred = Math.max(-32768, Math.min(32767, pred + (nib & 8 ? -diff : diff)))
      idx = Math.max(0, Math.min(88, idx + IDX[nib & 7]))
      out[n++] = pred
    }
  }
  return out
}

// Échantillon -> PCM 16 bits (boucle comprise : les données lues sont déjà « avant boucle + boucle »).
export function decodeSwav(w: Swav): Int16Array {
  if (w.type === 0) return Int16Array.from(w.data, (v) => (v << 24 >> 24) * 256)
  if (w.type === 1) return new Int16Array(w.data.buffer.slice(w.data.byteOffset, w.data.byteOffset + (w.data.length & ~1)))
  return decodeAdpcm(w.data)
}
