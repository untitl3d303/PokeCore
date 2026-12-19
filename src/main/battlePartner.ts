// Partenaire PNJ d'un combat multi : choisit son attaque (la plus forte contre la cible, un peu de hasard).
import type { Side } from '@pkmn/sim'

type SimMon = NonNullable<Side['active'][number]>
import { gameDex } from './gameData'

interface Mv { move: string; id?: string; pp?: number; disabled?: boolean }

export function partnerPick(mon: SimMon, target: SimMon, moves: Mv[], rng: () => number): number {
  let best = 0
  let bestScore = -1
  moves.forEach((m, i) => {
    if (m.disabled || (m.pp ?? 1) <= 0) return
    const dm = gameDex.moves.get(m.id ?? m.move)
    const eff = gameDex.getImmunity(dm.type, target.getTypes()) ? 2 ** gameDex.getEffectiveness(dm.type, target.getTypes()) : 0
    const power = dm.category === 'Status' ? 20 : (dm.basePower || 40) * (mon.getTypes().includes(dm.type) ? 1.5 : 1) * eff * (dm.accuracy === true ? 1 : dm.accuracy / 100)
    const score = power * (0.8 + rng() * 0.4)
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  })
  return best
}
