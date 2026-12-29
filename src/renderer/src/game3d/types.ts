// Types publics du moteur 3D ({#Mon} de 7e génération, décor, effets).
import type { Shading } from '../../../shared/n3ds/gfShader'
import type { Model, Motion, Texture } from '../../../shared/n3ds/types'

export type Vec3 = [number, number, number]
export type Quality = 'console' | 'enhanced'

/** ce que le processus principal envoie pour un {#Mon} (loadModel + loadShading) */
export interface MonAssets {
  model: Model
  textures: Record<string, Texture>
  motions: (Motion | null)[]
  shading: Shading
}

export interface MonPlacement {
  /** position au sol (unités du modèle, environ des centimètres) */
  position?: Vec3
  /** rotation autour de la verticale, en radians ; 0 = face à la caméra (axe +z) */
  yaw?: number
  scale?: number
}

export interface PlayOptions {
  /** par défaut : ce que dit le mouvement */
  loop?: boolean
  /** durée du fondu avec le mouvement précédent, en secondes (0,25 par défaut) */
  fade?: number
  /** mouvement à reprendre quand un mouvement joué une fois se termine */
  then?: number
  speed?: number
}

export type Anchor = 'center' | 'head' | 'mouth' | 'handL' | 'handR' | 'feet'

export interface ScreenPoint {
  /** pixels CSS depuis le coin haut gauche du canevas */
  x: number
  y: number
  /** faux si le point est derrière la caméra */
  visible: boolean
  world: Vec3
}

export interface Camera {
  /** tourne autour de la cible (radians) */
  yaw: number
  pitch: number
  distance: number
  target: Vec3
  /** ouverture verticale en radians */
  fov: number
}

export interface DecorTexture {
  width: number
  height: number
  rgba: Uint8Array
  /** 'clamp' par défaut */
  wrapU?: 'clamp' | 'repeat' | 'mirror'
  wrapV?: 'clamp' | 'repeat' | 'mirror'
}

/** maillage texturé d'un décor, déjà en coordonnées du monde (le sol des {#Mon} est à y = 0) */
export interface DecorMesh {
  positions: Float32Array
  uvs?: Float32Array | null
  /** RGBA par sommet, 0 à 1 */
  colors?: Float32Array | null
  indices: Uint16Array | Uint32Array
  texture?: DecorTexture | null
  blend?: 'opaque' | 'cutout' | 'alpha' | 'add'
  doubleSided?: boolean
  /** ciel : dessiné derrière tout, suit la caméra */
  sky?: boolean
  /** défilement de la texture par seconde */
  scroll?: [number, number]
}

export interface Lighting {
  /** direction vers la lumière, dans le repère de la caméra */
  direction: Vec3
  /** teinte appliquée aux {#Mon} (1,1,1 = neutre) */
  tint: Vec3
}

export interface SceneOptions {
  quality?: Quality
  /** dégradé du fond : haut puis bas, composantes 0 à 1 */
  background?: [Vec3, Vec3]
  lighting?: Partial<Lighting>
  /** pixels de rendu par pixel CSS (par défaut : celui de l'écran, au plus 2) */
  pixelRatio?: number
  /** fabrique du fil de calcul des surfaces lisses ; null : calcul sur le fil principal (essais) */
  createWorker?: (() => Worker) | null
}

/** ce qu'une couche d'effets reçoit pour dessiner par-dessus la scène (particules, modèles d'effets) */
export interface EffectContext {
  gl: WebGL2RenderingContext
  /** matrices 4x4 en colonnes */
  view: Float32Array
  projection: Float32Array
  width: number
  height: number
  /** secondes depuis la création de la scène */
  time: number
  anchor(monId: string, anchor: Anchor): ScreenPoint | null
}

/** appelée chaque image après la scène, tampon de profondeur rempli ; rendre l'état GL n'est pas nécessaire */
export interface EffectLayer {
  /** ne montre rien (préparation) : le rendu reste celui d'une image sans effet */
  silent?: boolean
  draw(context: EffectContext): void
  update?(seconds: number): void
  /** libère ses ressources ; rappelée aussi après une perte de contexte (tout est alors à recréer) */
  dispose?(gl: WebGL2RenderingContext): void
}

export interface Stats {
  triangles: number
  /** temps processeur passé à envoyer la dernière image, ms */
  cpuMs: number
  programs: number
  /** {#Mon} dont la surface lisse est prête */
  smooth: number
}

/** une couche de décor ou un morceau de ciel : ce que rendent loadStage et loadSky */
export interface StageModelData {
  model: Model
  textures: Record<string, Texture>
  /** par numéro d'emplacement (terrain) ou en liste (ciel) */
  motions: Record<number, Motion> | Motion[]
  name?: string
  /** nom du lieu et lettre de la couche (G sol, N autour, F lointain, B objets), pour un terrain */
  place?: string
  variant?: string
}

export interface StageSet {
  /** couches dans l'ordre de dessin (loadScene(...).stages) */
  stages: StageModelData[]
  /** ciel (loadSky(...)), seulement si loadScene(...).sky est vrai */
  sky?: Record<string, StageModelData> | StageModelData[] | null
}
