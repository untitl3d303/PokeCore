// Équipes des dresseurs : aléatoires, répartition égale, ou thème de type (tous / Arènes et Conseil 4).
import type { RandomOptions } from './options'
import { pickAny, type Pool } from './pool'
import { pickOne, rng } from './rng'

export interface TrainerLike {
  id: number
  boss: boolean // Champion d'arène, Conseil 4, Maître (classe lue dans la ROM)
  party: number[] // espèces d'origine
}

// Nouvelle équipe de chaque dresseur (espèces), calculée en une fois pour toute la table (ordre des numéros).
export function trainerTeams(o: RandomOptions, pool: Pool, trainers: TrainerLike[]): Map<number, number[]> {
  const out = new Map<number, number[]>()
  const mode = o.trainers.mode
  if (mode === 'unchanged') return out
  const types = [...new Set(pool.list.flatMap((s) => s.types))].sort()
  const uses = new Map<number, number>(pool.list.map((s) => [s.num, 0]))
  for (const t of [...trainers].sort((a, b) => a.id - b.id)) {
    const r = rng(o.seed, 'trainer', t.id)
    const typed = mode === 'typed' || (mode === 'typedBoss' && t.boss)
    const type = typed ? pickOne(types, r) : ''
    const team = t.party.map(() => {
      if (typed) return pickAny(pool, r, undefined, (s) => s.types.includes(type))
      if (mode === 'even') {
        const min = Math.min(...uses.values())
        return pickAny(pool, r, undefined, (s) => uses.get(s.num) === min)
      }
      return pickAny(pool, r)
    })
    for (const n of team) uses.set(n, (uses.get(n) ?? 0) + 1)
    out.set(t.id, team)
  }
  return out
}
