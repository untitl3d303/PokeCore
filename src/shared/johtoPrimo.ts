// M. Primo (HeartGold) : mots choisis et vérification du code. Calcul repris de la console : les quatre mots donnent
// quatre octets, brouillés avec le numéro de Dresseur visible. Les banques et leurs tailles sont contrôlées sur la ROM.
export const EC_TITLES_BANK = 282 // noms des groupes de mots
export const EC_BANKS = [237, 751, 735, 721, 285, 286, 287, 288, 289, 290, 291] // espèces, attaques, types, talents, ...
export const EC_COUNTS = [496, 468, 18, 124, 38, 38, 107, 104, 47, 32, 23]

export const PRIMO_NONE = 255
export const HGSS_SIZE_RECORD = 56150 // record du pêcheur au début d'une partie : 106,5 cm
export const WALLPAPER_VAR = 0x5f03 // fonds de Boîte débloqués par M. Primo (un bit chacun)

/** `indices` : rang de chacun des quatre mots dans la liste des codes (-1 = absent). `range` : 1 fonds (0-7), 2 Oeufs (8-10). */
export function primoCheck(range: 1 | 2, indices: number[], count: number, trainerId: number): number {
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const at = indices[i] ?? -1
    if (at < 0) return PRIMO_NONE
    const byte = i === 0 ? at : at >= indices[i - 1] ? at - indices[i - 1] : count - (indices[i - 1] - at)
    if (byte > 255) return PRIMO_NONE
    b.push(byte)
  }
  const rotate = (n: number, len: number, times: number): number => {
    let out = n
    for (let i = 0; i < times; i++) out = (out >>> 1) | ((out & 1) << (len - 1))
    return out >>> 0
  }
  let word = rotate(((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0, 32, 5)
  const last = word & 0xff
  const mask = (last & 0xf0) | (last >> 4)
  word = (word ^ ((mask << 24) | (mask << 16) | (mask << 8))) >>> 0
  const head = rotate(word >>> 8, 24, last & 0xf)
  const b0 = head >>> 16
  const b1 = ((head >>> 8) & 0xff) ^ b0
  const b2 = (head & 0xff) ^ b0
  const n = b0 & 0xf
  if (range === 1 ? n >= 8 : n < 8 || n > 10) return PRIMO_NONE
  if (((b1 << 8) | b2) !== trainerId || b0 >> 4 !== 6 || last !== (((b0 + b1) * b2) & 0xff)) return PRIMO_NONE
  return n
}
