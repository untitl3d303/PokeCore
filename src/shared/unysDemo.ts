// Cinématiques 3D d'Unys (commande 340) : ce que la fenêtre reçoit, et les calculs purs pour les jouer (caméra,
// visibilité des morceaux, commandes datées en images de la caméra).
import { g3dBlocks, g3dDict } from './ds3d/g3d'
import type { Light } from './unysDemoLight'

export interface DemoUnit {
  model: Uint8Array
  anims: Uint8Array[]
}
export interface DemoCmd {
  type: number
  frame: number // -1 : au départ
  params: number[]
  text?: string // message : la phrase, lue d'avance
}
export interface DemoData {
  camera: Uint8Array
  units: DemoUnit[]
  cmds: DemoCmd[]
  endCmds: DemoCmd[]
  fps: number // images de la caméra par seconde : 30 ou 60
  fovy: number // degrés
  near: number
  far: number
  clear: number // couleur 15 bits
  fadeIn: { white: boolean; frames: number }
  fadeOut: { white: boolean; frames: number }
  light: Light | null
  over?: boolean // par-dessus le terrain : fond transparent
  screen?: Uint8Array // image de l'écran (256x256) mise à la place des textures des modèles
  swaps?: Record<string, Uint8Array> // textures remplacées, par nom
}
export const DEMO_CMD = { se: 1, seStop: 2, bgmPlay: 6, bgmStop: 7, bgmFade: 8, bgmChange: 9, brightness: 10, flash: 11, message: 14, telop: 15, camera: 18, end: 19 } as const

export interface DemoCurve {
  frames: number
  at: (f: number) => { rotation: number[]; position: number[] } // degrés ; unités du monde
}

/** Courbe d'une caméra : images, trois indicateurs (échelle, rotation, déplacement), puis trois flottants par valeur. */
export function parseDemoCurve(b: Uint8Array): DemoCurve {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const frames = v.getUint32(0, true)
  const [scale, rotation, translation] = [b[4], b[5], b[6]]
  const size = 12 * ((scale ? 1 : 0) + (rotation ? 1 : 0) + (translation ? 1 : 0))
  const three = (o: number): number[] => [0, 4, 8].map((k) => v.getFloat32(o + k, true))
  return {
    frames,
    at: (f) => {
      const o = 8 + Math.max(0, Math.min(frames - 1, Math.floor(f))) * size + (scale ? 12 : 0)
      return { rotation: rotation ? three(o) : [0, 0, 0], position: translation ? three(o + (rotation ? 12 : 0)) : [0, 0, 0] }
    }
  }
}

/** Matrice vue × projection (colonnes) d'une caméra placée et tournée (x, puis y, puis z), qui regarde vers -z. */
export function demoViewProjection(position: number[], rotation: number[], fovy: number, aspect: number, near: number, far: number): Float32Array {
  const [x, y, z] = rotation.map((d) => (d * Math.PI) / 180)
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
  // axes de la caméra dans le monde : les colonnes de Rz·Ry·Rx
  const right = [cz * cy, sz * cy, -sy]
  const up = [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx]
  const back = [cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx]
  const dot = (a: number[]): number => a[0] * position[0] + a[1] * position[1] + a[2] * position[2]
  const f = 1 / Math.tan((fovy * Math.PI) / 360)
  const [a, b] = [(far + near) / (near - far), (2 * far * near) / (near - far)]
  const view = [right, up, back].map((axis) => [axis[0], axis[1], axis[2], -dot(axis)])
  const row = (i: number, k: number): number => (i === 0 ? (view[0][k] * f) / aspect : i === 1 ? view[1][k] * f : i === 2 ? view[2][k] * a + (k === 3 ? b : 0) : -view[2][k])
  return Float32Array.from({ length: 16 }, (_, n) => row(n % 4, Math.floor(n / 4)))
}

/** Animation de visibilité (BVA0) : les nœuds éteints à l'image f ; null si le fichier n'en est pas une. */
export function parseDemoVisibility(b: Uint8Array): { frames: number; hidden: (f: number) => Set<number> } | null {
  const block = g3dBlocks(b).get('VIS0')
  const first = block === undefined ? undefined : g3dDict(b, block + 8)[0]
  if (block === undefined || !first) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const anim = block + v.getUint32(first.at, true)
  const frames = v.getUint16(anim + 4, true)
  const nodes = v.getUint16(anim + 6, true)
  return {
    frames,
    hidden: (f) => {
      const out = new Set<number>()
      const from = (Math.floor(f) % frames) * nodes
      for (let n = 0; n < nodes; n++) if (!((v.getUint32(anim + 12 + ((from + n) >>> 5) * 4, true) >>> ((from + n) & 31)) & 1)) out.add(n)
      return out
    }
  }
}
