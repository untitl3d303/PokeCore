// Types publics du lecteur d'effets (attaques, statuts, Méga-Évolution...). Rien de propre à l'affichage.
import type { Sequence } from './effectSequence'
import type { StageMotion } from './stageTypes'
import type { Model, Texture, Vec3, Vec4 } from './types'

export type BlendMode = 'alpha' | 'add' | 'subtract'

export interface Emitter {
  name: string
  blend: BlendMode
  texture: string | null
  /** seconde texture : opacité multipliée par celle de la première */
  mask?: { texture: string; scale: [number, number]; scroll: number }
  /** particules par salve, image de la première, durée d'émission (Infinity), images entre deux salves */
  rate: number
  start: number
  duration: number
  interval: number
  life: number
  lifeRandom: number
  shape: number
  radius: Vec3
  offset: Vec3
  speed: number
  speedRandom: number
  direction: Vec3
  directionSpeed: number
  drag: number
  gravity: Vec3
  /** trois clés de couleur et leurs instants (part de la vie, 0 à 1) */
  colors: [Vec4, Vec4, Vec4]
  colorTimes: Vec3
  /** seconde couleur de la puce (combinaison non décodée) */
  colors2: [Vec4, Vec4, Vec4]
  /** opacité de départ, puis ses deux variations ; instants de fin de montée et de début de descente */
  alpha: Vec3
  alphaTimes: [number, number]
  size: [number, number]
  scaleStart: [number, number]
  scaleRise: [number, number]
  scaleEnd: [number, number]
  scaleTimes: [number, number]
  rotation: number
  rotationRandom: number
  spin: number
  spinRandom: number
  /** planche d'images : colonnes, lignes, suite des cases jouées sur la vie */
  columns: number
  rows: number
  frames: number[]
  /** reflets de la texture : 2 = une moitié dessinée, répétée en miroir */
  repeat: [number, number]
  /** s'oriente selon sa direction (supposé) */
  aligned: boolean
  /** couchée sur le sol au lieu de faire face à la caméra */
  flat?: boolean
}

export interface ParticleSet {
  name: string
  emitters: Emitter[]
  textures: Record<string, Texture>
}

export interface EffectModel {
  name: string
  models: Model[]
  textures: Record<string, Texture>
  /** par modèle : couleur constante lue par chaque étage de combinaison */
  order: Record<string, number[]>
}

export interface Effect {
  /** numéro d'entrée dans a/0/8/8 (numéro d'attaque de 1 à 728) */
  id: number
  sequence: Sequence
  particles: Record<number, ParticleSet>
  models: Record<number, EffectModel>
  motions: Record<number, StageMotion>
  /** ressources citées mais illisibles */
  missing: number[]
}

export interface Actor {
  /** au sol */
  position: Vec3
  height: number
  /** points mesurés sur le modèle, en coordonnées du monde ; sinon déduits de la hauteur */
  center?: Vec3
  head?: Vec3
  mouth?: Vec3
  /** encombrement au sol */
  radius?: number
  /** orientation (radians, 0 : vers +z) : sert quand il agit sans cible */
  yaw?: number
}

export interface Actors {
  attacker: Actor
  defender: Actor
}

export type Side = 0 | 1

export interface MonState {
  /** déplacement depuis la place d'origine, secousse comprise */
  offset: Vec3
  scale: Vec3
  /** radians */
  rotation: Vec3
  visible: boolean
  /** null = pas de teinte ; alpha = force */
  tint: Vec4 | null
  /** vitesse de ses mouvements (0 = figé) */
  motionSpeed: number
}

export type EffectEvent =
  | { type: 'attack'; side: Side; kind: 'physical' | 'special'; code: number }
  | { type: 'motion'; side: Side; slot: number }
  | { type: 'form'; side: Side }
  /** slot : emplacement de lecture, que les deux commandes suivantes visent */
  | { type: 'sound'; id: number; volume: number; slot: number }
  /** rampe de volume (0 à 127) sur tant d'images */
  | { type: 'soundVolume'; slot: number; from: number; to: number; frames: number }
  /** arrêt, avec un fondu de tant d'images */
  | { type: 'soundStop'; slot: number; frames: number }
  | { type: 'impact' }

export interface DrawnModel {
  key: number
  resource: number
  position: Vec3
  /** radians, appliqués X puis Y puis Z */
  rotation: Vec3
  scale: Vec3
  motion: number | null
  motionFrame: number
}

export interface DrawnParticle {
  resource: number
  texture: string | null
  blend: BlendMode
  position: Vec3
  /** largeur et hauteur, unités du monde ; la particule fait face à la caméra */
  size: [number, number]
  /** radians, autour de l'axe de vue */
  rotation: number
  color: Vec4
  color2: Vec4
  /** particule allongée : direction (monde) de sa hauteur ; null : droite face à la caméra */
  axis: Vec3 | null
  /** avancée en plus vers la caméra (marques d'impact) */
  lift?: number
  /** partie de la texture : u, v, largeur, hauteur (v vers le haut). Au-delà de 1 : répétition en MIROIR */
  uv: Vec4
  /** grain d'opacité : texture, partie lue (u, v, largeur, hauteur), répétée */
  mask?: { texture: string; uv: Vec4 }
}

export interface EffectCamera {
  eye: Vec3
  target: Vec3
}

export interface EffectFrame {
  frame: number
  done: boolean
  models: DrawnModel[]
  particles: DrawnParticle[]
  attacker: MonState
  defender: MonState
  /** null = caméra du combat */
  camera: EffectCamera | null
  screen: { color: Vec4; shake: number; sway: number }
  events: EffectEvent[]
}
