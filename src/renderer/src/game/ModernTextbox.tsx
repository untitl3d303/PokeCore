import type { GbaMenuItem } from './GbaTextbox'

// Boîte de texte moderne du combat = style HUD de l'interface (le style Z-A a été retiré au step 443).
export interface ModernItem extends GbaMenuItem {
  color?: string // couleur du type (attaques)
  type?: string // nom du type en français (attaques)
  mult?: number // efficacité contre l'adversaire (attaques offensives)
  pp?: [number, number]
}

export { default } from './HudTextbox'
