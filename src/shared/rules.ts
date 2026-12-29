// Règles d'une partie : le même menu en solo, dans le salon coop et dans Paramètres > Partie.
import { tr } from './lang/tr'
import { cleanBattleRules, type BattleRules } from './battleRules'
import { cleanDifficulty, DEFAULT_DIFFICULTY, type Difficulty } from './difficulty'
import { MODES, type GameMode } from './game'
import { cleanRandom, type RandomOptions } from './randomizer/options'
import { cleanNuzlocke, DEFAULT_NUZLOCKE, type NuzlockeRules } from './nuzlocke'
import { cleanLevelCaps, LEVEL_CAPS_BY_BADGES } from './coop/levelCap'
import { cleanShinyHunt, DEFAULT_SHINY_HUNT, type ShinyHuntRules } from './shinyHunt'

export interface GameRules {
  mode: GameMode
  difficulty: Difficulty
  shinyOdds: number // 1 chance sur N (8192 = jeu d'origine)
  shinyPerfectIvs: boolean // un Shiny obtenu (sauvage, cadeau, oeuf) a ses 6 IV à 31
  levelCap: boolean
  levelCaps: number[] // niveau maximum selon le nombre de badges (indice 0 à 8), modifiable dans les réglages
  capRule: 'own' | 'team' // coop : mes badges seulement, ou ceux du joueur le plus en retard
  random: RandomOptions | null // null = pas de Random
  permadeath: boolean // mode K.O. : un monstre K.O. meurt pour toujours
  nuzlocke: NuzlockeRules // règles du Nuzlocke (utilisées si mode = nuzlocke ; soulLink = option coop)
  pvp: boolean // coop : combat automatique quand deux joueurs se croisent du regard (après le dex)
  teams: boolean // coop : équipes de 2 (pas de PvP entre alliés, notifs de capture aux alliés, classement Shiny Rival par équipe)
  xpBonus: boolean // coop : XP x2 quand un ami est dans la même zone (route, ville et ses bâtiments)
  shinyBonus: boolean // coop : chances de Shiny x2 quand un ami est dans la même zone
  shinyHunt: ShinyHuntRules // réglages du Shiny Hunt (utilisés si mode = shinyhunt)
  trainerReset: boolean // dresseurs battus rebattables 6 h après (en leur parlant, « ! » au-dessus) ; non = jeu d'origine
  battleRules?: BattleRules // absent = comme le jeu
  mega?: boolean // Méga-Évolutions allumées (absent = éteintes ; shared/mega)
}

export const NORMAL_SHINY = 8192
export const MAX_SHINY_ODDS = 65536
export const SHINY_STEPS = [8192, 4096, 2048, 1024, 512, 256, 128]

export const DEFAULT_RULES: GameRules = { mode: 'classic', difficulty: DEFAULT_DIFFICULTY, shinyOdds: NORMAL_SHINY, shinyPerfectIvs: false, levelCap: false, levelCaps: [...LEVEL_CAPS_BY_BADGES], capRule: 'own', random: null, permadeath: false, nuzlocke: DEFAULT_NUZLOCKE, pvp: false, teams: false, xpBonus: true, shinyBonus: true, shinyHunt: DEFAULT_SHINY_HUNT, trainerReset: false }

export function cleanShinyOdds(v: unknown, d = NORMAL_SHINY): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(MAX_SHINY_ODDS, Math.round(v))) : d
}

// Ne garde que les champs connus et valides de `v` (le reste est absent) : sert aux mises à jour partielles.
export function cleanRulesPatch(v: unknown): Partial<GameRules> {
  if (!v || typeof v !== 'object') return {}
  const r = v as Record<string, unknown>
  const out: Partial<GameRules> = {}
  if (MODES.some((m) => m.id === r.mode)) out.mode = r.mode as GameMode
  else if (r.mode === 'soullink') out.mode = 'nuzlocke' // ancien mode Soul Link : option du Nuzlocke
  const diff = cleanDifficulty(r.difficulty)
  if (diff) out.difficulty = diff
  if ('shinyOdds' in r) out.shinyOdds = cleanShinyOdds(r.shinyOdds)
  if (typeof r.shinyPerfectIvs === 'boolean') out.shinyPerfectIvs = r.shinyPerfectIvs
  if (typeof r.levelCap === 'boolean') out.levelCap = r.levelCap
  if ('levelCaps' in r) out.levelCaps = cleanLevelCaps(r.levelCaps)
  if (r.capRule === 'own' || r.capRule === 'team') out.capRule = r.capRule
  if ('random' in r) out.random = cleanRandom(r.random)
  if (typeof r.permadeath === 'boolean') out.permadeath = r.permadeath
  if ('nuzlocke' in r) out.nuzlocke = cleanNuzlocke(r.nuzlocke)
  if (r.mode === 'soullink') out.nuzlocke = { ...(out.nuzlocke ?? DEFAULT_NUZLOCKE), soulLink: true }
  if (typeof r.pvp === 'boolean') out.pvp = r.pvp
  if (typeof r.teams === 'boolean') out.teams = r.teams
  if (typeof r.xpBonus === 'boolean') out.xpBonus = r.xpBonus
  if (typeof r.shinyBonus === 'boolean') out.shinyBonus = r.shinyBonus
  if ('shinyHunt' in r) out.shinyHunt = cleanShinyHunt(r.shinyHunt)
  if (typeof r.trainerReset === 'boolean') out.trainerReset = r.trainerReset
  const br = cleanBattleRules(r.battleRules)
  if (br) out.battleRules = br
  if (typeof r.mega === 'boolean') out.mega = r.mega
  return out
}

export function cleanRules(v: unknown, base: GameRules = DEFAULT_RULES): GameRules {
  return { ...base, ...cleanRulesPatch(v) }
}

export function shinyLabel(odds: number): string {
  return odds <= 1 ? tr('Toujours', 'Always') : `1/${odds}`
}

// Mode coop : allumé dès qu'un de ses sous-modes ou de ses bonus l'est ; l'allumer propose les deux bonus, l'éteindre coupe tout.
export function isCoopMode(r: Pick<GameRules, 'pvp' | 'teams' | 'xpBonus' | 'shinyBonus'>): boolean {
  return r.pvp || r.teams || r.xpBonus || r.shinyBonus
}
export const coopModePatch = (on: boolean): Partial<GameRules> => (on ? { xpBonus: true, shinyBonus: true } : { pvp: false, teams: false, xpBonus: false, shinyBonus: false })

// Un monstre K.O. est-il mort pour toujours ? (mode K.O. ou Nuzlocke avec la règle de base)
export function isPermadeath(r: Pick<GameRules, 'mode' | 'permadeath' | 'nuzlocke'>): boolean {
  return r.permadeath || ((r.mode === 'nuzlocke' || r.mode === 'soullink') && r.nuzlocke.deathOnKo)
}

// Règles Nuzlocke actives (null = pas de Nuzlocke).
export function nuzlockeOf(r: Pick<GameRules, 'mode' | 'nuzlocke'>): NuzlockeRules | null {
  return r.mode === 'nuzlocke' || r.mode === 'soullink' ? r.nuzlocke : null
}

// Réglages Shiny Hunt actifs (null = pas en mode Shiny Hunt).
export function shinyHuntOf(r: Pick<GameRules, 'mode' | 'shinyHunt'>): ShinyHuntRules | null {
  return r.mode === 'shinyhunt' ? r.shinyHunt : null
}
