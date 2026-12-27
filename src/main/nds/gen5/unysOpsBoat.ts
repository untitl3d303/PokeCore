// Commandes de la croisière : cabines (417), vue de la ville (418, écran non fait : on en revient aussitôt) et module
// du bateau (1000 à 1005) -> questions à la partie (main/unysBoat).
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK, BOAT } from '../../../shared/unysAsk'
import { UNYS_RESERVED, unysFlag, unysVar } from '../../../shared/unysFlags'
import { val, type Family } from './unysOpKit'

export const BOAT_DONE = new Set([417, 418])
export const BOAT_PLUGIN = 2
const ANSWER = 0xf000
const END_SCRIPT = 1 // script de la zone qui ramène au quai

export const unysBoatOps: Family = (c, x) => {
  const module = x.plugin === BOAT_PLUGIN && c.id >= 1000 && c.id <= 1005
  if (!BOAT_DONE.has(c.id) && !module) return null
  const a = c.args
  const ask = (into: number, what: number, p: number = 0, q: number = 0): IrInstr => ['u_ask', into, ASK.boat, what, p, q]
  // le temps écoulé, le script de fin est réservé : la carte le lance dès que le joueur est libre
  const over = (): void => (x.reserve(END_SCRIPT), void x.push(ask(UNYS_RESERVED, BOAT.over)))
  switch (c.id) {
    case 417: x.push(['u_ask', unysVar(a[3]), ASK.boatRoom, val(a[0]), a[1], val(a[2])]); break // [cabine, quoi, rang, variable]
    case 418: x.push(['setvar', unysVar(a[0]), 0]); break
    case 1000: x.push(['u_pushflag', unysFlag(a[0])], ['u_pop', ANSWER], ask(ANSWER, BOAT.create, ANSWER)); break
    case 1001: x.push(ask(ANSWER, BOAT.free)); break
    case 1002: x.push(ask(unysVar(a[1]), BOAT.info, a[0])); break // [renseignement, variable]
    case 1003: // [temps, sans franchir la période]
      x.push(ask(ANSWER, BOAT.advance, a[0], a[1]))
      over()
      break
    case 1004: // [cabine, renseignement (8 : battu), inutilisé, valeur]
      if (a[1] === 8) x.push(ask(ANSWER, BOAT.beaten, val(a[0]), val(a[3])))
      over()
      break
    case 1005: x.push(ask(ANSWER, BOAT.stop)); break
  }
  return 'next'
}
