export interface UnysHabitat {
  place: string
  x: number // le lieu sur la carte de la région
  y: number
  map?: string // la carte (sur le premier lieu seulement)
  kinds: { kind: number; species: number[] }[] // genre : 0 herbes, 1 eau, 2 pêche
}
