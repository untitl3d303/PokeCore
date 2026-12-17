import type { Battle } from '@pkmn/sim'
import { maxPpOf } from '@shared/itemUse'
import type { StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import type { SimMon } from './simTypes'

// Montée de niveau en plein combat (3e génération) : le simulateur prend le nouveau niveau, ses stats, et les PV
// actuels augmentent de la différence de PV max ; un monstre K.O. reste K.O.
export function levelUpSim(battle: Battle, mon: SimMon, level: number): void {
  if (mon.level === level) return
  const m = mon as unknown as { level: number }
  m.level = level
  mon.set.level = level
  const stats = battle.spreadModify(mon.baseSpecies.baseStats, mon.set)
  const oldMax = mon.maxhp
  mon.baseStoredStats = stats
  if (!mon.transformed) for (const s of ['atk', 'def', 'spa', 'spd', 'spe'] as const) mon.storedStats[s] = stats[s]
  mon.baseMaxhp = stats.hp
  mon.maxhp = stats.hp
  if (!mon.fainted && mon.hp > 0) mon.hp = Math.min(stats.hp, mon.hp + Math.max(0, stats.hp - oldMax))
  mon.details = mon.getUpdatedDetails()
  mon.updateSpeed()
}

// Attaque apprise en plein combat : elle remplace tout de suite l'ancienne (utilisable au tour suivant, comme le jeu).
export function syncSimMoves(mon: SimMon, p: StoredMon): void {
  p.moves.forEach((id, i) => {
    const move = gameDex.moves.get(id)
    const old = mon.baseMoveSlots[i]
    if (!move.exists || old?.id === move.id) return
    const maxpp = maxPpOf(move.pp, 0)
    const slot = { move: move.name, id: move.id, pp: Math.min(p.pp?.[i] ?? maxpp, maxpp), maxpp, target: move.target, disabled: false, used: false } as unknown as SimMon['baseMoveSlots'][number]
    mon.baseMoveSlots[i] = slot
    if (!mon.transformed) mon.moveSlots[i] = slot
  })
}
