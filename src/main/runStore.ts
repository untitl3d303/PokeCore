import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { playerDir, runFile } from './twin/playerDir'
import { difficultyInfo, type DifficultyInfo } from '@shared/difficulty'
import { cleanRules, cleanRulesPatch, DEFAULT_RULES, type GameRules } from '@shared/rules'

// Réglages de la partie (choisis par l'hôte dans le lanceur, modifiables en cours de partie).
// Le Random est ici « en attente » : il est figé dans la sauvegarde à la fin du discours du Prof.
export type RunSettings = GameRules

let cached: RunSettings | null = null

export function getRun(): RunSettings {
  if (cached) return cached
  try {
    cached = cleanRules(JSON.parse(readFileSync(runFile(), 'utf-8')))
  } catch {
    cached = { ...DEFAULT_RULES }
  }
  return cached
}

export function setRun(r: unknown): RunSettings {
  const next: RunSettings = { ...getRun(), ...cleanRulesPatch(r) }
  cached = next
  mkdirSync(playerDir(), { recursive: true })
  writeFileSync(runFile(), JSON.stringify(next, null, 2), 'utf-8')
  return next
}

export function currentDifficulty(): DifficultyInfo {
  return difficultyInfo(getRun().difficulty)
}

// Cote Shiny effective : la meilleure entre les règles et celle de la sauvegarde (menu dev).
export function shinyOddsFor(saveOdds: number | undefined): number {
  return Math.min(getRun().shinyOdds, saveOdds || DEFAULT_RULES.shinyOdds)
}
