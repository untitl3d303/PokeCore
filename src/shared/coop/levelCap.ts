// Niveau maximum (level cap) de l'équipe en coop : logique pure.
// Les badges sont les drapeaux d'histoire badgeBase + n (n = 0 à 7) : 0x820 en Kanto, 0x867 en Hoenn (gameProfile.sysIds).
import { isDsRegion, type Region } from '../game'
import { sysIds } from '../gameProfile'
import { SINNOH_BADGE } from '../sinnohFlags'
export const BADGE_COUNT = 8

// Kanto. Niveau plafond selon le nombre de badges possédés = niveau du dernier
// monstre du prochain champion d'arène (valeurs usuelles de Rouge Feu, non lues dans trainers.json).
// Indice = nombre de badges (0 à 8). Avec 8 badges : plus de plafond.
export const LEVEL_CAPS_BY_BADGES: readonly number[] = [14, 21, 24, 29, 43, 43, 47, 50, 100]
// Hoenn : plus haut monstre de chaque champion, lu dans la table des dresseurs d'Émeraude (FR et USA identiques).
export const HOENN_LEVEL_CAPS: readonly number[] = [15, 19, 24, 29, 31, 33, 42, 46, 100]

// Sinnoh : plus haut monstre de chaque champion au premier combat, dans l'ordre de Platine (vérifié sur la ROM par un test).
export const SINNOH_LEVEL_CAPS: readonly number[] = [14, 22, 26, 32, 37, 41, 44, 50, 100]

export const defaultLevelCaps = (region?: Region): readonly number[] => (region === 'hoenn' ? HOENN_LEVEL_CAPS : isDsRegion(region) ? SINNOH_LEVEL_CAPS : LEVEL_CAPS_BY_BADGES)

// Table qui vaut pour cette région : une table laissée par défaut suit la région jouée, une table réglée à la main reste telle quelle.
export function regionLevelCaps(table: readonly number[], region?: Region): number[] {
  const same = (d: readonly number[]): boolean => table.length === d.length && table.every((n, i) => n === d[i])
  return [...(same(LEVEL_CAPS_BY_BADGES) || same(HOENN_LEVEL_CAPS) || same(SINNOH_LEVEL_CAPS) ? defaultLevelCaps(region) : table)]
}

// Table de niveaux max venue des réglages : 9 entiers de 1 à 100 (la table par défaut si illisible).
export function cleanLevelCaps(v: unknown): number[] {
  if (!Array.isArray(v) || v.length !== LEVEL_CAPS_BY_BADGES.length) return [...LEVEL_CAPS_BY_BADGES]
  return v.map((n, i) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.min(100, Math.round(n))) : LEVEL_CAPS_BY_BADGES[i]))
}

export function badgeFlag(n: number, region?: Region): number {
  return (isDsRegion(region) ? SINNOH_BADGE : sysIds(region).badgeBase) + n
}

// Nombre de badges d'un joueur à partir de ses drapeaux.
export function countBadges(hasFlag: (flag: number) => boolean, region?: Region): number {
  let n = 0
  for (let i = 0; i < BADGE_COUNT; i++) if (hasFlag(badgeFlag(i, region))) n++
  return n
}

// Plafond d'un joueur seul selon ses badges. `bonus` = niveaux en plus des adversaires selon la difficulté (même indice) :
// le prochain champion gagne ces niveaux, le plafond aussi (step 493). Un plafond à 100 (plus de plafond) ne bouge pas.
export function playerLevelCap(badges: number, table: readonly number[] = LEVEL_CAPS_BY_BADGES, bonus: readonly number[] = []): number {
  const i = Math.max(0, Math.min(table.length - 1, Math.floor(badges)))
  return table[i] >= 100 ? table[i] : Math.min(100, table[i] + (bonus[i] ?? 0))
}

// Plafond de l'équipe (option « le plus en retard décide ») : règle du DERNIER badge.
// Le plafond n'est retiré (100) que quand tous les joueurs ont leurs 8 badges.
export function teamLevelCap(badgesPerPlayer: number[], table: readonly number[] = LEVEL_CAPS_BY_BADGES, bonus: readonly number[] = []): number {
  if (badgesPerPlayer.length === 0) return playerLevelCap(0, table, bonus)
  return playerLevelCap(Math.min(...badgesPerPlayer), table, bonus)
}

// Gain d'XP après plafond : 0 si le niveau a déjà atteint le plafond ;
// sinon, si xpToCap (XP restante avant d'atteindre le plafond) est donné, le gain est limité à cette valeur.
export function cappedXpGain(level: number, cap: number, gain: number, xpToCap?: number): number {
  if (gain <= 0 || level >= cap) return 0
  if (xpToCap !== undefined) return Math.max(0, Math.min(gain, xpToCap))
  return gain
}

export function isBlockedByCap(level: number, cap: number): boolean {
  return level >= cap
}
