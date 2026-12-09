import type { SaveLocation } from '@shared/mon'

// Où se trouve le joueur : le jeu en cours l'enregistre, l'onglet Sauvegarde le lit au moment de sauvegarder.
let provider: (() => SaveLocation | null) | null = null

export function setLocationProvider(p: (() => SaveLocation | null) | null): void {
  provider = p
}

export function currentLocation(): SaveLocation | null {
  return provider ? provider() : null
}
