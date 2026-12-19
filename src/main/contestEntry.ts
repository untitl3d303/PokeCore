// Le monstre d'équipe devient un concurrent : numéro national, surnom, 4 attaques (numéros de la ROM, 0 = vide), conditions des blocs.
import type { PlayerEntry } from '@shared/contest'
import { ROM_MOVE_COUNT } from '@shared/contestTypes'
import { conditionsOf } from '@shared/pokeblock'
import type { StoredMon } from '@shared/mon'
import { gameDex } from './gameData'

export function playerEntry(mon: StoredMon, trainer: string, nickname: string, scarf: number | null = null): { entry: PlayerEntry; extra: Record<number, string> } {
  const cond = conditionsOf(mon)
  const extra: Record<number, string> = {}
  const moves = [0, 1, 2, 3].map((i) => {
    const id = mon.moves[i]
    if (!id) return 0
    const m = gameDex.moves.get(id)
    if (m.num >= ROM_MOVE_COUNT) extra[m.num] = m.name
    return m.num
  })
  return { entry: { species: gameDex.species.get(mon.species).num, nickname, trainer, moves, cool: cond.cool, beauty: cond.beauty, cute: cond.cute, smart: cond.smart, tough: cond.tough, sheen: cond.sheen, scarf }, extra }
}
