// Ascenseurs de HeartGold : le script demande à quel étage se trouve la sortie actuelle. Les étages d'une cage sont
// les cartes où son script peut mener, dans l'ordre ; le sous-sol, qui appartient à un autre bâtiment, vient en premier.
import { sinnohZone } from '../../../shared/sinnoh'
import type { IrInstr, ScriptIR } from '../../../shared/scriptIr'

const building = (name: string): string => name.slice(0, -2)

export function liftFloors(scripts: ScriptIR['scripts'], zones: { id: number; name: string }[]): ScriptIR['scripts'] {
  const lists = Object.entries(scripts)
  const stops = [...new Set(lists.flatMap(([, list]) => list.filter((i) => i[0] === 'setdynamicwarp').map((i) => sinnohZone(i[1] as number, i[2] as number))))]
  if (!stops.length) return scripts
  const names = new Map(zones.map((z) => [z.id, building(z.name)]))
  const count = (id: number): number => stops.filter((s) => names.get(s) === names.get(id)).length
  const most = Math.max(...stops.map(count))
  const floors = stops.sort((a, b) => Number(count(a) === most) - Number(count(b) === most) || a - b)
  return Object.fromEntries(lists.map(([k, list]) => [k, list.map((i): IrInstr => (i[0] === 'dsfloorsabove' ? ['joliftfloor', i[1], ...floors] : i))]))
}
