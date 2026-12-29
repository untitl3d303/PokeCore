// Musique en flux de la 3DS (« CSTM ») : ADPCM DSP par blocs entrelacés, points de boucle dans l'en-tête.
import { decodeDsp } from './cwav'

export interface Stream {
  rate: number
  channels: Int16Array[]
  loop: boolean
  /** en échantillons ; loopEnd = longueur jouée */
  loopStart: number
  loopEnd: number
}

export function decodeBcstm(b: Buffer): Stream | null {
  if (b.toString('latin1', 0, 4) !== 'CSTM') return null
  const blocks = new Map<number, number>()
  for (let i = 0; i < b.readUInt16LE(16); i++) blocks.set(b.readUInt16LE(20 + i * 12), b.readUInt32LE(24 + i * 12))
  const info = blocks.get(0x4000)
  const data = blocks.get(0x4002)
  if (info === undefined || data === undefined) return null
  const base = info + 8
  const stream = base + b.readUInt32LE(base + 4)
  const table = base + b.readUInt32LE(base + 20)
  const encoding = b[stream]
  const loop = b[stream + 1] !== 0
  const count = b[stream + 2]
  const rate = b.readUInt32LE(stream + 4)
  const loopStart = b.readUInt32LE(stream + 8)
  const length = b.readUInt32LE(stream + 12)
  const nBlocks = b.readUInt32LE(stream + 16)
  const blockSize = b.readUInt32LE(stream + 20)
  const blockSamples = b.readUInt32LE(stream + 24)
  const lastPadded = b.readUInt32LE(stream + 36)
  const start = data + 8 + b.readUInt32LE(stream + 52)
  if (encoding !== 2 || !count || count > 8 || !rate || !length) return null
  const channels = Array.from({ length: count }, (_, c) => {
    const channel = table + b.readUInt32LE(table + 8 + c * 8)
    const adpcm = channel + b.readUInt32LE(channel + 4)
    const coefs = Array.from({ length: 16 }, (_, i) => b.readInt16LE(adpcm + i * 2))
    const history = { h1: b.readInt16LE(adpcm + 34), h2: b.readInt16LE(adpcm + 36) }
    const pcm = new Int16Array(length)
    for (let n = 0; n < nBlocks; n++) {
      const last = n === nBlocks - 1
      const at = start + n * blockSize * count + c * (last ? lastPadded : blockSize)
      const from = n * blockSamples
      decodeDsp(b, at, coefs, history, pcm.subarray(from, last ? length : from + blockSamples))
    }
    return pcm
  })
  return { rate, channels, loop, loopStart, loopEnd: length }
}
