// Onde sonore de la 3DS (bloc CWAV, une voie) : PCM 8 ou 16 bits, ou ADPCM « DSP » (14 échantillons pour 8 octets).

export interface Wave {
  rate: number
  pcm: Int16Array
  /** début de la boucle en échantillons, -1 : jouée une fois */
  loopStart: number
}

/** ADPCM « DSP » depuis `p` jusqu'à remplir `out` ; `history` porte les deux derniers échantillons d'un bloc au suivant */
export function decodeDsp(b: Buffer, p: number, coefs: number[], history: { h1: number; h2: number }, out: Int16Array): void {
  let { h1, h2 } = history
  for (let i = 0; i < out.length; p += 8) {
    const scale = 1 << (b[p] & 15)
    const c1 = coefs[(b[p] >> 4) * 2]
    const c2 = coefs[(b[p] >> 4) * 2 + 1]
    for (let n = 0; n < 14 && i < out.length; n++) {
      const byte = b[p + 1 + (n >> 1)]
      const nibble = (((n & 1 ? byte : byte >> 4) & 15) << 28) >> 28
      const s = Math.max(-32768, Math.min(32767, (((nibble * scale) << 11) + 1024 + c1 * h1 + c2 * h2) >> 11))
      h2 = h1
      h1 = out[i++] = s
    }
  }
  history.h1 = h1
  history.h2 = h2
}

/** `data` : l'onde seule ou un conteneur qui la porte (une archive d'une onde) */
export function decodeCwav(data: Buffer): Wave | null {
  const at = data.indexOf('CWAV', 0, 'latin1')
  if (at < 0) return null
  const b = data.subarray(at)
  const info = b.readUInt32LE(0x18)
  const body = b.readUInt32LE(0x24) + 8
  const encoding = b[info + 8]
  const rate = b.readUInt32LE(info + 12)
  const count = b.readUInt32LE(info + 20)
  const table = info + 28
  const channel = table + b.readUInt32LE(table + 8)
  const start = body + b.readUInt32LE(channel + 4)
  if (!rate || !count || count > rate * 30) return null
  const pcm = new Int16Array(count)
  if (encoding === 0) for (let i = 0; i < count; i++) pcm[i] = b.readInt8(start + i) << 8
  else if (encoding === 1) for (let i = 0; i < count; i++) pcm[i] = b.readInt16LE(start + i * 2)
  else if (encoding === 2) {
    const adpcm = channel + b.readUInt32LE(channel + 12)
    const coefs = Array.from({ length: 16 }, (_, i) => b.readInt16LE(adpcm + i * 2))
    decodeDsp(b, start, coefs, { h1: b.readInt16LE(adpcm + 34), h2: b.readInt16LE(adpcm + 36) }, pcm)
  } else return null
  return { rate, pcm, loopStart: b[info + 9] ? b.readUInt32LE(info + 16) : -1 }
}
