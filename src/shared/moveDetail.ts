// Détail d'une attaque affiché partout où on la choisit : chiffres, description de la ROM, effet en clair.
export interface MoveDetail {
  id: string // identifiant Showdown
  name: string
  type: string // libellé comme TeamMoveView
  category: string // Physique / Spéciale / Statut
  power: number // 0 = pas de puissance fixe
  accuracy: number // 0 = ne rate jamais
  pp: number // PP de base
  desc: string // description de la ROM (à défaut, celle du simulateur, en anglais)
  effects: string[]
}

/** Identifiant Showdown, nom anglais ou numéro d'attaque. */
export type MoveKey = string | number
