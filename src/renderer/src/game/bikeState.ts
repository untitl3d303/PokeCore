// État « à vélo » du joueur local : reste actif d'une carte à l'autre (comme le Surf), musique vélo de la ROM.
// Émeraude : vélo Course (accélère case après case) ou Cross ; Rouge Feu : Bicyclette.
import { cyclingMusicAllowed, DS_HIGH_GEAR_FRAMES, DS_LOW_GEAR_FRAMES, MACH_TILE_FRAMES, MUS_CYCLING, type BikeKind } from '@shared/bike'
import { audio } from '../audio'

let cycling: BikeKind | null = null
let where: { group: number; index: number; mapsec?: number } | null = null
let music = { song: MUS_CYCLING, quiet: [97, 123, 132] }
let machLevel = 0 // vélo Course : cran de vitesse (0 = marche, 2 = le plus rapide)

export function isCycling(): boolean {
  return cycling !== null
}

export function bikeKind(): BikeKind | null {
  return cycling
}

// Héroïne (choisie au discours d'ouverture) : le Vélo Cross montre ses images à elle.
let girl = false
export function setBikeGirl(g: boolean): void {
  girl = g
}
export function bikeGirl(): boolean {
  return girl
}

// Chanson et lieux sans musique du jeu de la partie (gameProfile.sysIds.bike).
export function setBikeMusic(song: number, quiet: number[]): void {
  music = { song, quiet }
}

// Carte en cours (pour relancer sa musique en descendant de vélo).
export function setBikeMap(group: number, index: number, mapsec: number | undefined): void {
  where = { group, index, mapsec }
  syncMusic()
}

export function setCycling(on: boolean, kind: BikeKind = 'plain'): void {
  const next = on ? kind : null
  if (cycling === next) return
  cycling = next
  machLevel = 0
  syncMusic()
}

// Durée d'un pas du vélo Course (images GBA), selon la transition du jeu (GetMachBikeTransition) :
// - 'up' : case enchaînée, même en tournant -> cran + 1 (MachBikeTransition_TrySpeedUp, sMachBikeSpeeds) : un virage pris en
//   roulant ne ralentit pas (ROM FR 0x8118E3E), sinon on tomberait dans les sols fendus du Pilier Céleste ;
// - 'slow' : flèche lâchée -> cran - 1, le vélo continue (MachBikeTransition_TrySlowDown) ;
// - 'start' : départ arrêté -> cran 0.
export function machStep(mode: 'up' | 'slow' | 'start'): number {
  if (mode === 'up') machLevel = Math.min(machLevel + 1, MACH_TILE_FRAMES.length - 1)
  else if (mode === 'slow') machLevel = Math.max(machLevel - 1, 0)
  else machLevel = 0
  return MACH_TILE_FRAMES[machLevel]
}

// Vélo des jeux DS : grand braquet enclenché ? (gardé dans la partie à Sinnoh, toujours vrai à Johto)
let highGear = true
export function setHighGear(on: boolean): void {
  highGear = on
  if (!on) machLevel = 0
}
export const inHighGear = (): boolean => highGear

/** Durée d'un pas du vélo DS (images à 60) ; `fresh` : départ arrêté ; `coast` : flèche lâchée, il ralentit d'un cran avant de rouler encore. */
export function dsBikeStep(coast: boolean, fresh = false): number {
  if (!highGear) return DS_LOW_GEAR_FRAMES
  if (fresh) machLevel = 0
  if (coast) return DS_HIGH_GEAR_FRAMES[(machLevel = Math.max(machLevel - 1, 0))]
  const frames = DS_HIGH_GEAR_FRAMES[machLevel]
  machLevel = Math.min(machLevel + 1, DS_HIGH_GEAR_FRAMES.length - 1)
  return frames
}

/** Pente dévalée : le grand braquet est tout de suite à fond. */
export function dsFullSpeed(): void {
  if (highGear) machLevel = DS_HIGH_GEAR_FRAMES.length - 1
}

// Élan : vélo Course lancé et plus aucune flèche -> encore une case dans le même sens, plus lentement.
export function machCoasting(): boolean {
  return cycling === 'ds' ? highGear && machLevel >= 2 : cycling === 'mach' && machLevel > 0
}

// Arrêt net (choc, saut de corniche, carte) : le cran retombe.
export function machStop(): void {
  machLevel = 0
}

// Vitesse maximale du vélo Course : les sols fendus d'Émeraude tiennent (GetPlayerSpeed() == PLAYER_SPEED_FASTEST).
// Le jeu monte son compteur dès le départ du pas : à l'arrivée du 2e pas enchaîné (cran 1), il rend déjà FASTEST.
export function atMachTopSpeed(): boolean {
  if (cycling === 'ds') return highGear && machLevel >= DS_HIGH_GEAR_FRAMES.length - 1
  return cycling === 'mach' && machLevel >= MACH_TILE_FRAMES.length - 2
}

// Monter : chanson vélo (sauf lieux exclus) ; descendre : retour à la musique de la carte.
function syncMusic(): void {
  const id = cycling && cyclingMusicAllowed(where?.mapsec, music.quiet) ? music.song : null
  if (audio.setMapMusicOverride(id) && where) void audio.enterMap(where.group, where.index)
}

// Défi de la Piste Cyclable (Émeraude) : chrono lancé par Special_BeginCyclingRoadChallenge (EM229), chocs du vélo comptés
// jusqu'à 100 (Bike_TryAdvanceCyclingRoadCollisions), images écoulées lues par FinishCyclingRoadChallenge (EM231).
let challenge: { start: number; collisions: number } | null = null

export function startCyclingChallenge(): void {
  challenge = { start: performance.now(), collisions: 0 }
}

export function bikeBump(): void {
  if (challenge && challenge.collisions < 100) challenge.collisions++
}

// Fin du défi : images GBA écoulées et chocs ; null si aucun défi en cours (changement de carte : ResetCyclingRoadChallengeData).
export function endCyclingChallenge(): { frames: number; collisions: number } | null {
  const c = challenge
  challenge = null
  return c ? { frames: Math.round(((performance.now() - c.start) * 59.7275) / 1000), collisions: c.collisions } : null
}

export function resetCyclingChallenge(): void {
  challenge = null
}
