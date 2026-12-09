import type { Side } from '@pkmn/sim'
import type { SimMon } from './simTypes'
import { gameDex } from './gameData'
import type { FoeActive, FoeContext, FoeMon, FoeMove } from '@shared/trainerAi'

// Passage entre les objets de Showdown et le module pur shared/trainerAi.ts.

function moveInfo(id: string, usable: boolean): FoeMove {
  const dm = gameDex.moves.get(id)
  const cat = dm.category as FoeMove['category']
  return { bp: cat === 'Status' ? 0 : dm.basePower || 40, type: dm.type, accuracy: dm.accuracy === true ? 100 : dm.accuracy, category: cat, usable }
}

function monInfo(p: SimMon, slot: number): FoeMon {
  return {
    slot,
    hp: p.hp,
    maxHp: p.maxhp,
    status: p.status ? String(p.status) : null,
    types: p.getTypes(),
    moves: p.moveSlots.map((m) => moveInfo(m.id, !m.disabled && m.pp > 0))
  }
}

export function typeEffect(moveType: string, defTypes: string[]): number {
  return gameDex.getImmunity(moveType, defTypes) ? 2 ** gameDex.getEffectiveness(moveType, defTypes) : 0
}

// Photo de la situation du dresseur : `foeSide` = son équipe, `mine` = celle du joueur.
export function buildFoeContext(foeSide: Side, mine: Side, rest: Omit<FoeContext, 'active' | 'bench' | 'target' | 'effect'>): FoeContext | null {
  const act = foeSide.active[0]
  const target = mine.active[0]
  if (!act || !target) return null
  const active: FoeActive = { ...monInfo(act, foeSide.pokemon.indexOf(act) + 1), atkStage: act.boosts.atk, spaStage: act.boosts.spa, accStage: act.boosts.accuracy }
  const bench = foeSide.pokemon.map((p, i) => ({ p, i })).filter(({ p }) => !p.isActive && !p.fainted && p.hp > 0).map(({ p, i }) => monInfo(p, i + 1))
  return { ...rest, active, bench, target: { types: target.getTypes() }, effect: typeEffect }
}
