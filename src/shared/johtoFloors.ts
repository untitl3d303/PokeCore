// Arène de Mauville : une salle basse et une passerelle, reliées par le seul plateau. La carte 2D n'ayant qu'une
// couche, c'est le niveau de chaque case qui dit où l'on peut passer.
export interface JohtoFloors {
  width: number
  up: string // une lettre par case : « 1 » = passerelle
  plate: { x: number; y: number; w: number; h: number } // sol mobile : au niveau où est le plateau
}

type Cell = { x: number; y: number }

const onPlate = ({ plate: p }: JohtoFloors, { x, y }: Cell): boolean => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h
const level = (f: JohtoFloors, plateUp: boolean, c: Cell): boolean => (onPlate(f, c) ? plateUp : f.up[c.y * f.width + c.x] === '1')

/** Case de la passerelle ? (le carré du plateau n'en est pas) */
export const onUpperFloor = (f: JohtoFloors, c: Cell): boolean => f.up[c.y * f.width + c.x] === '1'

/** La case que le jeu déclenche : le milieu du plateau. */
export const plateCenter = ({ plate: p }: JohtoFloors): Cell => ({ x: p.x + (p.w >> 1), y: p.y + (p.h >> 1) })

/**
 * Pas refusé (les deux cases ne sont pas au même niveau) ? `taken` : quelqu'un occupe la commande du plateau ; on
 * laisse alors redescendre, sinon une partie restée en haut n'en sortirait plus.
 */
export function floorStepBlocked(f: JohtoFloors, plateUp: boolean, from: Cell, to: Cell, taken = false): boolean {
  const a = level(f, plateUp, from)
  const b = level(f, plateUp, to)
  return a !== b && !(taken && a)
}

/** Plateau à l'arrivée sur la carte : d'après la case ; sur le plateau, gardé sauf si l'on entre par la porte. */
export function plateOnArrival(f: JohtoFloors, at: Cell, kept: boolean, entered: boolean): boolean {
  if (onPlate(f, at)) return kept && !entered
  return f.up[at.y * f.width + at.x] === '1'
}

/** Relief affiché : la passerelle est dessinée à la hauteur de la fosse, les personnages aussi. */
export function flattenUpper(lift: number[], f: JohtoFloors): number[] {
  const c = plateCenter(f)
  const pit = lift[c.y * f.width + c.x]
  const high = new Set(lift.filter((_, i) => f.up[i] === '1')) // les cases sans sol de la salle ont la même hauteur
  return lift.map((v) => (high.has(v) ? pit : v))
}
