// Unys : les taches (herbe qui bouge, eau qui ondule, poussière, ombre d'oiseau). Ce que la carte en reçoit.

/** Sorte de tache, dans l'ordre du jeu : trois herbes, herbes hautes, poussière, deux eaux, ombre. */
export const SPOT = { grass: 0, darkGrass: 1, grassC: 2, tallGrass: 3, dust: 4, stillWater: 5, water: 6, shadow: 7 } as const
export const isWaterSpot = (kind: number): boolean => kind === SPOT.stillWater || kind === SPOT.water

export interface UnysSpot {
  x: number // case de la carte chargée
  y: number
  kind: number
}

/** Dessin d'une sorte de tache : les images de l'animation côte à côte, et son bruit. */
export interface UnysSpotArt {
  png: string // base64
  w: number // taille d'une image
  h: number
  frames: number
  ms: number // durée d'une image
  x: number // coin haut-gauche par rapport au centre de la case
  y: number
  se: number // bruit rejoué à chaque tour ; -1 : aucun
}

/** Ce que rend un pas sur la tache : un combat prêt, ou un objet que le script du jeu va donner. */
export type UnysSpotEntry = { battle: true; water: boolean } | { item: number }

export type UnysSpotAsk = { op: 'art'; kind: number; group: number; index: number } | { op: 'enter'; group: number; index: number; x: number; y: number } | { op: 'drop' | 'reset' }
