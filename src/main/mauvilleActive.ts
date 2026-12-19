// Specials de Lavandia et de la Piste Cyclable sur la ROM active (calculs : romMauville.ts).
import { runCyclingResults, runCyclingRoadState, runGridSpecial, type CyclingResults, type Grid, type MetaSet } from './romMauville'
import { activeReader } from './romSpecials'

export async function gridSpecial(id: number, grid: Grid, v8004: number): Promise<MetaSet[] | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runGridSpecial(r, id, grid, v8004)
  } catch {
    return null
  }
}

export async function cyclingResults(frames: number, collisions: number): Promise<CyclingResults | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runCyclingResults(r, frames, collisions)
  } catch {
    return null
  }
}

export async function cyclingRoadState(from: { group: number; index: number }, vars: Record<number, number>): Promise<Record<number, number> | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runCyclingRoadState(r, from, vars)
  } catch {
    return null
  }
}
