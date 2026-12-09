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
  /** « groupe-carte » -> numéro de chanson */
  mapMusic: Record<string, number>
}

/** Numéro d'espèce interne -> indice dans la table des cris (1..251 directement ; 277.. = Hoenn, après 25 places vides : à vérifier). */
export function cryIndex(species: number): number {
  if (species >= 277) return species - 26
  return species - 1
}
