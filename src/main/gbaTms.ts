import type { Reader } from './gbaMaps'

// Table des CT et CS : 58 numéros d'attaques (16 bits) dans l'ordre CT01..CT50 puis CS01..CS08.
// Retrouvée par les 8 CS en fin de table (Coupe, Vol, Surf, Force, Flash, Éclate-Roc, Cascade, Plongée), toutes
// précédées de 50 attaques valides. Objet de la CT n = 289 + n (CT01 = objet 289, CS01 = objet 339 : vérifié sur les noms).
export const TM_FIRST_ITEM = 289

export function extractTms(r: Reader): number[] | null {
  const hms = [15, 19, 57, 70, 148, 249, 127, 291]
  for (let o = 50 * 2; o + hms.length * 2 <= r.rom.length; o += 2) {
    if (!hms.every((m, i) => r.u16(o + 50 * 2 + i * 2) === m)) continue
    const start = o
    const moves = Array.from({ length: 58 }, (_, i) => r.u16(start + i * 2))
    if (moves.slice(0, 50).every((m) => m >= 1 && m <= 354)) return moves
  }
  return null
}
