// Combats fixes de HeartGold : le script de chargement de la carte est rejoué juste après le combat, comme au retour
// sur la carte dans le jeu (la créature vaincue disparaît, un personnage arrive).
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
