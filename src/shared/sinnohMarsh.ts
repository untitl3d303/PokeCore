// Tramway du Grand Marais, télé de la bibliothèque : types et calculs purs.
import type { GymPiece } from './sinnohGymArt'

export const SINNOH_TRAM_VAR = 0x5f02 // arrêt du tramway + 1 (0 : jamais bougé)
export const TRAM_CALL = 3
export const TRAM_RIDE = 4
export const TRAM_AT = 5
export const TRAM_NOT_AT = 6
/** Au départ le tramway attend aux zones 5 et 6. */
export const tramStop = (saved: number | undefined): number => (saved ? saved - 1 : 2)

export const SE_BINOCULARS = 1657 // SEQ_SE_DP_KASYA (numéro lu dans la ROM de Platine, voir l'essai)
const TILE = 16
// Cases de la matrice du marais (supposé : lues dans la décompilation, les gares de la ROM y correspondent).
export const TRAM_X = 66 * TILE // bord gauche de la case 66
export const TRAM_ROWS = [40, 82, 108]

/** Case où le wagon commence à freiner, selon l'arrêt de départ et d'arrivée. */
export const tramSlowRow = (from: number, to: number): number => (to === 0 ? 46 : to === 2 ? 100 : from === 0 ? 74 : 88)

// Images par case (30 par seconde) de la marche, du plus lent au plus rapide (supposé : mouvements de la console).
export const RIDE_TILE_FRAMES = [32, 16, 8, 8, 4, 4, 2]

/** Trajet à bord : images de chaque case entre la rangée de départ et la rangée d'arrivée du joueur. */
export function ridePlan(from: number, to: number, slow: number): { frames: number; sound?: 'go' | 'brake' }[] {
  const dir = to > from ? 1 : -1
  const out: { frames: number; sound?: 'go' | 'brake' }[] = []
  let level = 0
  for (let row = from; row !== to; row += dir) {
    const step: { frames: number; sound?: 'go' | 'brake' } = { frames: RIDE_TILE_FRAMES[level] }
    const before = dir > 0 ? row < slow : row > slow
    if (before && level < RIDE_TILE_FRAMES.length - 1) {
      if (level === 0) step.sound = 'go'
      level++
    } else if (!before && level > 0) {
      if (level === RIDE_TILE_FRAMES.length - 1) step.sound = 'brake'
      level--
    }
    out.push(step)
  }
  return out
}

/** Wagon appelé : sa position (unités du monde) à chaque image, jusqu'à la gare. `speeds` et `frames` viennent de la ROM. */
export function callPlan(from: number, to: number, slow: number, speeds: number[], frames: number[]): { path: number[]; brakeAt: number } {
  const dir = to > from ? 1 : -1
  let z = from
  let level = 0
  let count = 0
  let brakeAt = -1
  const path: number[] = []
  while (z !== to && path.length < 4000) {
    z += dir * speeds[level]
    if (dir * (to - z) < 0) z = to
    const tile = Math.trunc((z - TILE / 2) / TILE)
    if (level < frames.length - 1 && (dir > 0 ? tile >= slow : tile <= slow)) {
      if (++count >= frames[level]) {
        if (level === 0) brakeAt = path.length
        level++
        count = 0
      }
    }
    path.push(z)
  }
  return { path, brakeAt }
}

export interface DsTram {
  piece: GymPiece
  originX: number // coin de la zone dans la matrice (cases)
  originZ: number
  speeds: number[] // unités du monde par image
  frames: number[]
  se: { start: number; go: number; brake: number } // bruitages (numéros de chanson)
}

/** Images 256 x 192 (les lignes : 256 x 256) de l'écran de télé, de l'arrière vers l'avant. */
export interface DsLibraryTv {
  back: string
  lines: string
  frame: string
}

export interface DsMarsh {
  tram?: DsTram
  tv?: DsLibraryTv
  sight?: { zone: number; x: number; y: number } // jumelles du phare : ce qu'elles montrent
}
