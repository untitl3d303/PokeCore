// Pyramide de Combat : l'étage en cours (reconstruit depuis les graines de la sauvegarde : même étage après une pause ou un combat),
// les dresseurs de l'étage (tirés une fois, gardés) et les phrases d'indice.
import type { TentData, TentState } from '@shared/battleTent'
import { scaledTrainerId, type FrontierData } from '@shared/frontier'
import { HALLS, hallOf, hallStreak, type HallState } from '@shared/frontierHalls'
import { PYRAMID_FLOORS, newPyramid, pyramidRound, trainersLeft, type PyramidState, type PyramidTables } from '@shared/frontierPyramid'
import { buildFloor, type PyramidFloor } from '@shared/pyramidFloor'
import type { SaveData } from '@shared/mon'
import { loadFrontier } from './frontierTower'
import { loadSave } from './saveStore'

export interface PyramidLive {
  save: SaveData
  s: TentState
  st: HallState
  pyr: PyramidState
  f: FrontierData
  t: PyramidTables
  floor: PyramidFloor
  lvl: number
  streak: number
  n: number // étage (0 à 6)
}

export const pyramidOf = (st: HallState): PyramidState => (st.pyramid ??= newPyramid())

// Étage dessiné pour un état donné (pur : même graines = même étage)
export function floorOf(t: PyramidTables, pyr: PyramidState, n: number): PyramidFloor {
  return buildFloor(t, pyr.randoms, Math.max(0, Math.min(PYRAMID_FLOORS - 1, n)))
}

// Dresseurs de l'étage : un dresseur différent par personnage, de la tranche de la série (GetUniqueTrainerId)
export function ensureTrainers(f: FrontierData, pyr: PyramidState, floor: PyramidFloor, streak: number, n: number, rng: () => number = Math.random): void {
  if (pyr.trainerIds.length >= floor.trainers) return
  const challengeNum = Math.floor(streak / PYRAMID_FLOORS)
  const ids: number[] = []
  while (ids.length < floor.trainers) {
    let id = 0
    for (let guard = 0; guard < 10000; guard++) {
      id = scaledTrainerId(f, challengeNum, n, rng)
      if (!ids.includes(id)) break
    }
    ids.push(id)
  }
  pyr.trainerIds = ids
}

// État vivant du défi (null si aucun défi de la Pyramide ou ROM non lue)
export async function pyramidLive(save?: SaveData): Promise<PyramidLive | null> {
  const sv = save ?? (await loadSave())
  const s = sv.tent
  const f = await loadFrontier()
  if (!s || s.facility !== 'fpyramid' || !f?.pyramid) return null
  const st = hallOf(s, HALLS.pyramid)
  const pyr = pyramidOf(st)
  const lvl = s.lvlMode === 1 ? 1 : 0
  const streak = hallStreak(st, HALLS.pyramid, 0, lvl)
  const n = Math.max(0, Math.min(PYRAMID_FLOORS - 1, s.battleNum))
  const floor = floorOf(f.pyramid, pyr, n)
  return { save: sv, s, st, pyr, f, t: f.pyramid, floor, lvl, streak, n }
}

// Personnage « localId » de l'étage : dresseur (1 à numTrainers) ou objet
export const isTrainerId = (floor: PyramidFloor, localId: number): boolean => localId >= 1 && localId <= floor.trainers

export function remaining(l: Pick<PyramidLive, 'floor' | 'pyr'>): { items: number; trainers: number } {
  const { floor, pyr } = l
  return {
    items: floor.objects.filter((o) => !o.trainer && !pyr.taken.includes(o.localId)).length,
    trainers: trainersLeft(floor.trainers, pyr.flags)
  }
}
export { pyramidRound }
export type { TentData }
