// Le hall des Concours de Platine et sa scène, trouvés par leurs personnages.
import { sinnohMapId } from '../../../shared/sinnoh'
import type { NdsRom } from '../ndsRom'
import { readGen4Contest } from './gen4ContestData'
import { readEvents } from './gen4Events'
import { readZoneHeaders } from './gen4Maps'
import { readZone } from './gen4Zone'

const OFFICIAL_DESK = 9806 // script de l'hôtesse du concours officiel
const STAGE_LOOKS = [101, 102, 103, 104, 105] // les quatre concurrents et le gagnant : apparences variables

export interface ContestPlaces {
  lobby: { group: number; index: number; x: number; y: number } // devant le comptoir
  stage: { group: number; index: number }
}

const PLAYER_ATTIRE = [186, 187] // le héros et l'héroïne en tenue de concours

/** Apparences que la scène peut avoir à montrer : les dresseurs adverses et la tenue du joueur. */
export const contestLooks = (rom: NdsRom): number[] => [...new Set([...PLAYER_ATTIRE, ...readGen4Contest(rom).opponents.map((o) => o.gfx)])].filter(Boolean)

const cache = new WeakMap<NdsRom, ContestPlaces | null>()

export function contestPlaces(rom: NdsRom): ContestPlaces | null {
  const known = cache.get(rom)
  if (known !== undefined) return known
  let lobby: ContestPlaces['lobby'] | undefined
  let stage: ContestPlaces['stage'] | undefined
  for (const zone of readZoneHeaders(rom)) {
    try {
      const people = readEvents(rom, zone.events).people
      const desk = people.find((p) => p.script === OFFICIAL_DESK)
      if (desk && !lobby) {
        const map = readZone(rom, zone)
        lobby = { ...sinnohMapId(zone.id), x: desk.x - map.originX, y: desk.z - map.originZ + 2 }
      }
      if (!stage && STAGE_LOOKS.every((s) => people.some((p) => p.sprite === s))) stage = sinnohMapId(zone.id)
    } catch {
      continue
    }
  }
  const got = lobby && stage ? { lobby, stage } : null
  cache.set(rom, got)
  return got
}
