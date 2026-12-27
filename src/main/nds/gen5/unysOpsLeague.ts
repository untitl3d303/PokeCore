// Commandes de la fin de l'histoire : Grotte Cyclopéenne, portes de la Route Victoire, salles de la Ligue, Panthéon, générique.
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar, UNYS_NATIONAL } from '../../../shared/unysFlags'
import { type Family, type Flow } from './unysOpKit'
import { leave } from './unysOpsWorld'

export const LEAGUE_DONE = new Set([293, 342, 433, 454, 455])
/** Modules de lieu où tout est spectacle (lumières, plateaux, glace, piliers) : aucun ne change le sol ni un drapeau. */
const LEAGUE = 3
const CAVE = 14
const TOP = 138 // le haut de l'ascenseur de la Ligue
const DOWN = 1
const CLEAR = 9601 // script commun de la victoire : équipe soignée, retour dans la chambre, légendaires qui reviennent

export const unysLeagueOps: Family = (c, x) => {
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  if (c.id >= 1000) return x.plugin === LEAGUE || x.plugin === CAVE ? 'next' : null
  switch (c.id) {
    case 293: return 'next' // machine du Panthéon : l'écran du Panthéon suit
    case 342: { // argument : 0 la Ligue
      const to = x.common(CLEAR)
      if (to === null) return 'stop'
      x.push(['call', to], ['u_ending'], ['end'])
      return 'end'
    }
    case 433: { // l'ascenseur dépose le joueur au pied de la statue du haut
      const at = x.extra.statue(TOP)
      return at ? leave(x, TOP, x.place(TOP, at[0], at[1] + 1), DOWN) : 'stop'
    }
    case 454: return push(['setflag', UNYS_NATIONAL])
    case 455: return push(['u_flag', UNYS_NATIONAL, unysVar(c.args[0])])
  }
  return null
}
