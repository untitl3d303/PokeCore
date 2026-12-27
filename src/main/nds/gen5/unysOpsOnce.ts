// Cadeaux à usage unique (753 : noter la remise ; 754 : déjà noté ?). La ROM tient huit cases dans la sauvegarde. La
// septième n'est écrite que par le Lien Dream Radar : sans lui, le Miroir Vérité de l'Autel Abondance n'est pas offert.
import { UNYS_ONCE, unysVar } from '../../../shared/unysFlags'
import type { Family } from './unysOpKit'
import { val } from './unysOpKit'

const SLOTS = 8

export const unysOnceOps: Family = (c, x) => {
  if (c.id !== 753 && c.id !== 754) return null
  const slot = val(c.args[0])
  if (typeof slot !== 'number' || slot < 0 || slot >= SLOTS) return 'stop'
  if (c.id === 753) x.push(['setflag', UNYS_ONCE + slot])
  else x.push(['u_pushflag', UNYS_ONCE + slot], ['u_pop', unysVar(c.args[1])])
  return 'next'
}
