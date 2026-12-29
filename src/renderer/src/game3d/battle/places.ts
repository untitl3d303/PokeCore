// Où se tiennent les combattants (places de stageScene, écartées quand ils sont gros) et comment les cadrer.
import { CAMERA, FACING, PLACES } from '../../../../shared/n3ds/stageScene'
import type { Vec3 } from '../types'
import type { Box } from './camera'

export interface Size {
  /** rayon horizontal et hauteur du modèle tel qu'il est montré */
  radius: number
  height: number
  bottom: number
}

/** angles de vue et ouverture : ceux de stageScene.CAMERA */
export function baseView(mode: 'singles' | 'doubles'): { yaw: number; pitch: number; fov: number } {
  const c = CAMERA[mode === 'doubles' ? 'double' : 'single']
  const d = [c.eye[0] - c.target[0], c.eye[1] - c.target[1], c.eye[2] - c.target[2]]
  const length = Math.hypot(d[0], d[1], d[2])
  return { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / length), fov: ((mode === 'doubles' ? 40 : 38) * Math.PI) / 180 }
}

export function home(mode: 'singles' | 'doubles', key: string, size: Size | null): { position: Vec3; yaw: number } {
  const [side, pos] = key.split(':')
  const near = side === 'p1'
  const places = PLACES[mode === 'doubles' ? 'double' : 'single'][near ? 'near' : 'far']
  const at = places[Number(pos)] ?? places[0]
  const extra = Math.max(0, (size?.radius ?? 0) - 100)
  // les gros reculent, et s'écartent l'un de l'autre en double
  // de notre côté, davantage : un géant au milieu cache l'adversaire d'en face
  const sideways = mode === 'doubles' ? Math.sign(at[0] - (places[0][0] + places[1][0]) / 2) * extra * (near ? 1 : 0.6) : (near ? -1 : 1) * extra * 0.35
  return { position: [at[0] + sideways, at[1], at[2] + (near ? 1 : -1) * extra * 0.7], yaw: near ? FACING.near : FACING.far }
}

/** boîte d'un combattant pour le cadrage (le rayon est resserré : ailes et queues peuvent effleurer les bords) */
export function boxOf(position: Vec3, size: Size): Box {
  const r = size.radius * 0.75
  return {
    min: [position[0] - r, position[1] + Math.max(0, size.bottom), position[2] - r * 0.5],
    max: [position[0] + r, position[1] + Math.max(0, size.bottom) + size.height, position[2] + r * 0.5]
  }
}
