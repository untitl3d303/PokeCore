// État d'un effet en cours : {#Mon}, objets (particules et modèles), interpolations.
import { seeded, type Particle, type Random } from './effectEmit'
import type { EffectCamera, MonState } from './effectTypes'
import type { Vec3, Vec4 } from './types'

export interface Thing {
  /** marque d'impact : avancée vers la caméra pour passer devant le corps touché */
  lift?: number
  resource: number
  born: number
  end: number
  position: Vec3
  scale: Vec3
  /** degrés (modèles) */
  rotation: Vec3
  motion: number | null
  motionStart: number
  follow: { side: 0 | 1; point: number } | null
  bone: { object: number; name: string } | null
  random: Random
}

/** semis d'un même modèle (rochers, piques) */
export interface Cloud extends Thing {
  count: number
  life: number
  span: number
  volume: Vec3
  pieces: { born: number; offset: Vec3; rotation: Vec3 }[]
}

export interface Mon extends Omit<MonState, 'offset' | 'rotation'> {
  move: Vec3
  shake: Vec3
  rotation: Vec3
}

export interface Tween {
  key: string
  start: number
  end: number
  apply: (t: number) => void
  done?: () => void
}

export interface State {
  frame: number
  /** image du dernier coup porté à chaque camp */
  hitAt: [number, number]
  particleThings: Map<number, Thing>
  models: Map<number, Thing>
  clouds: Map<number, Cloud>
  mons: [Mon, Mon]
  tweens: Tween[]
  particles: Particle[]
  camera: EffectCamera | null
  color: Vec4
  /** secousse de la caméra : horizontale et verticale */
  shake: [number, number]
}

const mon = (): Mon => ({ move: [0, 0, 0], shake: [0, 0, 0], scale: [1, 1, 1], rotation: [0, 0, 0], visible: true, tint: null, motionSpeed: 1 })

export const initialState = (): State => ({
  frame: -1,
  hitAt: [-1, -1],
  particleThings: new Map(),
  models: new Map(),
  clouds: new Map(),
  mons: [mon(), mon()],
  tweens: [],
  particles: [],
  camera: null,
  color: [0, 0, 0, 0],
  shake: [0, 0]
})

export const thing = (resource: number, start: number, end: number, seed: number, position: Vec3): Thing => ({
  resource,
  born: start,
  end,
  position,
  scale: [1, 1, 1],
  rotation: [0, 0, 0],
  motion: null,
  motionStart: start,
  follow: null,
  bone: null,
  random: seeded(seed)
})

export const lerp = <T extends number[]>(a: T, b: T, t: number): T => a.map((v, i) => v + (b[i] - v) * t) as T
