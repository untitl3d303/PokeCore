// Textes de la 7e génération : une section, lignes chiffrées par une clé qui tourne (une clé de départ par ligne).
// Signes que la police du jeu range à part (zone privée d'Unicode) : ♂ et ♀ (l'espèce 29, Nidoran, est la femelle)
// et l'espace fine insécable de la ponctuation française.
const PRIVATE: Record<string, string> = { '\uE08E': '♂', '\uE08F': '♀', '\uE07F': '\u202F' }
export const printable = (s: string): string => s.replace(/[\uE07F\uE08E\uE08F]/g, (c) => PRIVATE[c])

export function parseGameText(b: Buffer): string[] {
  const lines = b.readUInt16LE(2)
  const start = b.readUInt32LE(12)
  const out: string[] = []
  let key = 0x7c89
  for (let i = 0; i < lines; i++) {
    const offset = start + b.readUInt32LE(start + 4 + i * 8)
    const length = b.readUInt16LE(start + 8 + i * 8)
    let k = key
    let s = ''
    for (let j = 0; j < length; j++) {
      const c = b.readUInt16LE(offset + j * 2) ^ k
      k = ((k << 3) | (k >> 13)) & 0xffff
      if (c === 0) break
      s += String.fromCharCode(c)
    }
    out.push(printable(s))
    key = (key + 0x2983) & 0xffff
  }
  return out
}
