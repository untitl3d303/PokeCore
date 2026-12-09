// État « à vélo » du joueur local : reste actif d'une carte à l'autre (comme le Surf), musique vélo de la ROM.
import { cyclingMusicAllowed, MUS_CYCLING } from '@shared/bike'
import { audio } from '../audio'

let cycling = false
let where: { group: number; index: number; mapsec?: number } | null = null

export function isCycling(): boolean {
  return cycling
}

// Carte en cours (pour relancer sa musique en descendant de vélo).
export function setBikeMap(group: number, index: number, mapsec: number | undefined): void {
  where = { group, index, mapsec }
  syncMusic()
}

export function setCycling(on: boolean): void {
  if (cycling === on) return
  cycling = on
  syncMusic()
}

// Monter : chanson 282 (sauf lieux exclus) ; descendre : retour à la musique de la carte.
function syncMusic(): void {
  const id = cycling && cyclingMusicAllowed(where?.mapsec) ? MUS_CYCLING : null
  if (audio.setMapMusicOverride(id) && where) void audio.enterMap(where.group, where.index)
}
