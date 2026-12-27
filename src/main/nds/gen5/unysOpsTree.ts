// Arbre Creux (module de lieu 9 : 1000 à 1031) -> « u_tree » (shared/unysRunTree), avec les cases d'arrivée de chaque
// genre de salle. Portes, ascenseur en 3D et machine ne sont pas animés.
import { unysVar } from '../../../shared/unysFlags'
import type { IrInstr } from '../../../shared/scriptIr'
import { isVar, val, type Family, type Flow, type OpContext } from './unysOpKit'
import type { TreeData } from './unysTreeData'

export const TREE_PLUGIN = 9
export const TREE_LANDING = 7 // zone, origine x et y, groupe, carte, x, y
/** Scripts communs du lieu : lancés par les salles, réservés ou posés sur les dresseurs. */
export const TREE_SCRIPTS = Array.from({ length: 13 }, (_, i) => 10742 + i)
export const TREE_RESERVED = [10742, 10743, 10747, 10748, 10749, 10750, 10751, 10752]
export const [TREE_CLASH, TREE_TALK] = [10744, 10745]
/** Zones de l'arbre : salles et hall. */
export const TREE_ZONES = [478, 480, 482, 485, 487, 492]

const SILENT = new Set([688, 722, 1000, 1016, 1025]) // murs posés avec la carte ; clé du Lien, écran, porte et machine
const CITY_PROGRESS = 721 // secteurs de l'arbre ouverts : la Forêt Blanche en dépend (habitants, étals)
const EYES = new Set([128, 129])
/** Sorties (rang du paramètre qui est une variable) ; les autres paramètres sont des valeurs. */
const OUT: Record<number, number> = { 127: 1, 130: 1, 721: 0, 1004: 0, 1006: 0, 1008: 0, 1010: 0, 1011: 1, 1012: 0, 1013: 0, 1014: 1, 1017: 0, 1018: 1, 1020: 0, 1022: 1, 1023: 0, 1024: 2, 1026: 1, 1027: 1, 1028: 0, 1029: 0 }
const WARPS = new Set([1001, 1005, 1030])
const OTHERS = new Set([1003, 1007, 1009, 1015, 1019, 1021, 1031])

/** Cases : 5 genres de salle × 4 sens, puis le départ d'étage et les deux portes du hall. */
function landings(x: OpContext, data: TreeData): number[] {
  const spot = (kind: number, p: { x: number; z: number }): number[] => {
    const to = x.place(data.zones[kind], p.x, p.z)
    return to ? [data.zones[kind], to.ox, to.oy, to.group, to.index, to.x, to.y] : [0, 0, 0, 0, 0, 0, 0]
  }
  return [
    ...[0, 1, 2, 3, 4].flatMap((kind) => data.entry[kind].flatMap((p) => spot(kind, p))),
    ...spot(0, data.floorPos),
    ...data.arrivals.flatMap((p) => spot(5, p))
  ]
}

export const unysTreeOps: Family = (c, x): Flow | null => {
  if (x.plugin !== TREE_PLUGIN && c.id !== CITY_PROGRESS) return null
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const a = c.args
  // Dresseur au sommet d'un secteur : une défaite ramène au hall, pas au Centre
  if (c.id === 133) return push(['u_battle', val(a[0]), val(a[1]), 1])
  if (EYES.has(c.id) || SILENT.has(c.id)) return 'next'
  if (OUT[c.id] === undefined && !WARPS.has(c.id) && !OTHERS.has(c.id)) return null
  const args = a.map((v, i) => (i === OUT[c.id] && isVar(v) ? unysVar(v) : val(v)))
  if (!WARPS.has(c.id)) return push(['u_tree', c.id, ...args])
  const data = x.city.tree()
  return data ? push(['u_tree', c.id, args[0] ?? 0, ...landings(x, data)]) : 'stop'
}
