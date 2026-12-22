// Sinnoh : numéros communs entre la lecture de la ROM DS, les parties et la scène de carte.
// Le jeu désigne une carte par (groupe, numéro), chacun entre 0 et 255 ; une zone de la ROM DS a un seul numéro.
export const sinnohMapId = (zone: number): { group: number; index: number } => ({ group: zone >> 8, index: zone & 255 })
export const sinnohZone = (group: number, index: number): number => (group << 8) | index

/** Départ : devant la maison du héros, dans la ville de départ (zone 411). La case est relative à la carte. */
export const SINNOH_HOME_ZONE = 411
