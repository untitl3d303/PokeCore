import type { GbaMenuItem } from './GbaTextbox'

// Boîte de texte moderne du combat = style HUD de l'interface (le style Z-A a été retiré au step 443).
export interface ModernItem extends GbaMenuItem {
  color?: string // couleur du type (attaques)
  type?: string // nom du type en français (attaques)
  mult?: number // efficacité contre l'adversaire (attaques offensives)
  pp?: [number, number]
  power?: number // puissance (0 = statut ou variable : « — »)
  icon?: number // numéro d'objet de la ROM (Sac)
  note?: string // petit texte à droite : quantité, nombre d'objets
  center?: boolean // case « page » ou « retour »
  accuracy?: number // précision en % (0 = ne rate jamais : « — »)
}

export { default } from './HudTextbox'
