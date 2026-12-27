// Galerie Concorde (module 8) : la visite du propriétaire et les mots qu'on y choisit. Tant que la galerie n'a ni boutique
// ni visiteur (U18), ses renseignements valent zéro ; tout le reste s'arrête proprement.
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import { HALL_WORD } from '../../../shared/unysRunHall'
import type { Gen5Cmd } from './gen5Scripts'
import { TABLE, type Family, type Flow, type OpContext } from './unysOpKit'

const HALL = 8
const NOBODY = 255
// Mots du module -> ce que le joueur a écrit : 4 son titre, 8 le nom de la galerie, 19 et 20 ses deux expressions
const WORDS: Record<number, number> = { 4: HALL_WORD.title, 8: HALL_WORD.name, 19: HALL_WORD.phrase, 20: HALL_WORD.feeling }
const UNLOCKED = 20 // nouveauté à annoncer : jamais, au rang de départ
const FULL = 1 // plus de place, et une nouveauté : jamais

export const unysHallOps: Family = (c: Gen5Cmd, x: OpContext) => {
  if (x.plugin !== HALL || c.id < 1000) return null
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  switch (c.id) {
    case 1007: { // mot, de qui, rang, emplacement
      const word = a[1] === NOBODY ? WORDS[a[0]] : undefined
      return word === undefined ? null : push(['u_hallword', a[3], word, x.player, x.name(TABLE.places, x.zone) + x.zone])
    }
    case 1023: return push(['u_hallname', a[0]])
    case 1031: return a[0] === UNLOCKED ? push(['setvar', unysVar(a[1]), 0]) : null
    case 1002: return a[0] === FULL ? push(['setvar', unysVar(a[1]), 0]) : null
    case 1025: return push(['setvar', unysVar(a[0]), 0])
  }
  return null
}
