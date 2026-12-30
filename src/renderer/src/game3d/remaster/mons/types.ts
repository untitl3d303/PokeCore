// Ce que la préparation des matières refaites lit et rend.
import type { Model, Motion, Texture } from '../../../../../shared/n3ds/types'

/** image d'une texture, seule partie lue ici */
export type Image = Pick<Texture, 'width' | 'height' | 'rgba'> & { name: string }
export type Images = Record<string, Texture>

/** le modèle et ce qu'on a déjà reconnu en lui (rempli au fil de la préparation) */
export interface Subject {
  model: Model
  textures: Images
  __num?: number
  __type?: string
  __peau?: number[]
  __nu?: number[]
  __voisins?: Record<string, string>
  __langues?: Set<string>
  __ech?: number
  __mega?: boolean
}

export interface Leaves {
  nerv: Float32Array
  petales: Set<string>
  feuille: number
  centre: number[]
}

/** maillage d'une plume par morceau : [rang du sous-maillage, plumes] */
export interface FeatherMesh {
  positions: Float32Array
  normals: Float32Array
  tangents: Float32Array
  colors: Float32Array
  uv: Float32Array
  boneIndices: Uint8Array
  boneWeights: Float32Array
  indices: Uint32Array
}

export interface PrepareRequest {
  id: number
  model: Model
  motions: (Motion | null)[]
  textures: Images
  num: number
  type: string
  /** rendre aussi le résultat en bloc, pour le garder sur le disque */
  keep?: boolean
}

export interface Prepared {
  /** modèle refait : tangentes à quatre valeurs (épaisseur) et couleurs de sommets réécrites */
  model: Model
  type: string
  num: number
  skin: number[]
  bare: number[]
  leaves: Leaves | null
  grey: string[]
  feathers: [number, FeatherMesh][]
  beak: number[] | null
}
