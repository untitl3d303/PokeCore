// Numéros des décors de combat (ordre de la table de la ROM, vérifié visuellement).
export const TERRAIN = {
  grass: 0,
  longGrass: 1,
  sand: 2,
  underwater: 3,
  water: 4,
  pond: 5,
  mountain: 6,
  cave: 7,
  building: 8,
  plain: 9
} as const

// Types de carte (octet 0x17 de l'en-tête de carte).
export const MAP_TYPE = { underground: 4, underwater: 5, indoor: 8 } as const

export interface BattleBgMapInfo {
  type: number
  grass: boolean
}

export interface BattleBgMeta {
  count: number
  maps: Record<string, BattleBgMapInfo>
}

export interface BattleBackground {
  terrain: number
  image: string | null
  entry?: string | null // calque d'entrée (hautes herbes qui glissent au début), 256x112
  wide?: string | null // bande 16x112 de fond du décor (hors écran sur console), répétée sur les côtés en écran large
}

// Herbe haute sous le joueur -> herbe ; sinon selon le type de carte ;
// une carte avec de l'herbe haute -> herbe ; sinon plaine. En Surf (hors grotte) -> eau.
export function chooseTerrain(info: BattleBgMapInfo | undefined, onTallGrass: boolean, onWater = false): number {
  if (onTallGrass) return TERRAIN.grass
  if (info?.type === MAP_TYPE.underground) return TERRAIN.cave
  if (onWater) return TERRAIN.water
  if (info?.type === MAP_TYPE.indoor) return TERRAIN.building
  if (info?.type === MAP_TYPE.underwater) return TERRAIN.underwater
  if (info?.grass) return TERRAIN.grass
  return TERRAIN.plain
}
