// Rendu flottant d'une musique DS -> 16 bits (commun au fil du son et à son secours).
import type { PlatinePcm } from '../../../shared/gen4Songs'
import type { SongPcm } from '../sseqSong'

const int16 = (a: Float32Array): Int16Array<ArrayBuffer> => {
  const out = new Int16Array(a.length)
  for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i] * 32767)
  return out
}

export const toPlatinePcm = (r: SongPcm): PlatinePcm => ({ left: int16(r.left), right: int16(r.right), rate: r.sampleRate, loopStart: r.loopStart, loopEnd: r.loopEnd })
