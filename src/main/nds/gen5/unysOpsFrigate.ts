// Commandes propres à la Frégate : commutateurs et panneaux du labyrinthe (module 12), mot de passe ; portes (module 11), Ruines Enfouies (16).
import type { IrInstr } from '../../../shared/scriptIr'
import { PASSWORDS } from '../../../shared/unysRunFrigate'
import { TABLE, val, type Family, type Flow } from './unysOpKit'
import { unysVar } from '../../../shared/unysFlags'

const DOORS = 11 // portes des salles : elles s'ouvrent sans que le sol ou les murs changent
const FRIGATE = 12
const RUINS = 16 // Ruines Enfouies : dessin et animation de la porte (1000 à 1002)
const [SWITCH, TYPE, WHICH] = [1000, 1004, 1005]
/** Animations du lieu : barrières et lumières (1001 à 1003), tuyaux (1006 à 1008). */
const SHOWS = new Set([1001, 1002, 1003, 1006, 1007, 1008])

export const unysFrigateOps: Family = (c, x) => {
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  if (x.plugin === DOORS) return c.id === 1000 || c.id === 1001 ? 'next' : null
  if (x.plugin === RUINS && c.id >= 1000 && c.id <= 1002) return 'next'
  if (x.plugin !== FRIGATE) return null
  if (SHOWS.has(c.id)) return 'next'
  switch (c.id) {
    case SWITCH: return push(['u_panels', val(c.args[0])], ['u_panelshow', ...x.extra.panels()])
    case TYPE: {
      const at = x.name(TABLE.passwords, null)
      return push(['u_password', unysVar(c.args[0]), ...Array.from({ length: PASSWORDS }, (_, i) => at + i)])
    }
    case WHICH: return push(['u_passindex', unysVar(c.args[0])])
  }
  return null
}
