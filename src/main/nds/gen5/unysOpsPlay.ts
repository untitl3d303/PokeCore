// Commandes des scripts d'Unys qui touchent à la partie : questions, menus, objets, argent, équipe, horloge, drapeaux.
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK, PARAMS_KNOWN } from '../../../shared/unysAsk'
import { unysFlag, unysVar, UNYS_SYSTEM } from '../../../shared/unysFlags'
import { UNYS_TEMP } from '../../../shared/unysRun'
import type { Gen5Cmd } from './gen5Scripts'
import { isVar, TABLE, val, type Family, type Flow, type OpContext } from './unysOpKit'

const OWN = 0x400
const VERSION = 22 // Blanche 2
const NORMAL = 1 // difficulté
const STARTERS = [495, 498, 501]
const [ON, OFF] = [1, 0]

/** Réseau, sondages, médailles, liens avec d'autres jeux : la réponse est toujours 0. Commande -> rangs des variables. */
const ZERO: Record<number, number[]> = {
  34: [0], 202: [0], 206: [0], 226: [0], 229: [0, 1], 256: [0], 313: [0], 314: [0], 315: [0], 347: [0], 474: [1, 2, 3], 475: [1], 478: [0, 1], 552: [1], 569: [0], 626: [0, 1], 670: [1], 672: [0], 673: [0],
  689: [0], 690: [1], 692: [1], 715: [0], 725: [1]
}
// renseignement demandé : [question, rang de la variable, rangs des valeurs]
const ASKS: Record<number, [number, number, number[]]> = {
  187: [ASK.pocket, 1, [0]], 221: [ASK.dexCount, 1, [0]], 223: [ASK.dexHas, 2, [0, 1]], 252: [ASK.happiness, 0, [1]], 254: [ASK.species, 0, [1]], 255: [ASK.form, 0, [1]],
  257: [ASK.fullHp, 0, [1]], 258: [ASK.egg, 0, [1]], 259: [ASK.count, 0, [1]], 264: [ASK.moveCount, 0, [1]], 266: [ASK.move, 0, [1, 2]], 269: [ASK.first, 0, [1]],
  276: [ASK.owned, 1, [0]], 277: [ASK.hasMove, 0, [1, 2]], 278: [ASK.whoKnows, 0, [1]], 289: [ASK.boxed, 0, [1]], 590: [ASK.fullPp, 0, [1]]
}
// Centres : médailles et combats sans fil en attente, toujours aucun. Commande du module 13 -> rangs des variables.
const CENTER = 13
const CENTER_ZERO: Record<number, number[]> = { 1000: [], 1001: [0, 1], 1005: [1], 1007: [], 1008: [] }
const CLOCK: Record<number, number> = { 205: 0, 207: 1, 208: 2, 209: 3, 210: 4 }

export const PLAY_DONE = new Set([
  58, 59, 64, 65, 66, 71, 80, 82, 149, 150, 151, 174, 175, 176, 177, 178, 181, 182, 183, 184, 185, 186, 203, 204, 212, 213, 214, 215, 224, 225, 227, 249, 250, 251, 260,
  261, 263, 268, 271, 272, 280, 339, 687, 721, ...Object.keys({ ...ZERO, ...ASKS, ...CLOCK }).map(Number)
])

export const unysPlayOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const at = (i: number): number => unysVar(a[i])
  const zero = ZERO[c.id] ?? (x.plugin === CENTER ? CENTER_ZERO[c.id] : undefined)
  if (zero) return push(...zero.map((i): IrInstr => ['setvar', at(i), 0]))
  if (ASKS[c.id]) {
    const [kind, to, from] = ASKS[c.id]
    return push(['u_ask', at(to), kind, ...from.map((i) => val(a[i]))])
  }
  if (CLOCK[c.id] !== undefined) return push(['u_clock', CLOCK[c.id], ...a.map(unysVar)])
  switch (c.id) {
    case 71: return push(['u_read'], ['dsyesno', at(0)])
    case 174: case 178: return push(['dsmenu', at(4), a[3] ? 1 : 0])
    case 175: return isVar(a[0]) && a[0] !== OWN ? 'stop' : push(['dsentry', val(a[2]), x.text(OWN, a[0])])
    case 176: case 177: return push(['u_read'], ['dsshow'])
    // argent : la fenêtre du jeu est remplacée par celle des autres régions
    case 64: return push(['u_box', 0])
    case 65: return push(['u_box', 1])
    case 66: return push(['u_box', 2])
    case 249: return push(['u_money', 0, val(a[0])])
    case 250: return push(['u_money', 1, val(a[0])])
    case 251: return push(['u_money', 2, val(a[1]), at(0)])
    // objets
    case 181: case 182: case 183: case 184: return push(['u_item', c.id - 181, val(a[0]), val(a[1]), at(2)])
    case 185: return push(['u_count', val(a[0]), at(1)])
    case 186: return push(['u_ask', UNYS_TEMP, ASK.machine, val(a[0])], ['u_push', UNYS_TEMP], ['u_const', 0], ['u_cmp', 2], ['u_pop', at(1)])
    case 80: return push(['u_ask', UNYS_TEMP, ASK.machine, val(a[1])], ['u_text', a[0], x.name(TABLE.moves, null), UNYS_TEMP])
    case 82: return push(['u_ask', UNYS_TEMP, ASK.pocket, val(a[1])], ['u_text', a[0], x.name(TABLE.pockets, null), UNYS_TEMP])
    // équipe
    case 260: return push(['u_heal'])
    case 261: return push(['u_nickname', at(0), val(a[1])])
    case 263: return push(['u_pick', at(1), at(2)])
    case 268: return isVar(a[2]) || a[2] ? 'stop' : push(['u_mon', at(0), val(a[1]), val(a[3])]) // forme particulière : pas encore
    case 271: return isVar(a[2]) || a[2] ? 'stop' : push(['u_mon', at(0), val(a[1]), 0])
    case 272: return isVar(a[2]) || !PARAMS_KNOWN.has(a[2]) ? 'stop' : push(['u_ask', at(0), ASK.param, val(a[1]), a[2]])
    case 280: return push(['u_find', val(a[0]), at(1), at(2)])
    case 339: return push(['u_starter', at(0), ...STARTERS.map((n) => x.name(TABLE.species, n) + n)])
    // partie
    case 149: return push(['u_beaten', ON, val(a[0])])
    case 150: return push(['u_beaten', OFF, val(a[0])])
    case 151: return push(['u_beaten', 2, val(a[0]), at(1)])
    case 203: return push(['dsrandom', at(0), val(a[1])])
    case 204: return push(['setvar', at(0), x.textFile])
    case 212: return push(['setvar', at(0), 1], ['setvar', at(1), 1])
    case 213: return push(['dsbadge', val(a[1]), at(0)])
    case 214: return push(['u_badge', val(a[0])])
    case 215: return push(['dsbadges', at(0)])
    case 224: return push(['setvar', at(0), VERSION])
    case 225: return push([x.pronounAsked(c.at) ? 'u_pronoun' : 'dsgender', at(0)]) // le pronom ou l'apparence
    case 227: return push(['u_setflag', ON, UNYS_SYSTEM.shoes, 0])
    case 687: return push(['setvar', at(0), NORMAL])
    // drapeau dont le numéro peut être dans une variable
    case 16: return isVar(a[0]) ? push(['u_flagin', unysVar(a[0]), UNYS_TEMP], ['u_push', UNYS_TEMP]) : push(['u_pushflag', unysFlag(a[0])])
    case 35: case 36: return push(['u_setflag', c.id === 35 ? ON : OFF, isVar(a[0]) ? unysVar(a[0]) : unysFlag(a[0]), isVar(a[0]) ? 1 : 0])
    case 37: return isVar(a[0]) ? push(['u_flagin', unysVar(a[0]), at(1)]) : push(['u_flag', unysFlag(a[0]), at(1)])
  }
  return null
}
