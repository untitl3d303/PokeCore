// Trouées Cachées (659 à 662, 741, 742) : entrer, ressortir, ce qu'il y a au fond.
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK } from '../../../shared/unysAsk'
import { unysVar } from '../../../shared/unysFlags'
import { HOLLOW } from '../../../shared/unysRunHollow'
import type { Gen5Cmd } from './gen5Scripts'
import { HOLLOW_IN, HOLLOW_ZONE } from './unysHollow'
import { val, type Family, type Flow, type OpContext } from './unysOpKit'
import { leave } from './unysOpsWorld'

export const HOLLOW_DONE = new Set([659, 660, 661, 662, 741, 742])
const [UP, DOWN] = [0, 1]
const [BLACK, WHITE] = [1, 2]
const UNUSED = 0x7dd4 // variable à nous : réponse dont le script ne fait rien

export const unysHollowOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const ask = (out: number, sub: number, ...values: number[]): Flow => push(['u_ask', out, ASK.hollow, sub, ...values])
  switch (c.id) {
    case 741: return ask(UNUSED, HOLLOW.set, ...a.map(val))
    case 659: { // Trouée (souvent dans une variable)
      push(['u_fade', BLACK])
      ask(UNUSED, HOLLOW.enter, val(a[0]))
      const to = x.place(HOLLOW_ZONE, HOLLOW_IN.x, HOLLOW_IN.z)
      return leave(x, HOLLOW_ZONE, to, UP) === 'stop' ? 'stop' : push(['u_fade', 0])
    }
    case 662: {
      const landings = x.hollow.doors().flatMap((d) => {
        const to = x.place(d.zone, d.x, d.z)
        return to ? [d.zone, to.ox, to.oy, to.group, to.index, to.x, to.y] : [0, 0, 0, 0, 0, 0, 0]
      })
      return push(['u_fade', WHITE], ['u_hollowout', ...landings], ['u_fade', 0])
    }
    case 660: return ask(unysVar(a[1]), HOLLOW.get, val(a[0]))
    case 661: return ask(UNUSED, HOLLOW.reset)
    case 742: return 'next' // le contenu est posé avec la carte (main/unysHollows)
  }
  return null
}
