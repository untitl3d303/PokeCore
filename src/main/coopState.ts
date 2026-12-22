import type { SaveData } from '@shared/mon'
import { countBadges, playerLevelCap, regionLevelCaps, teamLevelCap } from '@shared/coop/levelCap'
import { boostedCatchRate, boostedShinyChance, friendsNearby, namesNearby, proximityBonus, proximityConfig, type CoopBonusInfo, type PlayerPos, type ProximityBonus } from '@shared/coop/proximity'
import { NO_XP_POLICY, type XpPolicy } from '@shared/coop/xpPolicy'
import { getRun } from './runStore'
import { difficultyInfo } from '@shared/difficulty'

// État coop côté joueur local. Aujourd'hui un seul joueur ; le réseau appellera setPlayerPositions plus tard.
export const LOCAL_ID = 'local'
let positions: PlayerPos[] = []

let friendBadgeCounts: number[] = []

export function setPlayerPositions(list: PlayerPos[]): void {
  positions = list
}

// Appelé par le rendu à chaque changement réseau. Le rendu est exposé au réseau : on ne garde que des entiers valides.
// `zones` : zone de chaque carte (mapLabels.getMapZones), pour que la ville et ses bâtiments comptent ensemble.
export function setCoopState(list: PlayerPos[], badges: number[], zones: Record<string, number> = {}): void {
  const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
  positions = list.filter((p) => typeof p?.id === 'string' && int(p.group) && int(p.map)).slice(0, 8).map((p) => ({ id: p.id, group: p.group, map: p.map, zone: zones[`${p.group}-${p.map}`] }))
  friendBadgeCounts = badges.filter((b) => int(b) && b >= 0 && b <= 16).slice(0, 8)
}

// Bonus actif : null tant qu'aucun ami n'est dans la même zone (donc toujours null en solo).
export function currentBonus(): ProximityBonus | null {
  if (friendsNearby(LOCAL_ID, positions) === 0) return null
  return proximityBonus(LOCAL_ID, positions, proximityConfig(getRun()))
}

// Pour l'affichage en jeu ; null = rien à montrer (personne dans la zone, ou bonus coupés dans les règles).
export function coopBonusInfo(): CoopBonusInfo | null {
  const b = currentBonus()
  return b && (b.xpMult > 1 || b.shinyMult > 1) ? { names: namesNearby(LOCAL_ID, positions), xp: b.xpMult, shiny: b.shinyMult } : null
}

// Niveau maximum : table des réglages, selon MES badges (par défaut) ou ceux du joueur le plus en retard (option coop).
// Calculé à chaque appel : un badge obtenu compte dès le combat ou le Super Bonbon suivant.
// Difficile / Hardcore : + le bonus de niveau des adversaires (le prochain champion est plus fort, le plafond suit).
export function currentLevelCap(save: SaveData, friendBadges: number[] = friendBadgeCounts): number | null {
  const run = getRun()
  if (!run.levelCap) return null
  const mine = countBadges((f) => save.story.flags.includes(f), save.region)
  const bonus = difficultyInfo(run.difficulty).levelBonus
  const caps = regionLevelCaps(run.levelCaps, save.region)
  return run.capRule === 'team' ? teamLevelCap([mine, ...friendBadges], caps, bonus) : playerLevelCap(mine, caps, bonus)
}

export function xpPolicyFor(save: SaveData): XpPolicy {
  return { levelCap: currentLevelCap(save), bonus: currentBonus() }
}

export function boostCatchRates(rates: number[] | null): number[] | null {
  const b = currentBonus()
  return rates && b ? rates.map((r) => boostedCatchRate(r, b)) : rates
}

// Cote « 1 chance sur N » de Shiny, modifiée par la proximité.
export function boostedShinyOdds(odds: number): number {
  const b = currentBonus()
  if (!b) return odds
  const c = boostedShinyChance(1 / odds, b)
  return c > 0 ? 1 / c : odds
}

export { NO_XP_POLICY }
