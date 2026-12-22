// Bonus de proximité : joueurs dans la même zone (route, ville et ses bâtiments). Logique pure.
export interface PlayerPos {
  id: string
  group: number
  map: number
  zone?: number // section de la carte (route, ville...) ; inconnue = on compare la carte elle-même
}

export interface ProximityConfig {
  xpPerFriend: number // ex. 1 = +100 % d'XP par ami présent
  catchPerFriend: number
  shinyPerFriend: number
  maxXpMult: number // plafonds du multiplicateur final
  maxCatchMult: number
  maxShinyMult: number
}

export const DEFAULT_PROXIMITY: ProximityConfig = {
  xpPerFriend: 1,
  catchPerFriend: 0,
  shinyPerFriend: 1,
  maxXpMult: 2, // x2 dès le premier ami, jamais plus
  maxCatchMult: 1,
  maxShinyMult: 2
}

// Bonus choisis dans les règles de la partie (fiche Coop).
export function proximityConfig(r: { xpBonus: boolean; shinyBonus: boolean }): ProximityConfig {
  return { ...DEFAULT_PROXIMITY, xpPerFriend: r.xpBonus ? DEFAULT_PROXIMITY.xpPerFriend : 0, shinyPerFriend: r.shinyBonus ? DEFAULT_PROXIMITY.shinyPerFriend : 0 }
}

// Ce que le jeu affiche à côté du lieu : amis dans la zone et multiplicateurs réellement appliqués.
export interface CoopBonusInfo {
  names: string[]
  xp: number
  shiny: number
}

// Réponse du jeu à chaque changement de position : bonus en cours et amis que je peux rejoindre (zone déjà visitée).
export interface CoopLive {
  bonus: CoopBonusInfo | null
  join: string[]
}

export interface ProximityBonus {
  friends: number
  xpMult: number
  catchMult: number
  shinyMult: number
}

const sameZone = (a: PlayerPos, b: PlayerPos): boolean =>
  (a.group === b.group && a.map === b.map) || (a.zone !== undefined && a.zone === b.zone)

// Les AUTRES joueurs dans la même zone que `playerId`.
export function namesNearby(playerId: string, players: PlayerPos[]): string[] {
  const me = players.find((p) => p.id === playerId)
  return me ? players.filter((p) => p.id !== playerId && sameZone(p, me)).map((p) => p.id) : []
}

export const friendsNearby = (playerId: string, players: PlayerPos[]): number => namesNearby(playerId, players).length

function mult(per: number, friends: number, max: number): number {
  const m = 1 + Math.max(0, per) * friends
  return Math.max(1, Math.min(Math.max(1, max), m))
}

export function proximityBonus(playerId: string, players: PlayerPos[], cfg: ProximityConfig = DEFAULT_PROXIMITY): ProximityBonus {
  const friends = friendsNearby(playerId, players)
  return {
    friends,
    xpMult: mult(cfg.xpPerFriend, friends, cfg.maxXpMult),
    catchMult: mult(cfg.catchPerFriend, friends, cfg.maxCatchMult),
    shinyMult: mult(cfg.shinyPerFriend, friends, cfg.maxShinyMult)
  }
}

export function boostedXp(xp: number, b: ProximityBonus): number {
  return Math.floor(xp * b.xpMult)
}

// Taux de capture modifié (limité à 255, valeur maximale du jeu).
export function boostedCatchRate(rate: number, b: ProximityBonus): number {
  return Math.min(255, Math.floor(rate * b.catchMult))
}

// Probabilité de Shiny modifiée (entre 0 et 1).
export function boostedShinyChance(chance: number, b: ProximityBonus): number {
  return Math.max(0, Math.min(1, chance * b.shinyMult))
}
