// Grotte Retour : à chaque salle, trois des quatre portes mènent à une salle tirée au sort.
// Celle par laquelle on est arrivé ramène à la première salle.
import type { WarpEvent } from './maps'

const SIDES = 4
export const TURNBACK_PILLARS = 3 // piliers vus : la porte mène à la créature
export const TURNBACK_ROOMS = 30 // salles traversées sans les trois piliers : retour au début
export const TURNBACK_PILLAR_CHANCE = 0.25

export interface TurnbackZones {
  entrance: number
  hall: number // première salle : remet les compteurs à zéro
  pillar: number
  last: number // salle de la créature
  rooms: number[] // salles ordinaires, six par palier (piliers déjà vus)
}

export function turnbackNext(z: TurnbackZones, pillars: number, rooms: number, random: () => number = Math.random): number {
  if (pillars >= TURNBACK_PILLARS) return z.last
  if (rooms >= TURNBACK_ROOMS) return z.entrance
  if (random() < TURNBACK_PILLAR_CHANCE) return z.pillar
  const step = z.rooms.length / TURNBACK_PILLARS
  return z.rooms[Math.max(0, pillars) * step + Math.floor(random() * step)]
}

export interface Redirect { group: number; index: number; warpId?: number; back: { group: number; index: number } }

/** Les quatre portes de salle mènent à la carte donnée ; celle d’arrivée (la plus proche de `from`) ramène à `back`. */
export function redirectWarps(warps: WarpEvent[], from: { x: number; y: number }, to: Redirect): WarpEvent[] {
  const far = (w: WarpEvent): number => Math.abs(w.x - from.x) + Math.abs(w.y - from.y)
  const keep = warps.reduce((best, w, i) => (far(w) < far(warps[best]) ? i : best), 0)
  return warps.map((w, i) => {
    if (i >= SIDES) return w // la sortie de la première salle
    if (i === keep) return { ...w, ...to.back }
    return { ...w, group: to.group, index: to.index, warpId: to.warpId ?? w.warpId }
  })
}
