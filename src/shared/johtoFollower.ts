// Créature qui suit à Johto : ce que la partie donne à l'écran, et les lieux où elle reste dans sa Ball.
import type { Direction, SpriteSheet } from './maps'

export const PARTNER_OBJ = 253 // numéro du compagnon dans les scripts (déplacements, attente)
// Instruction « jopet » : [geste, valeur]
export const PET_OP = { face: 0, hold: 1, act: 2, out: 3, hop: 4, happy: 5, put: 6, ask: 7 } as const
export const PET_HERE = 16 // « put » : sur la case du joueur (sinon côté * 4 + sens : haut, bas, gauche, droite)

export interface PetWho {
  uid?: string // le mien : monstre de l'équipe
  dex?: number // ami en coop (et aperçu des Paramètres) : espèce seule
  form?: number // lettre, avec l'espèce
  female?: boolean // confiés de la Pension, avec l'espèce
  shiny?: boolean
}

export interface PetView {
  dex: number
  sheet: SpriteSheet // 8 images : dos, face, gauche, droite (deux poses chacune)
  big: boolean
}

export interface PetTalk {
  text: string | null
  emote: 'smile' | 'question' | 'exclamation'
}

// Lieu : 0 jamais, 1 petites seulement, 2 toutes ; +4 = pas de créature qui creuse (Taupiqueur dans la Tour Carillon)
export const PET_NO_BURROW = 4
const BURROWERS = new Set([50, 51])

export function petAllowed(area: number | undefined, pet: { dex: number; big: boolean }): boolean {
  if (area === undefined) return true
  if (area & PET_NO_BURROW && BURROWERS.has(pet.dex)) return false
  const mode = area & 3
  return mode === 0 ? false : mode === 1 ? !pet.big : true
}

/** Image à montrer : deux poses qui alternent, à l'arrêt comme en marchant. De face, la ROM commence au milieu de la première. */
export function petFrame(dir: Direction, ms: number, poseMs: number): number {
  const base = { up: 0, down: 2, left: 4, right: 6 }[dir]
  return base + (Math.floor(ms / poseMs + (dir === 'down' ? 0.5 : 0)) % 2)
}
