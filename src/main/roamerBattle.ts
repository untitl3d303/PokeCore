// Combat contre le monstre errant de Kanto : il n'attaque pas, il s'enfuit à son tour (sauf piégé : Regard Noir,
// Ligotage, talents qui retiennent...).
import type { Battle } from '@pkmn/sim'
import { roamerLeavesFirst } from '@shared/roamerKanto'
import { gameDex } from './gameData'

type Fighter = NonNullable<Battle['sides'][number]['active'][number]>

export class RoamerFlight {
  private leaving = false // le joueur a agi en premier : la fuite a lieu à la fin du tour
  private trapped = false // relevé avant le tour d'attente (qui bloque aussi le monstre dans le simulateur)

  // Avant d'envoyer l'action du joueur : vrai = le monstre s'enfuit avant elle
  beforePlayer(battle: Battle, command: string, rnd: () => number = Math.random): boolean {
    const me = battle.sides[0].active[0]
    const foe = battle.sides[1].active[0]
    if (!me || !foe || this.trapped) return false
    const n = /^move (\d+)/.exec(command)
    const id = n && !me.volatiles.mustrecharge ? me.moveSlots[Number(n[1]) - 1]?.id : undefined
    const priority = id ? gameDex.moves.get(id).priority : 0
    if (roamerLeavesFirst(!!id, priority, me.getStat('spe'), foe.getStat('spe'), rnd)) return true
    this.leaving = true
    return false
  }

  // Au tour de l'adversaire : 'flee' = il s'en va, 'wait' = il ne fait rien ce tour, 'act' = piégé, il se bat
  foeTurn(foe: Fighter): 'flee' | 'wait' | 'act' {
    const leaving = this.leaving
    this.leaving = false
    this.trapped = !!foe.trapped
    if (this.trapped) return 'act'
    return leaving ? 'flee' : 'wait'
  }
}
