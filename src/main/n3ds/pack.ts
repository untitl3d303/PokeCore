// Conteneur à deux lettres (PC, PT, BM, AD...) : un compte puis des décalages ; la dernière borne est la taille.
export interface Pack {
  magic: string
  parts: Buffer[]
}

export function readPack(b: Buffer): Pack | null {
  if (b.length < 8) return null
  const magic = b.toString('latin1', 0, 2)
  if (!/^[A-Z][A-Z0-9]$/.test(magic)) return null
  const n = b.readUInt16LE(2)
  if (!n || 4 + (n + 1) * 4 > b.length) return null
  const at = Array.from({ length: n + 1 }, (_, i) => b.readUInt32LE(4 + i * 4))
  for (let i = 0; i < n; i++) if (at[i] > at[i + 1] || at[i] < 4 + (n + 1) * 4) return null
  if (at[n] > b.length) return null
  return { magic, parts: Array.from({ length: n }, (_, i) => b.subarray(at[i], at[i + 1])) }
}
