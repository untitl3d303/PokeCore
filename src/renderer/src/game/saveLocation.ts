import type { SaveLocation, SaveStatus } from '@shared/mon'

// Où se trouve le joueur : le jeu en cours l'enregistre, l'onglet Sauvegarde le lit au moment de sauvegarder.
let provider: (() => SaveLocation | null) | null = null

export function setLocationProvider(p: (() => SaveLocation | null) | null): void {
  provider = p
}

export function currentLocation(): SaveLocation | null {
  return provider ? provider() : null
}

// Rien n'a changé depuis la dernière sauvegarde, et le joueur est toujours à la même place.
export function isUpToDate(st: SaveStatus): boolean {
  if (st.dirty || !st.exists) return false
  const a = currentLocation()
  const b = st.location
  return !a || !b || (a.group === b.group && a.index === b.index && a.x === b.x && a.y === b.y)
}
