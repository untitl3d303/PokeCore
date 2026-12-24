// Les salles de la Grotte Retour, retrouvées dans la table des zones : mêmes quatre premiers caractères de
// nom interne, rangées dans l'ordre entrée, première salle, salle d'un pilier, salle de la créature, salles.
import { TURNBACK_PILLARS, turnbackNext, type TurnbackZones } from '../../../shared/sinnohTurnback'
import type { NdsRom } from '../ndsRom'
import { readZoneHeaders } from './gen4Maps'
import { readEvents } from './gen4Events'

const PREFIX = 'D17R'
const ROOMS = TURNBACK_PILLARS * 6

export function turnbackZones(rom: NdsRom): (TurnbackZones & { entranceWarp: number }) | null {
  const all = readZoneHeaders(rom).filter((z) => z.name.startsWith(PREFIX)).sort((a, b) => a.name.localeCompare(b.name))
  if (all.length < 4 + ROOMS) return null // les suivantes ne servent pas
  const [entrance, hall, pillar, last] = all
  const rooms = all.slice(4, 4 + ROOMS)
  // la porte de l'entrée qui mène à la première salle : là où l'on revient
  const entranceWarp = readEvents(rom, entrance.events).doors.findIndex((d) => d.zone === hall.id)
  if (entranceWarp < 0) return null
  return { entrance: entrance.id, hall: hall.id, pillar: pillar.id, last: last.id, rooms: rooms.map((z) => z.id), entranceWarp }
}

/** Prochaine salle : numéro de zone, plus (porte d'arrivée + 1) × 4096 quand elle est imposée ; 0 = inconnue. */
export function turnbackRoll(rom: NdsRom, pillars: number, rooms: number): number {
  const z = turnbackZones(rom)
  if (!z) return 0
  const next = turnbackNext(z, pillars, rooms)
  return next + (next === z.entrance ? (z.entranceWarp + 1) * 4096 : 0)
}
