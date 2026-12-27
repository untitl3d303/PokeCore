// Commandes des scènes de Janusia et de Papeloa : la glace, le Champion qui sort de l'eau, un passant sur le pont.
import type { IrInstr } from '../../../shared/scriptIr'
import type { Gen5Cmd } from './gen5Scripts'
import { isVar, val, type Family, type Flow, type OpContext } from './unysOpKit'

export const SHORE_DONE = new Set([125, 674, 675, 708])

const PAPELOA = 15 // module du lieu
const [SPLASH, JUMP_OUT] = [1000, 1001]
const RAIL_LOOK = 1 // le passant regarde le chemin

export const unysShoreOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  if (x.plugin === PAPELOA) {
    if (c.id === SPLASH) return 'next'
    if (c.id === JUMP_OUT) return push(['u_jump', val(a[0]), val(a[1]), val(a[2])]) // acteur, x, z
  }
  switch (c.id) {
    case 125: { // acteur posé sur un chemin : morceau, avancée, côté
      const to = a.slice(1).some(isVar) ? null : x.railPlace(x.zone, a[1], a[2], a[3])
      return to ? push(['u_put', val(a[0]), to.x + to.ox, to.y + to.oy, RAIL_LOOK]) : 'stop'
    }
    case 674: case 675: return 'next' // gerbe et vagues quand le Champion plonge
    case 708: return 'next' // durée des Trouées Cachées, prévue avec elles
  }
  return null
}
