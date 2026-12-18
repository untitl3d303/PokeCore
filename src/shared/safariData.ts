import type { ScriptIR } from './scriptIr'

// Données du Parc Safari lues dans la ROM (safari.json du cache).
export interface SafariTexts {
  rock: string // « {PLAYER} lance une PIERRE au {MON}! »
  bait: string
  watch: string // « {MON} surveille attentivement! »
  angry: string
  eating: string
  noBalls: string // annonceur : plus de Safari Balls
  menu: string[] // BALL, APPAT, PIERRE, FUITE
}

export const SAFARI_TEXT_FALLBACK: SafariTexts = {
  rock: '{PLAYER} lance\nune PIERRE au {MON}!',
  bait: '{PLAYER} lance\nun APPAT au {MON}!',
  watch: '{MON} surveille\nattentivement!',
  angry: '{MON} se fâche!',
  eating: '{MON} mange!',
  noBalls: "ANNONCEUR: Vous n'avez plus de\nSAFARI BALLS! Perdu!",
  menu: ['BALL', 'APPAT', 'PIERRE', 'FUITE']
}

// Hoenn : constantes et textes du combat (BALL / bloc / APPROCHER / FUITE), script des mangeoires (décalage dans la ROM).
export interface SafariEmTexts {
  closer: string
  cantCloser: string
  watch: string
  curious: string
  enthralled: string
  ignored: string
  threw: string
  noBalls: string
}
export interface SafariEmData {
  balls: number
  steps: number
  menu: string[]
  feeder?: number
  texts: SafariEmTexts
}

export interface SafariData {
  // entrées (décalage dans la ROM) des scripts de fin : temps écoulé, « quitter ? », plus de balles (en combat / après capture)
  scripts: { timeUp: number; retire: number; outInBattle: number; outAfterCatch: number }
  ir: ScriptIR
  texts: Partial<SafariTexts>
  em?: SafariEmData // Hoenn (ROM Émeraude)
}
