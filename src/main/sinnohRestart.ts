// Sinnoh : une partie commencée avant l'histoire (jamais passée par la scène de la chambre) est remise au vrai début.
// Elle garde l'équipe, le Sac, l'argent, les chaussures, le vélo, les badges et les dresseurs battus.
import type { SaveData, SaveLocation } from '@shared/mon'
import { SINNOH_ASK_GENDER } from '@shared/sinnohLooks'

/** Posé une fois : la partie a son début d'histoire (nouvelle, ou déjà vérifiée). */
export const SINNOH_HOME_SEEN = 0x2fffc
const TEMP_FLAGS = 0x20
const STORY_FLAGS = 0x10000 // en dessous : drapeaux du moteur (chaussures, dex...)
const MARKS = 0x2ff00 // au-dessus : marques de la sauvegarde, dresseurs battus, badges

export interface SinnohStart {
  location: SaveLocation
  introVar?: number // variable de la toute première scène de la chambre (0 tant qu'elle n'est pas jouée)
  flags: number[] // état d'une nouvelle partie de la ROM
  vars: Record<number, number>
}

export function restartAtBedroom(d: SaveData, start: SinnohStart): void {
  const played = start.introVar === undefined || !!d.story.vars[start.introVar]
  if (!played) {
    const kept = d.story.flags.filter((f) => f >= MARKS || (f >= TEMP_FLAGS && f < STORY_FLAGS))
    d.story.flags = [...new Set([...kept, ...start.flags, SINNOH_ASK_GENDER])]
    d.story.vars = { ...start.vars }
    d.location = start.location
    delete d.sinnohRespawn
  }
  d.story.flags.push(SINNOH_HOME_SEEN)
}
