// Commandes de la pension (91, 235 à 248, 574) et petits services sur les monstres de l'équipe (253, 273, 275, 279, 282,
// 284, 525, 559) -> questions, shared/unysRunDay et services de Sinnoh.
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK, DAY } from '../../../shared/unysAsk'
import { SERVICES } from '../../../shared/unysRunDay'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Cmd } from './gen5Scripts'
import { val, type Family, type Flow, type OpContext } from './unysOpKit'

export const DAY_DONE = new Set([91, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 253, 273, 275, 279, 282, 284, 525, 559, 574])
const ASKED: Record<number, number> = { 235: DAY.egg, 238: DAY.count, 239: DAY.chance }
const ASKED_AT: Record<number, number> = { 242: DAY.species, 244: DAY.level, 245: DAY.gain, 246: DAY.cost, 248: DAY.sex }
const ACTS: Record<number, number> = { 236: 0, 237: 1, 240: 2, 241: 3 }

export const unysDayOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const at = (i: number): number => unysVar(a[i])
  const set = (i: number, v: number): IrInstr => ['setvar', at(i), v]
  if (c.id in ASKED) return push(['u_ask', at(0), ASK.day, ASKED[c.id], 0])
  if (c.id in ASKED_AT) return push(['u_ask', at(0), ASK.day, ASKED_AT[c.id], val(a[1])])
  if (c.id in ACTS) return push(['u_dayact', ACTS[c.id], a.length ? val(a[0]) : 0])
  switch (c.id) {
    case 91: return push(['u_dayname', a[0], val(a[1])])
    case 243: return push(set(0, 0)) // formes : nos pensionnaires gardent la forme de base
    case 247: return push(['u_dayselect', at(0)])
    case 574: return push(a[1] === 0 ? ['u_ask', at(0), ASK.day, DAY.sign, val(a[2])] : set(0, 0))
    case 253: return push(['u_service', SERVICES.happy, val(a[0]), val(a[1]), a[2]])
    case 273: return push(['u_service', SERVICES.value, val(a[0]), val(a[1]), val(a[2])])
    case 275: return push(['u_ask', at(0), ASK.mine, val(a[1]), 0])
    case 282: return push(...[0, 1, 2].map((i): IrInstr => ['u_ask', at(i), ASK.met, i, val(a[3])]))
    // forme d'un monstre de l'équipe : [place, forme] ; Motisma : [place, forme, capacité remplacée]
    case 279: return push(['u_service', SERVICES.form, val(a[0]), val(a[1])])
    case 284: return push(['u_service', SERVICES.rotom, val(a[0]), val(a[2]), val(a[1])])
    case 525: return push(set(2, 0), set(3, 0)) // monstre de distribution officielle : il n'y en a pas chez nous
    case 559: return push(['u_tradename', val(a[0]), val(a[1])])
  }
  return null
}
