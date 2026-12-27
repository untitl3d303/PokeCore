// Statues de la 7e arène (676 à 681) : remise à l'entrée, trajet, sens ouverts, bouton ; la mémoire réservée aux modèles
// (680, 681) ne sert pas chez nous.
import type { IrInstr } from '../../../shared/scriptIr'
import { isVar, type Family, type Flow } from './unysOpKit'

export const STATUE_DONE = new Set([676, 677, 678, 679, 680, 681])

export const unysStatueOps: Family = (c, x) => {
  if (!STATUE_DONE.has(c.id)) return null
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  if (c.id === 680 || c.id === 681) return 'next'
  const data = x.extra.statues()
  const [arg] = c.args
  if (c.id === 677) return isVar(arg) ? 'stop' : push(['u_statue', arg, ...data])
  if (c.id === 679) return isVar(arg) ? 'stop' : push(['u_statuebutton', arg])
  return push([c.id === 676 ? 'u_statuereset' : 'u_statuevars', ...data])
}
