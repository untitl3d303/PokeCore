// IA des dresseurs de Sinnoh : le niveau de chaque dresseur vient des drapeaux de sa fiche Platine, et les choix
// sont faits par le projet (aucune ROM GBA lue : mêmes choix avec ou sans elle).
// Drapeaux suivis : 1 = éviter les attaques inutiles, 2 = viser le K.O. et le plus gros coup,
// 4 = choix réfléchi (IA du projet), 8 = préparer ses statistiques au premier tour.
import type { AiData } from '@shared/battleAiData'
import { smartChoice } from './battleAiSmart'
import { gameDex } from './gameData'
import type { SimMon } from './simTypes'

/** Marque placée dans la session à la place des scripts d'une ROM GBA. */
export const SINNOH_AI: AiData = { sinnoh: true, cmdSizes: [], scriptTable: [], scriptBase: 0, scriptBytes: '', moves: [], types: [], sizeMismatch: [], typesIgnoreGhost: [] }

const STATUS_IMMUNE: Record<string, string[]> = { brn: ['Fire'], par: [], psn: ['Poison', 'Steel'], tox: ['Poison', 'Steel'], frz: ['Ice'], slp: [] }

type Move = ReturnType<typeof gameDex.moves.get>

function effect(move: Move, target: SimMon): number {
  const types = target.getTypes()
  return gameDex.getImmunity(move.type, types) ? 2 ** gameDex.getEffectiveness(move.type, types) : 0
}

// Attaque sans effet possible dans la situation actuelle.
function useless(move: Move, user: SimMon, target: SimMon): boolean {
  if (move.category !== 'Status') return effect(move, target) === 0
  if (move.status) return !!target.status || (STATUS_IMMUNE[move.status] ?? []).some((t) => target.getTypes().includes(t)) || (move.type === 'Electric' && effect(move, target) === 0)
  if (move.target === 'self' && move.boosts) return Object.entries(move.boosts).every(([s, v]) => (v ?? 0) > 0 && user.boosts[s as keyof typeof user.boosts] >= 6)
  if (move.flags.heal) return user.hp >= user.maxhp
  if (move.sideCondition && move.target === 'allySide') return !!user.side.sideConditions[move.sideCondition.toLowerCase()]
  return false
}

// Dégâts approchés (formule du jeu, sans talents ni objets).
export function roughDamage(move: Move, user: SimMon, target: SimMon): number {
  if (move.category === 'Status') return 0
  const phys = move.category === 'Physical'
  const atk = user.getStat(phys ? 'atk' : 'spa')
  const def = target.getStat(phys ? 'def' : 'spd')
  const base = (((2 * user.level) / 5 + 2) * (move.basePower || 40) * atk) / Math.max(1, def) / 50 + 2
  const stab = user.getTypes().includes(move.type) ? 1.5 : 1
  return base * stab * effect(move, target) * 0.925
}

export function sinnohChoice(flags: number, user: SimMon, target: SimMon, ids: string[], usable: boolean[], rng: () => number): number {
  const open = ids.map((_, i) => i).filter((i) => usable[i])
  const any = (list: number[]): number => list[Math.floor(rng() * list.length)] ?? 0
  if (!(flags & 7)) return any(open)
  const moves = ids.map((id) => gameDex.moves.get(id))
  const scores = moves.map(() => 100)
  if (flags & 1) for (const i of open) if (useless(moves[i], user, target)) scores[i] -= 10
  if (flags & 2) {
    const damage = moves.map((m, i) => (usable[i] ? roughDamage(m, user, target) * (m.accuracy === true ? 1 : m.accuracy / 100) : 0))
    const best = Math.max(0, ...damage)
    for (const i of open) {
      if (moves[i].category === 'Status') continue
      if (damage[i] >= target.hp) scores[i] += moves[i].priority > 0 ? 6 : 4
      else scores[i] += damage[i] >= best ? 2 : -1
    }
  }
  if (flags & 4) {
    const pick = smartChoice(user, target, ids, usable, false, rng).index
    if (usable[pick]) scores[pick] += 3
  }
  if (flags & 8 && user.activeTurns <= 1) for (const i of open) if (moves[i].category === 'Status' && !useless(moves[i], user, target) && rng() < 0.7) scores[i] += 3
  const top = Math.max(...open.map((i) => scores[i]))
  return any(open.filter((i) => scores[i] === top))
}
