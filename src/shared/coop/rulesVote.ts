// Partie coop lancée : les règles sont figées, seul un vote du groupe peut les changer.
// Mode, Mode K.O., Nuzlocke et Random restent ceux de la création (ils ont déjà façonné les sauvegardes).
import { cleanRulesPatch, type GameRules } from '../rules'

export interface RulesVote {
  by: string // qui propose
  patch: Partial<GameRules> // règles changées si le vote passe
  yes: string[]
  no: string[]
}

// Règles qu'un vote peut changer.
export const VOTABLE: readonly (keyof GameRules)[] = ['difficulty', 'shinyOdds', 'shinyPerfectIvs', 'levelCap', 'levelCaps', 'capRule', 'pvp', 'teams', 'xpBonus', 'shinyBonus', 'battleRules', 'mega']

// Ne garde que les règles votables qui changent vraiment quelque chose.
export function cleanVotePatch(raw: unknown, current: GameRules): Partial<GameRules> {
  const p = cleanRulesPatch(raw) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  const now: Partial<GameRules> = { ...current, battleRules: current.battleRules ?? 'game', mega: current.mega ?? false } // champ absent = comme le jeu, Méga éteintes
  for (const k of VOTABLE) if (k in p && JSON.stringify(p[k]) !== JSON.stringify(now[k])) out[k] = p[k]
  return out as Partial<GameRules>
}

// Majorité stricte des joueurs présents : le changement s'applique. Majorité impossible : vote clos sans effet.
export function tallyVote(settings: GameRules, vote: RulesVote, present: number): { settings: GameRules; vote: RulesVote | null } {
  const need = Math.floor(Math.max(1, present) / 2) + 1
  if (vote.yes.length >= need) return { settings: { ...settings, ...vote.patch }, vote: null }
  if (Math.max(1, present) - vote.no.length < need) return { settings, vote: null }
  return { settings, vote }
}

export const votesNeeded = (present: number): number => Math.floor(Math.max(1, present) / 2) + 1
