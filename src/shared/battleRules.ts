// Règle de partie « Règles de combat » : celles du jeu joué, ou celles d'Ultra-Soleil (7e génération).
import { GEN7_PLAYABLE } from './gen7Gate'

export type BattleRules = 'game' | 'ultra'

export const cleanBattleRules = (v: unknown): BattleRules | undefined => (v === 'game' || v === 'ultra' ? v : undefined)

/** Une génération d'Ultra-Soleil (6 ou 7) est cochée dans le Random. */
export const hasRecentGens = (random: { gens: number[] } | null | undefined): boolean => GEN7_PLAYABLE && !!random?.gens.some((g) => g >= 6)

/** Choix montré pour une partie pas encore commencée : sans choix du joueur, la 6 ou la 7 cochée mène à Ultra-Soleil. */
export const shownBattleRules = (value: { battleRules?: BattleRules; random: { gens: number[] } | null }, started: boolean): BattleRules =>
  value.battleRules ?? (!started && hasRecentGens(value.random) ? 'ultra' : 'game')
