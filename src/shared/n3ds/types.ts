// Modèles 3D de la 7e génération, décodés et prêts à envoyer à l'écran (tableaux typés, rien de propre à node).
export type Vec3 = [number, number, number]
export type Vec4 = [number, number, number, number]

export interface Bone {
  name: string
  /** indice du parent, -1 pour une racine */
  parent: number
  flags: number
  scale: Vec3
  /** angles d'Euler en radians, appliqués X puis Y puis Z */
  rotation: Vec3
  translation: Vec3
}

/** Une unité de texture d'une matière : uv' = rot(uv * scale) + translation. */
export interface TextureUnit {
  texture: string
  unit: number
  mapping: number
  scale: [number, number]
  rotation: number
  translation: [number, number]
  /** 0 bord, 1 couleur de bord, 2 répète, 3 miroir */
  wrapU: number
  wrapV: number
}

export interface Material {
  name: string
  shader: string
  vertexShader: string
  fragmentShader: string
  /** constantes de couleur 0 à 5, puis spéculaire 0 et 1, mélange, tampon (RGBA 0-255) */
  colors: Vec4[]
  /** réglages de l'ombrage de la console (contour lumineux, reflet) */
  rimPower: number
  rimScale: number
  phongPower: number
  phongScale: number
  shaderParams: Vec4
  textures: TextureUnit[]
  /** registres de la puce graphique posés par la matière (culling, test alpha, mélange, profondeur) */
  registers: Record<number, number>
}

export interface SubMesh {
  material: string
  /** indices des os du squelette utilisés par ce morceau ; boneIndices pointe dans cette liste */
  bones: number[]
  vertexCount: number
  positions: Float32Array
  normals: Float32Array | null
  tangents: Float32Array | null
  colors: Float32Array | null
  uvs: (Float32Array | null)[]
  /** 4 indices par sommet, dans `bones` */
  boneIndices: Uint8Array
  /** 4 poids par sommet, somme 1 */
  boneWeights: Float32Array
  indices: Uint16Array
}

export interface Mesh {
  name: string
  subMeshes: SubMesh[]
}

export interface Model {
  textureNames: string[]
  materialNames: string[]
  boundsMin: Vec3
  boundsMax: Vec3
  bones: Bone[]
  materials: Material[]
  meshes: Mesh[]
}

export interface Texture {
  name: string
  width: number
  height: number
  format: number
  /** RGBA, rangées par v croissant (ligne 0 = v 0), comme attendu par texImage2D */
  rgba: Uint8Array
}

/** Piste d'un nombre animé : une valeur fixe, ou des images-clés reliées par des courbes de Hermite. */
export type Track = number | { frames: number[]; values: number[]; slopes: number[] }

export interface BoneTrack {
  bone: string
  /** rotation en vecteur axe * demi-angle (vrai) ou en angles d'Euler (faux) */
  axisAngle: boolean
  /** sx sy sz rx ry rz tx ty tz ; null = garder la pose de repos */
  channels: (Track | null)[]
}

export interface MaterialTrack {
  material: string
  unit: number
  /** scaleX scaleY rotation translationX translationY */
  channels: (Track | null)[]
}

export interface VisibilityTrack {
  mesh: string
  /** une valeur par image, de 0 à `frames` compris */
  visible: boolean[]
}

export interface Motion {
  frames: number
  loop: boolean
  bones: BoneTrack[]
  materials: MaterialTrack[]
  visibility: VisibilityTrack[]
}
