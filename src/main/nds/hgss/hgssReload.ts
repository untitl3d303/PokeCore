// Combats lancés par un script (créatures fixes, championne d'Unionpolis) : le script de chargement de la carte est rejoué juste après le combat, comme au retour
// sur la carte dans le jeu (la créature vaincue disparaît, un personnage arrive, les plots d'une arène s'enlèvent).
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'

type Scripts = ScriptIR['scripts']

const COPY = 0x40000000 // la copie du script de chargement finit par un retour, pas par la fin de tout
const JUMP: Record<string, number> = { goto: 1, call: 1, goto_if: 2, call_if: 2 } // rang de la cible

/** Copie les blocs atteints depuis `load` ; ses « fin » deviennent des « retour ». */
function copyOf(scripts: Scripts, load: number): { entry: number; scripts: Scripts } {
  const out: Scripts = {}
  const todo = [load]
  while (todo.length) {
    const ptr = todo.pop()!
    const key = String(ptr + COPY - ROM_BASE)
    if (out[key]) continue
    out[key] = (scripts[String(ptr - ROM_BASE)] ?? []).map((i): IrInstr => {
      if (i[0] === 'end') return ['return']
      const at = JUMP[i[0] as string]
      if (!at) return i
      todo.push(i[at] as number)
      return i.map((v, n) => (n === at ? (v as number) + COPY : v)) as IrInstr
    })
  }
  return { entry: load + COPY, scripts: out }
}

export function reloadAfterFight(scripts: Scripts, load: number | undefined): Scripts {
  if (!load || !Object.values(scripts).some((list) => list.some((i) => i[0] === 'jowild'))) return scripts
  const copy = copyOf(scripts, load)
  const patched = Object.fromEntries(Object.entries(scripts).map(([k, list]) => [k, list.flatMap((i): IrInstr[] => (i[0] === 'jowild' ? [i, ['call', copy.entry]] : [i]))]))
  return { ...patched, ...copy.scripts }
}

/**
 * Platine : le script de chargement attend un drapeau local, levé juste avant le combat et baissé juste après. Rejoué
 * seulement après ces combats-là : les autres cartes font tout au script du combat. Une défaite rabaisse le drapeau
 * (`dsengaged`), sinon la carte croirait la créature vaincue à la visite suivante. `replay` faux : rejoué ailleurs.
 */
export function reloadAfterFlaggedFight(scripts: Scripts, load: number | undefined, replay = true): Scripts {
  if (!load) return scripts
  const guards = new Set((scripts[String(load - ROM_BASE)] ?? []).filter((i) => i[0] === 'checkflag').map((i) => i[1] as number))
  if (!guards.size) return scripts
  const copy = copyOf(scripts, load)
  let found = false
  const patched = Object.fromEntries(Object.entries(scripts).map(([k, list]) => {
    let raised = 0
    return [k, list.flatMap((i): IrInstr[] => {
      if (i[0] === 'setflag' && guards.has(i[1] as number)) raised = i[1] as number
      else if (i[0] === 'clearflag' && i[1] === raised) raised = 0
      if (!raised || (i[0] !== 'dsbattle' && i[0] !== 'dswild')) return [i]
      found = true
      return [['dsengaged', raised], i, ...(replay ? [['call', copy.entry] as IrInstr] : [])]
    })]
  }))
  return found ? { ...patched, ...copy.scripts } : scripts
}
