// Appareil de poche de HeartGold : ce que la fenêtre et le lecteur de la ROM partagent.
import { sinnohFlag } from './sinnohFlags'
import type { Img } from './dsImg'

export const GEAR_FLAG = sinnohFlag(0x9c) // appareil reçu (drapeau du jeu)
export const RADIO_FLAG = sinnohFlag(0x8a)
/** Numéro enregistré par l'histoire : drapeau du moteur, hors de ceux du jeu. */
export const phoneFlag = (contact: number): number => sinnohFlag(0x3000 + contact)

export interface GearArt {
  clock: string // écran du haut (PNG base64)
  tabs: string // les deux rangées d'onglets (256 x 64) : normal, choisi
  digits: { png: string; w: number; h: number }[] // 1 2 3 4 5 6 7 8 9 0 :
  days: { png: string; w: number; h: number }[] // dimanche d'abord
}

export interface GearContact {
  id: number
  name: string
}

export interface GearOpen {
  art: GearArt
  contacts: GearContact[]
}

export interface GearCall {
  name: string
  art: Img | null // portrait de la ROM
  pages: string[]
}
