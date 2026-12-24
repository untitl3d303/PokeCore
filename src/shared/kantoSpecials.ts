import { KANTO_SLOT_ID } from './kantoSlot'
// Specials de Kanto propres à Rouge Feu / Vert Feuille (logique pure) : Îles Écume, téléporteur de Léo,
// lumières de la Ligue, diplôme. Numéros de la table gSpecials (Émeraude n'en a aucun : voir shared/specialMap).
import { ELEVATOR_SPECIALS, SS_ANNE_LEAVES } from './kantoScenes'
import { FOSSIL_CLOSE, FOSSIL_OPEN, SHAKE_SCREEN } from './kantoServices'

export const SEAFOAM_DUMP = 348 // le courant dépose le joueur sur la terre ferme, au nord
export const SHOW_DIPLOMA = 264
export const HAS_ALL_KANTO = 335
export const FORCE_SURF = 353
export const LEAGUE_LIGHT = 417
export const TELEPORT_HOUSING = 437
export const TELEPORT_CABLE = 439

export const KANTO_HOST_SPECIALS = [SHAKE_SCREEN, FOSSIL_OPEN, FOSSIL_CLOSE, SEAFOAM_DUMP, FORCE_SURF, TELEPORT_HOUSING, TELEPORT_CABLE, LEAGUE_LIGHT, SHOW_DIPLOMA, ...ELEVATOR_SPECIALS, SS_ANNE_LEAVES, KANTO_SLOT_ID]

// Dex complet (numéros nationaux pris) : Kanto sans Mew ; national sans les monstres d'événement.
const span = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i)
export function kantoComplete(caught: number[]): boolean {
  const has = new Set(caught)
  return span(1, 150).every((n) => has.has(n))
}
export function nationalComplete(caught: number[]): boolean {
  const has = new Set(caught)
  return [...span(1, 150), ...span(152, 248), ...span(252, 384)].every((n) => has.has(n))
}

// ---- Téléporteur de la maison de Léo : blocs changés autour du joueur (positions relatives) ----
export const TELEPORT_IDS = {
  cableTop: 0x285, cableBottom: 0x2b4, ballTop: 0x2b9, ballBottom: 0x2ba,
  door: 0x296, doorHalf: 0x2b7, doorFull: 0x2b8, lightGreen: 0x28a, lightYellow: 0x2b5, lightRed: 0x2b6
}
export interface TileStep {
  frame: number // image (60 par seconde) à partir du début
  tiles: { dx: number; dy: number; id: number }[]
}
// Cabine : voyant et porte clignotent 13 fois (16 images chacune), puis voyant vert. side 0 = droite, 1 = gauche.
export function housingSteps(side: number): TileStep[] {
  const dx = side === 0 ? 6 : -1
  const at = (light: number, door: number): TileStep['tiles'] => [{ dx, dy: -5, id: light }, { dx, dy: -3, id: door }]
  const T = TELEPORT_IDS
  const steps = Array.from({ length: 13 }, (_, i) => ({ frame: i * 16, tiles: i % 2 === 0 ? at(T.lightYellow, T.doorHalf) : at(T.lightRed, T.doorFull) }))
  return [...steps, { frame: 13 * 16, tiles: at(T.lightGreen, T.door) }]
}
// Câble : la boule avance de 4 cases vers la gauche (4 images par case) et laisse le câble nu derrière elle.
export function cableSteps(): TileStep[] {
  const T = TELEPORT_IDS
  const pair = (dx: number, top: number, bottom: number): TileStep['tiles'] => [{ dx, dy: -5, id: top }, { dx, dy: -4, id: bottom }]
  return Array.from({ length: 5 }, (_, i) => ({
    frame: i * 4,
    tiles: [...(i > 0 ? pair(4 - (i - 1), T.cableTop, T.cableBottom) : []), ...(i < 4 ? pair(4 - i, T.ballTop, T.ballBottom) : [])]
  }))
}

// ---- Lumières de la Ligue : la palette 7 du décor change en boucle ----
export interface LeagueLight {
  png: string // base64 : une rangée de 32 px (décor, dessus) par image, une colonne de 16 px par bloc de ids
  ids: number[]
  cells: { x: number; y: number; id: number }[] // cases éclairées et bloc de la carte à cet endroit
  timers: number[] // durée de chaque image de la boucle (en images du jeu) ; l'image timers.length = lumières éteintes
}
// Drapeaux temporaires du jeu posés par les scripts des salles : 2 = entré, 3 = duel fait, 4 = porte ouverte, 5 = pause.
export interface LightState {
  frame: number
  left: number
  stopped: boolean
}
export function lightStart(timers: number[]): LightState {
  return { frame: 0, left: timers[0] ?? 0, stopped: false }
}
// Une image du jeu : avance la boucle, ou finit sur l'image « éteinte » une fois le duel fait et la porte ouverte.
export function lightTick(s: LightState, timers: number[], flag: (n: number) => boolean): LightState {
  if (s.stopped) return s
  if (flag(3) && flag(4)) return { frame: timers.length, left: 0, stopped: true }
  if (!flag(2) || flag(5)) return s
  if (s.left > 1) return { ...s, left: s.left - 1 }
  const frame = (s.frame + 1) % timers.length
  return { frame, left: timers[frame], stopped: false }
}

// ---- Diplôme : deux images de 240 x 160 (base64) et les textes de la ROM ({0} = nom du joueur, {1} = région) ----
export interface DiplomaData {
  kanto: string
  national: string
  fanfare?: number // chanson jouée à l'ouverture (table des fanfares de la ROM)
  texts: { national: string; kanto: string; player: string; document: string; studio: string }
}
// Ce que l'écran affiche : l'image et les textes de la bonne région.
export interface DiplomaPage {
  png: string
  region: string
  player: string
  document: string
  studio: string
  fanfare?: number
}
export function diplomaPage(d: DiplomaData, national: boolean): DiplomaPage {
  const { player, document, studio } = d.texts
  return { png: national ? d.national : d.kanto, region: national ? d.texts.national : d.texts.kanto, player, document, studio, fanfare: d.fanfare }
}
