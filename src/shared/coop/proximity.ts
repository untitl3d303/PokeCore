// Bonus de proximité : joueurs sur la même carte (groupe, index). Logique pure.
export interface PlayerPos {
  id: string
  group: number
  map: number
}

export interface ProximityConfig {
  xpPerFriend: number // ex. 0.1 = +10 % d'XP par ami présent
  catchPerFriend: number
  shinyPerFriend: number
  maxXpMult: number // plafonds du multiplicateur final
  maxCatchMult: number
  maxShinyMult: number
}

export const DEFAULT_PROXIMITY: ProximityConfig = {
  xpPerFriend: 0.1,
  catchPerFriend: 0.1,
  shinyPerFriend: 0.25,
  maxXpMult: 1.3,
  maxCatchMult: 1.3,
  maxShinyMult: 1.75
}

export interface ProximityBonus {
  friends: number
  xpMult: number
  catchMult: number
  shinyMult: number
}

// Nombre d'AUTRES joueurs sur la même carte que `playerId`.
export function friendsNearby(playerId: string, players: PlayerPos[]): number {
  const me = players.find((p) => p.id === playerId)
  if (!me) return 0
  return players.filter((p) => p.id !== playerId && p.group === me.group && p.map === me.map).length
}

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
