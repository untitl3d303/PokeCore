// Arbre Creux : les murs qui ferment un passage. Ce sont des objets du décor de la ROM, placés à leurs coordonnées de
// carte ; on les dessine comme des habitants fixes.
import type { SpriteSheet } from '@shared/maps'
import { unysLook } from '@shared/unysLooks'
import type { NdsRom } from '../ndsRom'
import { readGen5Areas } from './gen5Areas'
import { readGen5PropSet } from './gen5Props'
import { readGen5Zones } from './gen5Zones'
import { drawActorModel } from './unysModels'

const PROPS = [0x97, 0x9d, 0x9e, 0x9c] // haut, bas, droite, gauche (rang des passages)
const [CELL, HALF] = [16, 8]
const LIFT = 0.5
const WALL_LOOK = 30000

export interface TreeWall {
  look: number
  sheet: SpriteSheet
  x: number
  y: number
}

const cache = new WeakMap<NdsRom, (TreeWall | null)[]>()

function read(rom: NdsRom, zone: number): (TreeWall | null)[] {
  const area = readGen5Areas(rom)[readGen5Zones(rom)[zone].area]
  const set = readGen5PropSet(rom, area.props, area.outdoor)
  return PROPS.map((id, i) => {
    const info = set.find(id)
    if (!info) return null
    const model = set.model(info.index)
    const points = model.parts.flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, k) => [p.pos[k * 3], p.pos[k * 3 + 1], p.pos[k * 3 + 2]]))
    const middle = (axis: number): number => (Math.min(...points.map((p) => p[axis])) + Math.max(...points.map((p) => p[axis]))) / 2
    const [x, y] = [Math.floor(middle(0) / CELL), Math.floor(middle(2) / CELL)]
    const ox = -(x * CELL + HALF)
    const oz = -(y * CELL + HALF)
    const drop = Math.max(0, Math.ceil(Math.max(...points.map((p) => p[2] + oz - LIFT * p[1]))) - HALF)
    const sheet = drawActorModel(model, { x: ox, y: 0, z: oz - drop })
    return sheet && { look: unysLook(WALL_LOOK + i), sheet: { ...sheet, drop }, x, y }
  })
}

/** `closed` : passages murés, dans l'ordre haut, bas, droite, gauche. */
export function treeWalls(rom: NdsRom, zone: number, closed: boolean[]): TreeWall[] {
  let walls = cache.get(rom)
  if (!walls) cache.set(rom, (walls = read(rom, zone)))
  return walls.filter((w, i): w is TreeWall => !!w && closed[i])
}
