import { engineOf, type Reader } from './gbaMaps'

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

// Attaques des donneurs de capacités (gTutorMoves) : VAR_0x8005 du script = indice dans cette table. Trouvée par
// structure : 30 attaques (Émeraude) ou 15 (Rouge Feu / Vert Feuille) toutes différentes, suivies de la table des espèces
// aptes (une case par numéro interne : 32 bits en Émeraude, 16 en Rouge Feu ; 0 pour « aucune » et les places vides 252-276).
export function extractTutorMoves(r: Reader): number[] | null {
  const n = engineOf(r) === 'emerald' ? 30 : 15
  const w = n === 30 ? 4 : 2
  const at = (o: number): number => (w === 4 ? r.u32(o) : r.u16(o))
  for (let o = 0; o + n * 2 + 412 * w <= r.rom.length; o += 2) {
    let ok = true
    for (let i = 0; i < n && ok; i++) {
      const m = r.u16(o + i * 2)
      if (m < 1 || m > 354) ok = false
    }
    const l = o + n * 2
    if (!ok || at(l) !== 0) continue
    let used = 0
    for (let s = 0; s < 412 && ok; s++) {
      const v = at(l + s * w)
      if (v >= 2 ** n || (s >= 252 && s <= 276 && v !== 0)) ok = false
      if (v) used++
    }
    const moves = Array.from({ length: n }, (_, i) => r.u16(o + i * 2))
    if (ok && used >= 300 && new Set(moves).size === n) return moves
  }
  return null
}
