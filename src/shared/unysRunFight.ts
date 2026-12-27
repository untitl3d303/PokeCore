// Combats lancés par les scripts d'Unys : dresseurs, monstres fixes, résultat, phrases de combat.
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_TRAINER } from './unysFlags'
import { commitUnys, unysState } from './unysState'

/** Drapeaux d'un combat contre un monstre fixe. */
export const UNYS_WILD = { legendary: 1, shiny: 2, noItem: 4, hidden: 8, neverShiny: 16, male: 32, female: 64, noBalls: 0x800 } as const
const LOCAL = 0x8100 // variables propres au script
/** Issues d'un combat sauvage rendues par le moteur. */
const WILD = { won: 1, lost: 2, caught: 7 } as const

export const unysFightOp: SinnohOp = async (op, a, c) => {
  const { vars, host, state } = c
  const s = unysState(c)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  switch (op) {
    case 'u_ally': await host.story?.('unysally', [value(a[0])]); return true // partenaire du combat qui suit
    case 'u_battle': { // dresseur, second (0 : aucun), drapeaux (1 : la défaite est permise)
      const [first, other, flags] = [value(a[0]), value(a[1]), value(a[2])]
      const canLose = (flags & 1) !== 0
      c.decision()
      await commitUnys(c)
      const second = other && other !== first ? UNYS_TRAINER + other : undefined
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + first, second, canLose) : true
      state.result = won ? 1 : 0
      return won || canLose ? true : 'end' // défaite : retour au Centre par l'hôte
    }
    case 'u_wild': { // espèce, niveau, forme, drapeaux (voir UNYS_WILD)
      const [form, flags] = [value(a[2] ?? 0), value(a[3] ?? 0)]
      c.decision()
      await commitUnys(c)
      await host.story?.('unyswild', [value(a[0]), form, flags]) // l'entrée en combat s'en sert
      const r = host.wildBattle ? await host.wildBattle(value(a[0]), value(a[1]), 0, (flags & UNYS_WILD.legendary) !== 0, (flags & UNYS_WILD.noBalls) !== 0) : WILD.won
      state.result = r
      return r === WILD.lost ? 'end' : true
    }
    case 'u_victory': vars[a[0]] = state.result === 0 ? 0 : 1; return true
    case 'u_wildwon': vars[a[0]] = state.result === WILD.lost ? 0 : 1; return true
    // comme le jeu : 0 capturé, 2 mis K.O., 1 le reste (fuite)
    case 'u_wildend': vars[a[0]] = state.result === WILD.caught ? 0 : state.result === WILD.won ? 2 : 1; return true
    // autour du script que la carte rejoue après un combat : la pile et les variables du script en cours sont mises de côté
    case 'u_keep':
      s.aside = { stack: [...s.stack], vars: Object.fromEntries(Object.entries(vars).filter(([k]) => Number(k) >= LOCAL)) }
      return true
    case 'u_back':
      for (const k of Object.keys(vars)) if (Number(k) >= LOCAL) delete vars[Number(k)]
      Object.assign(vars, s.aside?.vars)
      s.stack = s.aside?.stack ?? []
      s.aside = undefined
      return true
    case 'u_eyes': host.trainerSight?.(UNYS_TRAINER + value(a[0])); return true
    case 'u_foesay': // adresse de la première phrase, dresseur, moment
      await c.show(c.textAt(a[0] + value(a[1]) * 32 + value(a[2])))
      unysState(c).unread = true
      return true
  }
  return null
}
