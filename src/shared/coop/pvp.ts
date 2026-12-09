// PvP automatique : deux joueurs se croisent du regard (même ligne, face à face, pas trop loin) -> combat.
import type { Stake } from './duel'
import type { PlayerState } from './presence'

export const PVP_STEAL = 10000 // ₽ volés au perdant (ou tout ce qu'il a)
export const PVP_SIGHT = 5 // cases max entre les deux joueurs
export const DEX_FLAG = 0x829

const STEP: Record<PlayerState['dir'], [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

// `a` regarde `b` en ligne droite à 1..max cases ?
export function looksAt(a: Pick<PlayerState, 'x' | 'y' | 'dir'>, b: Pick<PlayerState, 'x' | 'y'>, max = PVP_SIGHT): boolean {
  const [dx, dy] = STEP[a.dir]
  const ox = b.x - a.x
  const oy = b.y - a.y
  const dist = dx !== 0 ? ox * dx : oy * dy
  const side = dx !== 0 ? oy : ox
  return side === 0 && dist >= 1 && dist <= max
}

// Regards croisés : même carte, chacun regarde l'autre.
export function eyesMeet(a: PlayerState, b: PlayerState, max = PVP_SIGHT): boolean {
  return a.group === b.group && a.map === b.map && looksAt(a, b, max) && looksAt(b, a, max)
}

// Mise automatique : 10 000 ₽, ou tout l'argent si on en a moins (rien si 0).
export function pvpStake(money: number): Stake {
  const amount = Math.max(0, Math.min(PVP_STEAL, Math.floor(money)))
  return amount > 0 ? { kind: 'money', amount } : { kind: 'none' }
}

export function sameStake(a: Stake, b: Stake): boolean {
  if (a.kind !== b.kind) return false
  return a.kind !== 'money' || a.amount === (b as { amount: number }).amount
}
