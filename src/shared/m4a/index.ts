import { internalOf } from '../dexOrder'
// Types partagés du son (index écrit dans le cache : audio.json).
export interface AudioIndex {
  /** décalage de l'entrée n° 0 de la table des chansons (8 octets par entrée) */
  songTable: number
  songCount: number
  /** nombre de pistes de chaque chanson (0 = vide) */
  songTracks: number[]
  /** table des cris (12 octets par entrée) : indice = numéro d'espèce - 1 pour 1..251 */
  cryTable: number
  cryCount: number
  cryReverseTable: number
  /** numéro interne -> numéro national (voir @shared/dexOrder) ; les cris sont rangés par numéro interne */
  dexOrder?: number[]
  /** numéro interne - 277 -> indice du cri (les cris de Hoenn ne sont pas rangés dans l'ordre des numéros internes) */
  cryIds?: number[]
  /** empreinte de la ROM (ajoutée par l IPC, pas dans le cache) */
  sha1?: string
  /** moteur de la ROM (ajouté par l IPC) : les numéros de sons de la Ball diffèrent entre Rouge Feu et Émeraude */
  engine?: 'firered' | 'emerald'
  /** « groupe-carte » -> numéro de chanson */
  mapMusic: Record<string, number>
}

/** Numéro national -> indice dans la table des cris : numéro interne - 1 pour 1..251 ; 277.. (Hoenn) = table `cryIds`
 * de la ROM ; les 25 places vides n'ont pas de cri. -1 si la table manque (mieux vaut se taire qu'un autre cri). */
export function cryIndex(national: number, order?: readonly number[], cryIds?: readonly number[]): number {
  const species = internalOf(order, national)
  if (species >= 277) return cryIds?.[species - 277] ?? -1
  return species - 1
}
