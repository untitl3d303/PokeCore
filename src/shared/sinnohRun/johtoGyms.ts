// Mécanismes des arènes, tours et passages de Johto.
// Instructions « jo... » de Johto jouées par runScript (écrites par nds/hgss/ops/gyms).
import { JOFX, JOHTO_DECOR } from '../johtoDecor'
import { SINNOH_BADGE } from '../sinnohFlags'
import type { SinnohOp } from './types'

// Carmin : bits 0-3 et 4-7 = les deux poubelles à interrupteur, bits 8 et 9 = barrières ouvertes
export const JOHTO_CANS = 0x7f05
const BOTH_OPEN = 0x300
const SURGE_BADGE = SINNOH_BADGE + 10

// 15 poubelles sur 3 rangs de 5 : le second interrupteur est dans une voisine du premier
const nextCans = (can: number): number[] => [can % 5 > 0 ? can - 1 : -1, can % 5 < 4 ? can + 1 : -1, can - 5, can + 5].filter((n) => n >= 0 && n < 15)
const drawCans = (): number => {
  const first = Math.floor(Math.random() * 15)
  const next = nextCans(first)
  return first | (next[Math.floor(Math.random() * next.length)] << 4)
}

export const JOHTO_SWITCHES = 0x7f01 // variable gardée : un bit par levier des chariots
export const JOHTO_RIDE_X = 0x8004
export const JOHTO_RIDE_Y = 0x8005
export const JOHTO_SPIDERS = 0x7f03 // variable gardée : la station de chacun des 4 chariots, 4 bits chacun
export const JOHTO_PLATE = 0x7f04 // variable gardée : 1 = plateau de Mauville en haut
const SPIDER_START = 0x7210

/** Stations des quatre chariots (au départ : 0, 1, 2 et 7). */
export const johtoSpiders = (vars: Record<number, number>): number[] => {
  const v = vars[JOHTO_SPIDERS] || SPIDER_START
  return [0, 4, 8, 12].map((s) => (v >> s) & 15)
}

export const johtoGymsOp: SinnohOp = async (op, a, c) => {
  const { vars } = c
  if (op === 'jofx') { // effet à l'écran : l'état du treuil est gardé même si rien n'est montré
    if (a[0] === JOFX.winch) vars[JOHTO_DECOR] = (vars[JOHTO_DECOR] ?? 0) | 1
    const args = a[0] === JOFX.tremble || a[0] === JOFX.heal ? [a[0], a[1] >= 0x4000 ? vars[a[1]] ?? 0 : a[1]] : a
    await c.host.ds?.('jofx', ...args)
    return true
  }
  if (op === 'joswitch') {
    vars[JOHTO_SWITCHES] = (vars[JOHTO_SWITCHES] ?? 0) ^ (1 << a[0])
    await c.host.ds?.('jofx', JOFX.rails, vars[JOHTO_SWITCHES])
    return true
  }
  if (op === 'joliftfloor') { // variable, puis les cartes desservies, du bas vers le haut
    vars[a[0]] = Math.max(0, a.indexOf((await c.host.ds?.('liftStop')) ?? -1, 1) - 1)
    return true
  }
  if (op === 'joride') { // a : la station, puis par position des leviers l'arrivée (x, y, station) ; -1 = pas de fil
    const way = (vars[JOHTO_SWITCHES] ?? 0) & 3
    const [x, y, to] = a.slice(1 + 3 * way, 4 + 3 * way)
    if (!(x >= 0)) return 'end'
    vars[JOHTO_RIDE_X] = x
    vars[JOHTO_RIDE_Y] = y
    await c.host.ds?.('jofx', JOFX.ride, a[0], way) // la fenêtre part des chariots d'avant le trajet
    vars[JOHTO_SPIDERS] = johtoSpiders(vars).reduce((v, s, i) => v | ((s === a[0] ? to : s) << (4 * i)), 0)
    return true // l'instruction suivante est le changement de case
  }
  if (op === 'jocans') { // a[0] = 1 : nouveau tirage après une erreur
    if (a[0]) vars[JOHTO_CANS] = drawCans() | ((vars[JOHTO_CANS] ?? 0) & BOTH_OPEN)
    else vars[JOHTO_CANS] = c.flags.has(SURGE_BADGE) ? BOTH_OPEN : drawCans()
    return true
  }
  if (op === 'jocan') { // [poubelle, variable] : 0 rien, 1 premier, 2 second, 3 raté, 4 déjà fait
    const v = vars[JOHTO_CANS] ?? 0
    const open = v & BOTH_OPEN
    vars[a[1]] = open === BOTH_OPEN ? 4 : open ? (a[0] === ((v >> 4) & 15) ? 2 : 3) : a[0] === (v & 15) ? 1 : 0
    return true
  }
  if (op === 'jolock') { // [barrière, 1 = refermer, puis par bloqueur : personnage, x, y, écart]
    const bit = 0x100 << a[0]
    vars[JOHTO_CANS] = a[1] ? (vars[JOHTO_CANS] ?? 0) & ~bit : (vars[JOHTO_CANS] ?? 0) | bit
    for (let i = 2; i + 3 < a.length; i += 4) c.host.setObjectPos?.(a[i], a[i + 1] + (a[1] ? 0 : a[i + 3]), a[i + 2])
    await c.host.ds?.('jofx', JOFX.lock, a[0], a[1] ? 0 : 1)
    return true
  }
  if (op === 'joplate') { // le plateau monte ou descend avec le héros
    vars[JOHTO_PLATE] = vars[JOHTO_PLATE] ? 0 : 1
    await c.host.ds?.('jofx', JOFX.plate, vars[JOHTO_PLATE])
    return true
  }
  return null
}
