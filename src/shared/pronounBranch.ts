// Une question « garçon ou fille ? » des scripts : parle-t-elle du joueur (le pronom répond) ou du monde
// (maison, images, ami : l'apparence répond) ? Décidé par la forme des deux branches, sans adresse :
// « joueur » = mêmes instructions, et seuls diffèrent des messages de la même personne. Des drapeaux, variables,
// mouvements différents, ou deux personnages différents qui parlent = apparence.
import { ROM_BASE, type IrInstr, type ScriptIR } from './scriptIr'

export type GenderSite = 'player' | 'look'

const MESSAGES = new Set(['loadword', 'message', 'messageautoscroll', 'messageinstant', 'dsmsg'])
const MAX = 60
// instructions qui remplissent la variable de réponse : après elles, une comparaison parle d'autre chose
const WRITES = /^(yesnobox|multichoice|special|check|additem|removeitem|give|random|get|count|show)/
const writes = ([name, first]: IrInstr): boolean => WRITES.test(name) || (name === 'callstd' && ![2, 3, 4, 6].includes(first as number))

interface Step { at: string; op: IrInstr; text?: string }

/** Instructions jouées à partir de `list[pc]` si la question a répondu `value` dans la variable `asked`. */
function branch(ir: ScriptIR, list: IrInstr[], pc: number, asked: number, value: number): Step[] {
  const out: Step[] = []
  const ids = new Map<IrInstr[], string>()
  const stack: [IrInstr[], number][] = []
  let cmp: number | null = null
  let l: IrInstr[] | undefined = list
  const go = (to: number): void => {
    l = ir.scripts[String(to - ROM_BASE)]
    pc = 0
    if (l) ids.set(l, String(to))
  }
  const holds = (c: number): boolean => [cmp === 0, cmp === 1, cmp === 2, cmp! <= 1, cmp! >= 1, cmp !== 1][c]
  for (let n = 0; l && n < MAX * 3 && out.length < MAX; n++) {
    const op: IrInstr | undefined = l[pc++]
    if (!op) break
    const [name, ...a] = op
    if (name === 'compare_var_to_value') {
      // autre question (ou la même variable, remplie entre-temps) : la suite ne dépend plus de celle-ci
      if (a[0] !== asked || out.some((s) => writes(s.op))) break
      cmp = value < a[1] ? 0 : value === a[1] ? 1 : 2
    } else if (name === 'goto') go(a[0])
    else if (name === 'call') { stack.push([l, pc]); go(a[0]) }
    else if (name === 'goto_if' || name === 'call_if') {
      if (cmp === null) break
      if (!holds(a[0])) continue
      if (name === 'call_if') stack.push([l, pc])
      go(a[1])
    } else if (name === 'return') {
      const back = stack.pop()
      if (!back) break
      ;[l, pc] = back
    } else if (name === 'end') break
    else {
      const ptr = MESSAGES.has(name) ? a[a.length - 1] : undefined
      out.push({ at: `${ids.get(l) ?? 'root'}:${pc - 1}`, op, text: ptr === undefined ? undefined : ir.texts[String(ptr - ROM_BASE)] })
    }
  }
  return out
}

const speaker = (t: string): string => /^\s*([^\n:!?.…]{1,24}):/.exec(t)?.[1].trim() ?? ''

/** Deux versions d'une réplique qui ne changent que ce qui parle du joueur : même personne qui parle, et le joueur
 * nommé dans les deux ou dans aucune (sinon c'est un autre personnage, ou une autre maison). */
export const samePhrase = (a: string, b: string): boolean => speaker(a) === speaker(b) && a.includes('{PLAYER}') === b.includes('{PLAYER}')

export interface GenderBranches { site: GenderSite; differ: boolean } // differ : les deux branches ne sont pas pareilles

/** `pc` = instruction qui suit la question ; `asked` = variable qui reçoit la réponse. */
export function genderSite(ir: ScriptIR, list: IrInstr[], pc: number, asked: number): GenderBranches {
  let a = branch(ir, list, pc, asked, 0)
  let b = branch(ir, list, pc, asked, 1)
  // les deux branches se rejoignent : la suite est commune
  const inB = new Map(b.map((s, i) => [s.at, i]))
  const meet = a.findIndex((s) => inB.has(s.at))
  if (meet >= 0) {
    b = b.slice(0, inB.get(a[meet].at))
    a = a.slice(0, meet)
  }
  let texts = 0
  let world = a.length !== b.length
  for (let i = 0; !world && i < a.length; i++) {
    const [x, y] = [a[i], b[i]]
    if (x.op[0] !== y.op[0]) world = true
    else if (x.text !== undefined && y.text !== undefined) {
      if (x.text === y.text) continue
      if (samePhrase(x.text, y.text)) texts++
      else world = true
    } else if (x.op.join() !== y.op.join()) world = true
  }
  return { site: !world && texts > 0 ? 'player' : 'look', differ: world || texts > 0 }
}
