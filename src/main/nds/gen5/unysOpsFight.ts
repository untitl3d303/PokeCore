// Commandes de combat des scripts d'Unys (dresseurs, monstres fixes) -> opérations de shared/unysRunFight.
// Combat à deux avec un partenaire (134) : son numéro de dresseur est retenu, puis le combat contre les deux autres.
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Cmd } from './gen5Scripts'
import { val, type Family, type Flow, type OpContext } from './unysOpKit'

export const FIGHT_DONE = new Set([133, 134, 135, 136, 139, 140, 141, 142, 372, 373, 374, 375, 376, 663])
// Moments des phrases d'un dresseur seul : avant, après, pas assez de monstres
const SINGLE_KINDS = [0, 2, 24]

export const unysFightOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  switch (c.id) {
    case 133: return push(['u_battle', val(a[0]), val(a[1]), val(a[2])])
    case 134: return push(['u_ally', val(a[0])], ['u_battle', val(a[1]), val(a[2]), val(a[3])])
    case 135: return push(['u_next'], ['u_foesay', x.trainerTexts(), val(a[0]), val(a[1])])
    case 136: return push(...SINGLE_KINDS.map((kind, i): IrInstr => ['setvar', unysVar(a[i]), kind]))
    case 139: return push(['u_eyes', val(a[0])])
    case 140: case 374: x.push(['end']); return 'end' // défaite : l'hôte a déjà ramené au Centre
    case 141: return push(['u_victory', unysVar(a[0])])
    case 142: case 373: return 'next' // l'écran se rouvre
    case 372: return push(['u_wild', val(a[0]), val(a[1]), 0, val(a[2] ?? 0)])
    case 663: return push(['u_wild', val(a[0]), val(a[1]), val(a[2]), val(a[3])]) // forme, drapeaux
    case 375: return push(['u_wildwon', unysVar(a[0])])
    case 376: return push(['u_wildend', unysVar(a[0])])
  }
  return null
}
