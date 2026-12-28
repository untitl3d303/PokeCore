// Applications de la montre de Sinnoh : numéros du jeu, applis possédées (données par script ou rendues après coup).
import { sinnohFlag, sinnohVar, SINNOH_BADGE } from './sinnohFlags'
import { hasSinnohWatch } from './sinnohRun/story'

export type WatchApp = 'clock' | 'calc' | 'steps' | 'party' | 'friend' | 'dowsing' | 'berry' | 'map' | 'daycare' | 'history' | 'moves' | 'radar' | 'affinity' | 'memo' | 'counter' | 'analog' | 'link' | 'coin' | 'calendar' | 'dotart' | 'roulette' | 'kitchen' | 'color'
/** Numéro de chaque appli dessinée ici, celui du jeu (l'ordre de défilement). */
export const WATCH_ID: Record<WatchApp, number> = { clock: 0, calc: 1, steps: 3, party: 4, friend: 5, dowsing: 6, berry: 7, daycare: 8, history: 9, map: 12, moves: 15, radar: 19, affinity: 22, memo: 2, counter: 10, analog: 11, link: 13, coin: 14, calendar: 16, dotart: 17, roulette: 18, kitchen: 20, color: 21 }
export const WATCH_APPS: readonly WatchApp[] = (Object.keys(WATCH_ID) as WatchApp[]).sort((a, b) => WATCH_ID[a] - WATCH_ID[b])

/** Drapeau « appli installée » (posé par la commande de script du don) ; 0x50200 à 0x503ff servent déjà au Monde Distorsion et à Johto. */
export const watchAppFlag = (id: number): number => SINNOH_BADGE + 0x400 + id
const APP_COUNT = 25
const WITH_WATCH = [0, 1, 3, 4] // montre, calculatrice, podomètre, équipe : données ensemble

// Parties déjà avancées : scènes jouées une seule fois avant que les dons soient enregistrés.
const DOWSING_SEEN = sinnohFlag(0x97f) // le compagnon de la route 207 est passé
const AFFINITY_SEEN = sinnohFlag(0xa3) // cadeau à la sortie du Grand Marais
const RADAR_SEEN = sinnohVar(0x40c6) // accueil au Parc des Amis

/** Numéros des applis possédées ; rien tant que la montre n'est pas reçue. */
export function ownedWatchApps(flags: readonly number[], vars: Readonly<Record<number, number>> = {}): number[] {
  if (!hasSinnohWatch(flags)) return []
  const has = new Set(flags)
  const out = new Set(WITH_WATCH)
  for (let id = 0; id < APP_COUNT; id++) if (has.has(watchAppFlag(id))) out.add(id)
  if (has.has(DOWSING_SEEN)) out.add(6)
  if (has.has(AFFINITY_SEEN)) out.add(22)
  if ((vars[RADAR_SEEN] ?? 0) >= 1) out.add(19)
  return [...out].sort((a, b) => a - b)
}

/** Les applis qu'on peut afficher : possédées et dessinées ici. */
export function watchApps(flags: readonly number[], vars?: Readonly<Record<number, number>>): WatchApp[] {
  const owned = new Set(ownedWatchApps(flags, vars))
  return WATCH_APPS.filter((a) => owned.has(WATCH_ID[a]))
}
