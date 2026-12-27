// Commandes des juges et des petits défis : évaluation du Dex (452, 453), poisson du concours (542), podomètre (696 à
// 698) et équipe qui a gagné un Badge (287) -> questions à la partie (main/unysChecks).
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK, STEPS } from '../../../shared/unysAsk'
import { unysVar } from '../../../shared/unysFlags'
import { val, type Family } from './unysOpKit'

export const CHECK_DONE = new Set([287, 452, 453, 542, 696, 697, 698])

export const unysCheckOps: Family = (c, x) => {
  if (!CHECK_DONE.has(c.id)) return null
  const a = c.args
  const ask = (at: number, ...args: number[]): IrInstr => ['u_ask', unysVar(a[at]), ...args]
  switch (c.id) {
    case 452: x.push(ask(0, ASK.dexDone, val(a[1]))); break // [résultat, sorte]
    case 453: x.push(...[0, 1, 2].map((i) => ask(i + 1, ASK.dexEval, val(a[0]), i))); break // [sorte, phrase, compte, son]
    case 542: x.push(ask(0, ASK.fishing)); break
    case 696: x.push(['u_ask', 0xf000, ASK.steps, STEPS.start]); break
    case 697: x.push(['u_ask', 0xf000, ASK.steps, STEPS.end]); break
    case 698: x.push(ask(0, ASK.steps, STEPS.get)); break
    case 287: { // [Badge, compte] : les noms vont dans les six premiers emplacements de texte
      x.push(...[0, 1, 2, 3, 4, 5].map((i): IrInstr => ['u_gymname', i, val(a[0])]), ask(1, ASK.gymTeam, val(a[0])))
      break
    }
  }
  return 'next'
}
