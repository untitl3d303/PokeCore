// Pose d'un ami affiche dans la carte (logique pure) : marche seulement quand sa case change.
export interface Tile {
  x: number
  y: number
}

// Que faire d'un nouvel état reçu : rien (même case), un pas (case voisine), ou un saut (autre carte, ou
// plusieurs cases d'un coup : porte, chute, téléportation).
export function planGhost(
  prev: Tile & { group?: number; map?: number },
  next: Tile & { group?: number; map?: number }
): 'same' | 'step' | 'jump' {
  if (prev.group !== next.group || prev.map !== next.map) return 'jump'
  const d = Math.abs(prev.x - next.x) + Math.abs(prev.y - next.y)
  return d === 0 ? 'same' : d === 1 ? 'step' : 'jump'
}

// Planche a utiliser : celle de Surf si l'ami surfe et qu'elle existe (Surf : image fixe, comme le joueur local).
export function ghostUsesSurf(surf: boolean | undefined, hasSurfSheet: boolean): boolean {
  return !!surf && hasSurfSheet
}

// Planche de l'ami : Surf d'abord, puis vélo, sinon à pied (planche absente : à pied).
export function ghostSheet(s: { surf?: boolean; bike?: boolean; dive?: boolean }, hasSurfSheet: boolean, hasBikeSheet: boolean, hasDiveSheet = false): 'dive' | 'surf' | 'bike' | 'foot' {
  if (s.dive && hasDiveSheet) return 'dive'
  if (ghostUsesSurf(s.surf, hasSurfSheet)) return 'surf'
  if (!s.surf && s.bike && hasBikeSheet) return 'bike'
  return 'foot'
}
