// Sinnoh : plateforme élévatrice (Île de Fer, Ligue). Elle est à l'étage du joueur quand il entre, se déclenche en
// marchant dessus et l'emporte. Règles pures, testées à part ; l'image et les hauteurs viennent de la ROM.
import type { GymPiece } from './sinnohGymArt'

export const LIFT_W = 3
export const LIFT_H = 2
const PX = 0.6 // points d'écran par unité de hauteur (même projection que le décor)
const STEP = 12 // dénivelé en points d'écran qui arrête un pas (20 unités, comme les autres bords)

export interface DsLiftData {
  zone: number
  x: number // coin nord-ouest de la plateforme, en cases
  y: number
  low: number // hauteurs d'arrêt, en unités du jeu (16 = une case)
  high: number
  at: [number, number] // origine du modèle, en pixels de la carte
  oneWay: boolean // Ligue : une fois en haut, elle ne redescend plus
  piece?: GymPiece
}

export const onLift = (l: DsLiftData, x: number, y: number): boolean => x >= l.x && x < l.x + LIFT_W && y >= l.y && y < l.y + LIFT_H

export const liftPx = (height: number): number => Math.round(height * PX)

/** Ce qui est gardé dans la partie : salle et étage du dernier arrêt. */
export const liftMemo = (l: DsLiftData, up: boolean): number => l.zone * 2 + (up ? 1 : 0)

/** Étage de la plateforme à l'entrée (vrai = en haut) : celui du sol sous le joueur ; debout dessus, celui gardé. */
export function liftUpAt(l: DsLiftData, floor: readonly number[], width: number, x: number, y: number, memo?: number): boolean {
  if (onLift(l, x, y)) return memo === liftMemo(l, true)
  const h = floor[y * width + x] ?? 0
  return Math.abs(h - liftPx(l.high)) < Math.abs(h - liftPx(l.low))
}

/** Sol de la salle avec la plateforme à cette hauteur. */
export function liftFloor(l: DsLiftData, floor: readonly number[], width: number, height: number): number[] {
  const out = floor.slice()
  for (let y = l.y; y < l.y + LIFT_H; y++) for (let x = l.x; x < l.x + LIFT_W; x++) out[y * width + x] = liftPx(height)
  return out
}

/** Vrai si le bord de la plateforme arrête ce pas : l'autre case est à un autre étage. */
export function liftStops(l: DsLiftData, floor: readonly number[], width: number, fx: number, fy: number, tx: number, ty: number): boolean {
  if (onLift(l, fx, fy) === onLift(l, tx, ty)) return false
  return Math.abs((floor[fy * width + fx] ?? 0) - (floor[ty * width + tx] ?? 0)) >= STEP
}
