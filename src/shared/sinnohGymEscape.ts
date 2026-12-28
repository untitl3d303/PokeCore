// Après un changement fait par un autre joueur : peut-on encore rejoindre l'entrée en marchant (boutons, sauts et
// plateformes compris) ? Sinon la scène ramène le joueur à l'entrée : personne ne reste enfermé.
import { elevationAt, elevationBlocks, nextElevation, startElevation } from './elevation'
import { GYM_STEPS, gymBlocked, gymElevations, gymInit, gymJump, gymPress, gymStep, gymWalls, type GymData, type GymState } from './sinnohGym'
import { wallBlocks, type WallDir } from './tileWalls'

export interface EscapeMap {
  width: number
  height: number
  collision: number[] // murs d'origine de la carte
  elevations?: number[]
}

/**
 * Verchamps : niveau d'eau à l'ouverture de la salle. Moyen quand on entre par la porte ; une partie reprise au milieu
 * retrouve le sien (`saved`), ou à défaut un niveau où la case de départ n'enferme pas.
 */
export function gymWaterStart(data: GymData, map: EscapeMap, saved: number | undefined, at: [number, number], home: [number, number]): number {
  const first = gymInit(data)
  if (at[0] === home[0] && at[1] >= home[1]) return first.level
  const presses = new Map(data.presses)
  const ok = (level: number): boolean => !gymBlocked(data, { ...first, level }, at[0], at[1]) && gymCanLeave(data, map, { ...first, level }, at, home, presses)
  return [saved ?? first.level, first.level, 0, 2].find(ok) ?? first.level
}

export function gymCanLeave(data: GymData, map: EscapeMap, state: GymState, from: [number, number], home: [number, number], presses: Map<string, number>): boolean {
  const elevations = new Map<number, number[] | undefined>() // une fois par niveau : relues à chaque pas
  const height = (s: GymState, x: number, y: number): number => {
    if (!elevations.has(s.level)) elevations.set(s.level, gymElevations(data, s) ?? map.elevations)
    return elevationAt({ width: map.width, elevations: elevations.get(s.level) }, x, y)
  }
  const flat = data.kind === 'canalave'
  const walls = new Map<number, number[] | undefined>()
  const wallsAt = (s: GymState): number[] | undefined => {
    if (!walls.has(s.level)) walls.set(s.level, gymWalls(data, s, map.width))
    return walls.get(s.level)
  }
  const queue: [number, number, number, GymState][] = [[from[0], from[1], flat ? 0 : startElevation(height(state, from[0], from[1])), state]]
  const seen = new Set<string>()
  for (let i = 0; i < queue.length && i < 20000; i++) {
    const [x, y, elev, s] = queue[i]
    if (x === home[0] && y === home[1] && (!flat || s.level === 0)) return true
    for (const [dir, [dx, dy]] of Object.entries(GYM_STEPS)) {
      let nx = x + dx
      let ny = y + dy
      if (gymJump(data, s, nx, ny, dir)) {
        nx += dx
        ny += dy
      }
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue
      const w = wallsAt(s)
      if (w && wallBlocks(w[y * map.width + x], w[ny * map.width + nx], dir as WallDir)) continue
      const g = gymBlocked(data, s, nx, ny)
      const c = map.collision[ny * map.width + nx]
      if (g ?? !((c === 0 || c === 3) && !elevationBlocks(elev, height(s, nx, ny)))) continue
      let next = s
      let e = flat ? 0 : nextElevation(elev, height(s, nx, ny), height(s, x, y))
      const kind = presses.get(`${nx},${ny}`)
      if (kind !== undefined) {
        next = gymPress(data, s, nx, ny, kind)
        if (data.kind === 'pastoria') e = startElevation(height(next, nx, ny))
      }
      const ride = gymStep(data, next, nx, ny)
      if (ride) {
        next = ride.state
        ;[nx, ny] = ride.to
      }
      const key = `${nx},${ny},${e},${next.level},${next.inB.map(Number).join('')}`
      if (seen.has(key)) continue
      seen.add(key)
      queue.push([nx, ny, e, next])
    }
  }
  return false
}
