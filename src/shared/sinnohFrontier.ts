// Zone de Combat de Sinnoh et Johto : état d'une série et points de combat DS (à part de ceux d'Émeraude).
// Seul le jeu fait avancer cet état : l'écran ne donne jamais un résultat.

import type { DsArcadeRun } from './sinnohArcade'
import type { DsCastleRun, DsCastleSave } from './sinnohCastle'
import type { DsFactoryRun } from './sinnohFactory'
import type { DsHallRun, DsHallSave } from './sinnohHall'

export type DsBuilding = 'tower' | 'factory' | 'arcade' | 'castle' | 'hall'
export type DsFrontierMode = 'single' | 'double' | 'multi'
/** Combats par série (le Hall en a 10) ; seule la Tour est construite. */
export const DS_ROUND: Record<DsBuilding, number> = { tower: 7, factory: 7, arcade: 7, castle: 7, hall: 10 }
export const DS_TEAM: Record<DsFrontierMode, number> = { single: 3, double: 4, multi: 2 }
export const DS_LEVEL = 50
export const DS_POINTS_MAX = 9999
export const DS_BRAIN_POINTS = 20

export interface DsFrontierRun {
  building: DsBuilding
  mode: DsFrontierMode
  seed: number // les adversaires de la série en découlent
  round: number // série en cours, à partir de 0
  battle: number // combats gagnés dans la série
  picks: string[] // uid des créatures choisies dans la vraie équipe
  phase: 'ready' | 'fighting' | 'rest'
  factory?: DsFactoryRun // Usine de Combat : niveau, prêts et échanges
  hall?: DsHallRun // Hall de Combat : créature, rangs, type choisi
  arcade?: DsArcadeRun // Arcade de Combat : roulette
  castle?: DsCastleRun // Castel de Combat : état des copies, achats du combat à venir
}

export interface DsStreak {
  current: number // victoires à la suite
  record: number
  trades?: number // Usine : échanges comptés pendant la série
}

export interface DsFrontierSave {
  points: number
  streaks: Record<string, DsStreak> // clé « bâtiment:mode »
  run?: DsFrontierRun
  castle?: DsCastleSave // points du château et rangs
  castleDouble?: DsCastleSave // les mêmes pour le Duo
  hall?: DsHallSave // rangs de la série en cours au Hall
  hallRecords?: Record<string, number> // meilleure série par numéro d'espèce
}

type Holder = { dsFrontier?: DsFrontierSave }

export const dsFrontier = (save: Holder): DsFrontierSave => (save.dsFrontier ??= { points: 0, streaks: {} })

/** `open` : niveau libre de l'Usine, qui a ses propres séries. */
export const dsStreak = (save: Holder, building: DsBuilding, mode: DsFrontierMode, open = false): DsStreak => (dsFrontier(save).streaks[`${building}:${mode}${open ? ':open' : ''}`] ??= { current: 0, record: 0 })

const runStreak = (save: Holder, run: DsFrontierRun): DsStreak => dsStreak(save, run.building, run.mode, run.factory?.open)

/** Numéro (à partir de 1) du prochain combat de la série de victoires. */
export const dsBattleNumber = (run: DsFrontierRun): number => run.round * DS_ROUND[run.building] + run.battle + 1

/** Cerveau (Combat Solo) : 21e et 49e combats ; au Hall 50e et 170e. 0 = argent, 1 = or ; null sinon. */
export function dsBrainAt(building: DsBuilding, mode: DsFrontierMode, round: number, battle: number): 0 | 1 | null {
  if (mode !== 'single') return null
  if (building === 'hall') {
    const n = round * DS_ROUND.hall + battle + 1
    return n === 50 ? 0 : n === 170 ? 1 : null
  }
  if (battle !== DS_ROUND[building] - 1) return null
  return round === 2 ? 0 : round === 6 ? 1 : null
}

export function dsStart(save: Holder, building: DsBuilding, mode: DsFrontierMode, picks: string[], seed: number, open = false): DsFrontierRun | null {
  const f = dsFrontier(save)
  if (f.run) return null
  const streak = dsStreak(save, building, mode, open)
  const round = Math.floor(streak.current / DS_ROUND[building])
  const trades = streak.current ? (streak.trades ?? 0) : 0
  const factory = building === 'factory' ? { open, trades0: trades, trades, picks: null, swaps: [] } : undefined
  return (f.run = { building, mode, seed: seed >>> 0, round, battle: 0, picks: [...picks], phase: 'ready', ...(factory && { factory }) })
}

/** Le combat commence : à écrire sur le disque avant de le lancer. */
export function dsFightStart(save: Holder): DsFrontierRun | null {
  const run = save.dsFrontier?.run
  if (!run || run.phase !== 'ready') return null
  run.phase = 'fighting'
  return run
}

export interface DsFightEnd {
  won: boolean
  over: boolean // la série de 7 est finie (gagnée ou perdue)
  points: number // points de combat gagnés
  brain: 0 | 1 | null // Cerveau affronté
}

/** Résultat d'un combat commencé ; null s'il n'y en a pas (rien n'est donné deux fois). `table` : barème lu dans la ROM. */
export function dsFightEnd(save: Holder, won: boolean, table: readonly number[]): DsFightEnd | null {
  const f = save.dsFrontier
  const run = f?.run
  if (!f || !run || run.phase !== 'fighting') return null
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  const streak = runStreak(save, run)
  if (!won) {
    streak.current = 0
    delete streak.trades
    delete f.run
    return { won, over: true, points: 0, brain }
  }
  streak.current++
  streak.record = Math.max(streak.record, streak.current)
  run.battle++
  run.phase = 'ready'
  if (run.battle < DS_ROUND[run.building]) return { won, over: false, points: 0, brain }
  if (run.factory) streak.trades = run.factory.trades
  const points = brain !== null ? DS_BRAIN_POINTS : (table[Math.min(run.round + 1, table.length - 1)] ?? 0)
  f.points = Math.min(DS_POINTS_MAX, f.points + points)
  delete f.run
  return { won, over: true, points, brain }
}

export function dsRest(save: Holder): boolean {
  const run = save.dsFrontier?.run
  if (!run || run.phase !== 'ready') return false
  run.phase = 'rest'
  return true
}

export function dsResume(save: Holder): boolean {
  const run = save.dsFrontier?.run
  if (!run || run.phase !== 'rest') return false
  run.phase = 'ready'
  return true
}

/** Abandon : la série de victoires repart de zéro. */
export function dsAbandon(save: Holder): boolean {
  const run = save.dsFrontier?.run
  if (!run) return false
  const streak = runStreak(save, run)
  streak.current = 0
  delete streak.trades
  delete save.dsFrontier!.run
  return true
}

/** Au chargement d'une partie : jeu fermé en plein combat = série perdue. */
export function dsFrontierLoad(save: Holder): void {
  if (save.dsFrontier?.run?.phase === 'fighting') dsFightEnd(save, false, [])
  else dsRest(save) // fermé entre deux combats : la série attend au comptoir
}

/** Série en cours (pas au repos) : l'équipe ne change pas. */
export const dsRunLocked = (save: Holder): boolean => !!save.dsFrontier?.run && save.dsFrontier.run.phase !== 'rest'

// Dresseurs de la zone pour le moteur : un numéro par classe (musique, portrait et dos se lisent par la classe).
const FOE_BASE = 0x400
export const dsTowerFoeNumber = (cls: number): number => FOE_BASE + cls
export const dsTowerClassOf = (trainer: number): number | undefined => (trainer >= FOE_BASE && trainer < FOE_BASE + 0x100 ? trainer - FOE_BASE : undefined)
