// Carte de Sinnoh : la région est une grille de blocs ; l'image de la carte en montre une partie, à raison de
// 7 pixels par bloc.

export const MAP_STEP = 7
export const MAP_ORIGIN = { x: 25, y: -34 } // pixel du milieu de la case (0, 0)
export const MAP_SIZE = { w: 256, h: 192 }
/** Cases que le curseur peut atteindre. */
export const MAP_BOUNDS = { x0: 1, x1: 28, z0: 6, z1: 28 }

export interface SinnohTownSpot {
  id: string // qui : « me » ou le nom d'un ami
  x: number // case de la grille
  z: number
}

export interface SinnohTownFly {
  name: string
  cells: [number, number][] // cases de la ville
  group: number
  index: number
  x: number // case d'arrivée
  y: number
  lit?: { image: string; x: number; y: number; w: number; h: number } // icône éclairée de la ville, en pixels de la carte
}

export interface SinnohTownData {
  image: string // PNG de la carte (data URL)
  cursor: string | null
  player: string | null
  cells: [x: number, z: number, place: number][]
  names: Record<number, string> // numéro de lieu -> nom
  fly: SinnohTownFly[] // villes déjà visitées
  spots: SinnohTownSpot[]
  roamers?: { x: number; z: number; species: number }[] // Johto : créatures errantes
  marks?: { cursor: number; player: number } // largeur des repères en pixels de la carte (sinon 16)
  geo?: { w: number; h: number } // Johto : taille de sa carte (shared/johtoTownMap)
  info?: Record<string, { area?: string; land?: string }> // « x,z » -> descriptions du lieu
  flyImage?: string // la même avec la flèche du Vol dans le bandeau
  flyPrompt?: string // Sinnoh : la carte a son bandeau, le nom s'y écrit
}

export const mapPixel = (x: number, z: number): { x: number; y: number } => ({ x: MAP_ORIGIN.x + MAP_STEP * x, y: MAP_ORIGIN.y + MAP_STEP * z })

export const mapCell = (px: number, py: number): { x: number; z: number } => ({ x: Math.round((px - MAP_ORIGIN.x) / MAP_STEP), z: Math.round((py - MAP_ORIGIN.y) / MAP_STEP) })

export const clampCell = (x: number, z: number): { x: number; z: number } => ({
  x: Math.min(MAP_BOUNDS.x1, Math.max(MAP_BOUNDS.x0, x)),
  z: Math.min(MAP_BOUNDS.z1, Math.max(MAP_BOUNDS.z0, z))
})

export const placeAt = (d: SinnohTownData, x: number, z: number): number | null => d.cells.find((c) => c[0] === x && c[1] === z)?.[2] ?? null

export const flyAt = (d: SinnohTownData, x: number, z: number): SinnohTownFly | null => d.fly.find((f) => f.cells.some((c) => c[0] === x && c[1] === z)) ?? null
