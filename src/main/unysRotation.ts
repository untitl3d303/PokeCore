// Combats rotatifs d'Unys. Le simulateur n'a pas ce mode : on le joue comme un combat simple dont le monstre de devant
// tourne avec ses deux voisins (les trois changent de place, comme sur la console) SANS être un changement (hausses,
// statuts passagers et compteurs restent sur chaque monstre ; pas de piège à l'entrée ni de talent d'entrée).
import type { Battle } from '@pkmn/sim'
import { typeEffect } from './battleFoe'
import { gameDex } from './gameData'
import type { SimMon } from './simTypes'

export const RESERVES = [1, 2] as const // places de l'équipe du simulateur restées en retrait

/** Attaques entravées (Entrave, Provoc, objet à Choix...) recalculées pour un monstre qui n'était pas devant. */
export function refreshMoves(battle: Battle, mon: SimMon): void {
  for (const slot of mon.moveSlots) {
    slot.disabled = false
    slot.disabledSource = ''
  }
  battle.runEvent('DisableMove', mon)
  for (const slot of mon.moveSlots) battle.singleEvent('DisableMove', battle.dex.getActiveMove(slot.id), null, mon)
}

/** Le monstre de la place `k` (1 ou 2) passe devant, le troisième prend sa place, celui de devant prend celle du troisième. */
export function rotate(battle: Battle, sideIndex: 0 | 1, k: number): boolean {
  const side = battle.sides[sideIndex]
  const front = side.pokemon[0]
  const next = side.pokemon[k]
  if (!front || !next || next === front || next.fainted) return false
  const o = 3 - k
  const third = side.pokemon[o] // absent si l'équipe n'a que deux monstres : simple échange
  side.pokemon[0] = next
  next.position = 0
  if (third) {
    side.pokemon[k] = third
    third.position = k
    side.pokemon[o] = front
    front.position = o
  } else {
    side.pokemon[k] = front
    front.position = k
  }
  side.active[0] = next
  front.isActive = false
  next.isActive = true
  front.switchFlag = false
  front.forceSwitchFlag = false
  next.activeTurns = Math.max(1, next.activeTurns)
  next.newlySwitched = false
  next.moveThisTurn = ''
  next.trapped = false
  refreshMoves(battle, next)
  battle.add('-rotate', next, next.getFullDetails, k) // k : la place d'où il vient
  return true
}

/** Envoyer un voisin resté en retrait (le devant est K.O., plus de réserve) est une rotation, pas une entrée. */
export function installRotation(battle: Battle): void {
  const actions = battle.actions
  const enter = actions.switchIn.bind(actions)
  actions.switchIn = (mon, pos, effect, drag) => {
    if (mon && !mon.isActive && !mon.fainted && (mon.position === 1 || mon.position === 2)) return rotate(battle, mon.side.n as 0 | 1, mon.position)
    return enter(mon, pos, effect, drag)
  }
}

const best = (mon: SimMon, other: SimMon): number =>
  Math.max(
    0,
    ...mon.moveSlots
      .filter((s) => s.pp > 0)
      .map((s) => {
        const m = gameDex.moves.get(s.id)
        if (m.category === 'Status') return 0
        const stab = mon.getTypes().includes(m.type) ? 1.5 : 1
        return (m.basePower || 40) * stab * (gameDex.getImmunity(m.type, other.getTypes()) ? typeEffect(m.type, other.getTypes()) : 0)
      })
  )

/** Rotation de l'adversaire : un voisin qui frappe bien plus fort que le devant passe devant. 0 = reste. */
export function foeRotation(battle: Battle, rng: () => number = Math.random): 0 | 1 | 2 {
  const side = battle.sides[1]
  const me = battle.sides[0].active[0] as SimMon | undefined
  const front = side.pokemon[0] as SimMon | undefined
  if (!me || !front) return 0
  // face aux faiblesses de types du monstre adverse, le devant perd de sa valeur
  const value = (m: SimMon): number => best(m, me) * (m.hp / m.maxhp < 0.25 ? 0.5 : 1) / Math.max(0.5, ...me.getTypes().map((t) => typeEffect(t, m.getTypes())))
  let pick: 0 | 1 | 2 = 0
  let top = value(front) * 1.3
  for (const k of RESERVES) {
    const m = side.pokemon[k] as SimMon | undefined
    if (m && !m.fainted && value(m) > top) [pick, top] = [k, value(m)]
  }
  return pick && rng() < 0.8 ? pick : 0
}
