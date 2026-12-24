// Hall des Concours de Platine : inscription, noms, déroulement et récompenses. HeartGold numérote autrement :
// rien ici pour lui.
import { HALL_ASKS, type HallAsk } from '../../../../shared/sinnohContestGame'
import type { Translate } from './types'

// commande -> [demande, rangs des valeurs lues, rang de la première réponse, nombre de réponses]
const VALUES: Record<number, [HallAsk, number[], number, number]> = {
  0x10c: ['mode', [], 0, 1], 0xfa: ['new', [0, 1, 2, 3], 0, 0], 0xfb: ['end', [], 0, 0], 0x107: ['placement', [], 0, 1],
  0x108: ['winner', [], 0, 1], 0x109: ['entry', [], 0, 1], 0x10a: ['gfx', [0], 1, 1], 0x10b: ['fame', [0], 1, 1], 0x10d: ['hasribbon', [], 0, 1],
  0x10f: ['accessory', [], 0, 1], 0x110: ['info', [], 0, 4], 0x115: ['skip', [], 0, 1], 0x101: ['run', [], 0, 0], 0x111: ['flash', [0], 0, 0]
}
// commande -> [demande, rangs des valeurs lues, rang de l'emplacement du nom]
const NAMES: Record<number, [HallAsk, number[], number]> = {
  0xfc: ['judge', [0], 1], 0xfd: ['trainer', [0], 1], 0xfe: ['mon', [0], 1], 0x102: ['rank', [], 0], 0x103: ['type', [], 0],
  0x104: ['winnertrainer', [], 0], 0x106: ['winnermon', [], 0], 0x10e: ['ribbonname', [], 0]
}

export const translateContestHall: Translate = (t) => {
  if (t.stdMsg) return null
  const { c, a, v, push } = t
  const value = VALUES[c.cmd]
  if (value) {
    const [name, ins, first, count] = value
    return push(['dsct', HALL_ASKS.indexOf(name), ins.length, ...ins.map((i) => v(i)), ...Array.from({ length: count }, (_, i) => v(first + i))])
  }
  const named = NAMES[c.cmd]
  if (named) {
    const [name, ins, slot] = named
    return push(['dsctname', HALL_ASKS.indexOf(name), a[slot], ...ins.map((i) => v(i))])
  }
  switch (c.cmd) {
    case 0xff: return push(['dsnumber', a[1], v(0)]) // numéro d'inscription
    case 0x105: return push(['setvar', v(0), 1])
    case 0x112: return push(['delay', 40]) // le flash des photographes
    case 0x194: return push(['dsctpick', v(1), v(2)])
    case 0x195: return push(['dsctpicked', v(0), v(1)])
  }
  return null
}
