// Allures du héros (logique pure), lues dans le code de la ROM Rouge Feu FR avec scripts/thumbdis.mjs.
// - Choix de l'allure (0x805BAD8) : Surf -> action 0x1D-0x20 ; B tenu ET drapeau 0x82F (Chaussures de course,
//   FlagGet 0x806E6F4) ET course permise (0x80BD634 : octet 0x19 bit 1 de l'en-tête de carte, et pas une case
//   de comportement 0x0A) -> course 0x3D-0x40 ; sinon marche 0x10-0x13. Vélo : 0x31-0x34.
// - Vitesses (table des actions 0x83A09AC, InitMovementNormal 0x80647BC, durées 0x83A15A0 = 16, 8, 6, 4, 2) :
//   marche vitesse 0 = 16 images par case, Surf et course vitesse 1 = 8, vélo vitesse 2 = 6.
// - Animations (table du héros, objet d'événement 0, info + 24) ; chaque pas reprend l'animation au pied suivant
//   (SetStepAnimHandleAlternation) :
//   marche « Go » 3:8 0:8 4:8 0:8 (pied la moitié du pas, puis debout) ;
//   vélo et Surf « GoFast » 3:4 0:4 4:4 0:4 (vélo : 4 images de pied sur 6) ;
//   course (0x80635E0) images 9-17 : 9:5 10:3 9:5 11:3 (penché 5 images, foulée 3).
import type { Direction } from './maps'

export type Gait = 'walk' | 'run' | 'bike' | 'surf'

export const FLAG_RUNNING_SHOES = 0x82f
export const RUN_DISALLOWED_BEHAVIOR = 0x0a
export const GBA_FRAME_MS = 1000 / 59.7275 // une image de la GBA

// Vélo : 5 images au lieu des 6 de la ROM (demande du joueur, step 380 : un peu plus rapide).
const TILE_FRAMES: Record<Gait, number> = { walk: 16, run: 8, bike: 5, surf: 8 }

export const tileFrames = (g: Gait): number => TILE_FRAMES[g]
export const stepMs = (g: Gait): number => TILE_FRAMES[g] * GBA_FRAME_MS

export interface RunContext {
  bHeld: boolean
  shoes: boolean // drapeau 0x82F posé (Chaussures de course reçues)
  mapRunOk: boolean // en-tête de carte : course permise (dehors, grottes ; pas dans les maisons)
  behavior?: number // comportement de la case sous le joueur
}

export function canRun(c: RunContext): boolean {
  return c.bHeld && c.shoes && c.mapRunOk && c.behavior !== RUN_DISALLOWED_BEHAVIOR
}

export function gaitOf(surfing: boolean, cycling: boolean, running: boolean): Gait {
  if (surfing) return 'surf'
  if (cycling) return 'bike'
  return running ? 'run' : 'walk'
}

// Pose pendant un pas : `walk` = pied (0/1) ou null (debout) ; `run` = images de course 9-17.
export interface StepPose {
  walk: 0 | 1 | null
  run: boolean
}

// Pose à `elapsed` images GBA depuis le début du pas ; `foot` = pied de ce pas ; `runSheet` = la planche a la course.
export function stepPose(g: Gait, elapsed: number, foot: 0 | 1, runSheet: boolean): StepPose {
  if (g === 'run' && runSheet) return elapsed < 5 ? { walk: null, run: true } : { walk: foot, run: true }
  // Marche : pied 12 images sur 16 (la ROM en montre 8 puis 8 debout ; trop saccadé à l'écran, step 380).
  // « GoFast » (vélo, Surf) : 4 images de pied, ramenées à la durée du pas si elle est plus courte.
  const stepFrames = g === 'walk' ? 12 : Math.min(4, TILE_FRAMES[g] - 1)
  return { walk: elapsed < stepFrames ? foot : null, run: false }
}

const STAND: Record<Direction, number> = { down: 0, up: 1, left: 2, right: 2 }
const WALK: Record<Direction, [number, number]> = { down: [3, 4], up: [5, 6], left: [7, 8], right: [7, 8] }
const RUN_LEAN: Record<Direction, number> = { down: 9, up: 12, left: 15, right: 15 }
const RUN_STRIDE: Record<Direction, [number, number]> = { down: [10, 11], up: [13, 14], left: [16, 17], right: [16, 17] }
export const RUN_FRAMES = 18 // planche avec la course (images 0-17)

// Image de la planche pour une pose (même ordre que npcMove.frameFor ; course seulement si la planche a 18 images).
export function poseFrame(frames: number, dir: Direction, walk: 0 | 1 | null, run = false): number {
  if (run && frames >= RUN_FRAMES) return walk === null ? RUN_LEAN[dir] : RUN_STRIDE[dir][walk]
  let f = STAND[dir]
  if (walk !== null && frames >= 9) f = WALK[dir][walk]
  return f >= frames ? 0 : f
}
