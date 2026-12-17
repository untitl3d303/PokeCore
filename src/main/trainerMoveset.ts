import { pickMoveset, type PickMove } from '@shared/movesetPick'
import { gameDex, legalMoves, levelMoves } from './gameData'
import { typeEffect } from './battleFoe'

// Hardcore : attaques des dresseurs choisies pour contrer leurs faiblesses (src/shared/movesetPick.ts),
// parmi celles qu'ils peuvent connaître légalement à leur niveau. [] = rien de mieux (on garde les attaques habituelles).
// CT/CS et maîtres : puissance limitée à 50 + 2 x niveau (choix du joueur, step 493 : pas de Séisme chez Pierre).
export const tmPowerCap = (level: number): number => 50 + 2 * level

const SKIP = new Set(['dreameater', 'snore', 'sleeptalk', 'focuspunch', 'lastresort', 'belch', 'synchronoise', 'struggle'])
const WEAK = new Map([['selfdestruct', 0.3], ['explosion', 0.3], ['memento', 0], ['hyperbeam', 0.7], ['gigaimpact', 0.7], ['fakeout', 0.4], ['solarbeam', 0.6], ['skyattack', 0.5], ['razorwind', 0.5], ['skullbash', 0.5], ['fly', 0.85], ['dig', 0.85], ['dive', 0.85], ['bounce', 0.85], ['outrage', 0.85], ['petaldance', 0.85], ['thrash', 0.85], ['doubleedge', 0.85], ['takedown', 0.85], ['submission', 0.85], ['volttackle', 0.85], ['bide', 0], ['rollout', 0.5], ['iceball', 0.5], ['futuresight', 0.6], ['doomdesire', 0.6], ['uproar', 0.8]])

function toPick(id: string, level: number): PickMove | null {
  const m = gameDex.moves.get(id)
  if (!m.exists || SKIP.has(m.id) || m.ohko) return null
  const status = m.category === 'Status'
  let power = status ? 0 : m.basePower
  if (!status && m.damage === 'level') power = level // Frappe Atlas, Ombre Nocturne
  if (!status && Array.isArray(m.multihit)) power *= m.multihit[0] === 2 && m.multihit[1] === 5 ? 3 : m.multihit[0]
  else if (!status && typeof m.multihit === 'number') power *= m.multihit
  const penalty = WEAK.get(m.id) ?? (m.flags.charge ? 0.6 : m.self?.volatileStatus === 'mustrecharge' ? 0.7 : 1)
  return { id: m.id, type: m.type, power, accuracy: m.accuracy === true ? 100 : m.accuracy, status, penalty }
}

export async function coverageMoveset(species: string, level: number): Promise<string[]> {
  const sp = gameDex.species.get(species)
  if (!sp.exists) return []
  const byLevel = new Set((await levelMoves(species)).filter((m) => m.levels.some((l) => l <= level)).map((m) => m.move))
  const allowed = (await legalMoves(species, level)).filter((id) => byLevel.has(id) || gameDex.moves.get(id).basePower <= tmPowerCap(level))
  const moves = allowed.map((id) => toPick(id, level)).filter((m): m is PickMove => m !== null)
  const types = gameDex.types.all().filter((t) => t.exists && t.name !== '???' && t.isNonstandard == null).map((t) => t.name)
  return pickMoveset(moves, sp.types, types, (a, d) => typeEffect(a, [...d]))
}
