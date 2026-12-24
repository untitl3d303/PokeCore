// Étage de la Pyramide de Combat : assemblage de 16 plans de 8 x 8 cases, place des dresseurs, des objets au sol, de l'entrée et de la sortie.
// Même suite de calculs que le jeu (graines rangées dans l'état du défi : le même étage revient après une pause). Pur, sans ROM : les tables
// viennent de PyramidTables.
import {
  FLOOR_SIDE, NUM_SQUARES, SQUARE_SIDE, type PyramidTables, type SquareObject
} from './frontierPyramid'

const POS_UNIFORM = 0
const POS_IN_NEAR_ENTRANCE = 1
const POS_IN_NEAR_EXIT = 2
const POS_NEAR_ENTRANCE = 3
const POS_NEAR_EXIT = 4

export interface FloorObject {
  localId: number // 1 à n : dresseurs d'abord, puis objets
  x: number
  y: number
  trainer: boolean
  src: SquareObject
}
export interface PyramidFloor {
  template: number
  offsets: number[] // plan utilisé pour chacune des 16 places
  entranceSq: number
  exitSq: number
  blocks: number[] // 32 x 32 blocs bruts de la ROM
  entrance: { x: number; y: number }
  exit: { x: number; y: number } | null
  objects: FloorObject[]
  trainers: number
  items: number
}

const bit = (n: number): number => 1 << n

export function floorTemplateId(t: PyramidTables, randoms: number[], floor: number): number {
  const rand = randoms[3] % 100
  for (let i = t.starts[floor] ?? 0; i < t.options.length; i++) if (rand < t.options[i][0]) return t.options[i][1]
  return 0
}

export function layoutOffsets(t: PyramidTables, randoms: number[], template: number): number[] {
  let rand = randoms[0] | (randoms[1] << 16) // int de 32 bits signé, comme le jeu
  const out: number[] = []
  for (let i = 0; i < NUM_SQUARES; i++) {
    out.push(t.templates[template].offsets[rand & 7])
    rand >>= 3
    if (i === 7) {
      rand = randoms[2] | (randoms[3] << 16)
      rand >>= 8
    }
  }
  return out
}

export function entranceExit(randoms: number[]): { entrance: number; exit: number } {
  let entrance = randoms[3] % NUM_SQUARES
  let exit = randoms[0] % NUM_SQUARES
  if (entrance === exit) {
    entrance = (randoms[3] + 1) % NUM_SQUARES
    exit = (randoms[0] + NUM_SQUARES - 1) % NUM_SQUARES
  }
  return { entrance, exit }
}

// Plans voisins d'un plan (haut, gauche, droite, bas), au plus 4
export function borders(sq: number): number[] {
  const x = sq % 4
  const y = Math.floor(sq / 4)
  return [y > 0 ? sq - 4 : -1, x > 0 ? sq - 1 : -1, x < 3 ? sq + 1 : -1, y < 3 ? sq + 4 : -1].filter((n) => n >= 0).sort((a, b) => a - b)
}

class Placer {
  objects: FloorObject[] = []
  constructor(private t: PyramidTables, private randoms: number[], private offsets: number[], private template: number) {}
  // TrySetPyramidObjectEventPositionInSquare : vrai = rien posé dans ce plan
  inSquare(trainer: boolean, sq: number, id: number): boolean {
    const rev = (this.randoms[0] & 1) !== 0
    for (let k = 0; k < 64; k++) {
      const y = rev ? 7 - Math.floor(k / 8) : Math.floor(k / 8)
      const x = rev ? 7 - (k % 8) : k % 8
      if (!this.atCoords(trainer, x, y, sq, id)) return false
    }
    return true
  }
  private atCoords(trainer: boolean, x: number, y: number, sq: number, id: number): boolean {
    const plan = this.t.squares[this.offsets[sq]]
    for (const o of plan.objects) {
      if (o.x !== x || o.y !== y || o.trainer !== trainer) continue
      const ax = x + (sq % 4) * SQUARE_SIDE
      const ay = y + Math.floor(sq / 4) * SQUARE_SIDE
      // le jeu compare avec les `id` premières places du tableau : une place restée vide vaut (0, 0)
      const earlier = this.objects.filter((p) => p.localId - 1 < id)
      if (earlier.some((p) => p.x === ax && p.y === ay) || (ax === 0 && ay === 0 && earlier.length < id)) continue
      this.objects.push({ localId: id + 1, x: ax, y: ay, trainer, src: o })
      return false
    }
    return true
  }
  count(trainer: boolean): { n: number; start: number } {
    const tp = this.t.templates[this.template]
    return trainer ? { n: tp.trainers, start: 0 } : { n: tp.items, start: tp.trainers }
  }
  uniform(trainer: boolean): void {
    const { n, start } = this.count(trainer)
    const base = this.randoms[2] % NUM_SQUARES
    let sq = base
    let bits = 0
    for (let i = 0; i < n; i++) {
      for (let guard = 0; guard < 400; guard++) {
        do {
          if (bits & 1) {
            if (!(bit(sq) & this.randoms[3])) bits |= 2
          } else if (bit(sq) & this.randoms[3]) bits |= 2
          if (++sq >= NUM_SQUARES) sq = 0
          if (sq === base) {
            if (bits & 1) bits |= 6
            else bits |= 1
          }
        } while (!(bits & 2))
        if ((bits & 4) || !this.inSquare(trainer, sq, start + i)) break
      }
      bits &= 1
    }
  }
  // SetPyramidObjectPositionsInAndNearSquare / NearSquare : vrai = trop peu posés, le reste est réparti partout
  nearSquare(trainer: boolean, sq: number, inside: boolean): boolean {
    const { n, start } = this.count(trainer)
    const ring = borders(sq)
    let bi = 0
    let r7 = 0
    let placed = 0
    for (let i = 0; i < n; i++) {
      if (inside) {
        if (r7 === 0) {
          if (this.inSquare(trainer, sq, start + i)) r7 = 1
          else placed++
        }
        if (r7 & 1) {
          if (this.inSquare(trainer, ring[bi], start + i)) {
            do {
              bi++
              if (ring[bi] === undefined || bi >= 4) bi = 0
              r7 += 2
            } while (r7 >> 1 !== 4 && this.inSquare(trainer, ring[bi], start + i))
            placed++
          } else {
            bi++
            if (ring[bi] === undefined || bi >= 4) bi = 0
            placed++
          }
        }
        if (r7 >> 1 === 4) break
        r7 &= 1
      } else {
        if (this.inSquare(trainer, ring[bi], start + i)) {
          do {
            bi++
            if (ring[bi] === undefined || bi >= 4) bi = 0
            r7++
          } while (r7 !== 4 && this.inSquare(trainer, ring[bi], start + i))
          placed++
        } else {
          bi++
          if (ring[bi] === undefined || bi >= 4) bi = 0
          placed++
        }
        if (r7 === 4) break
      }
    }
    return Math.floor(n / 2) > placed
  }
}

export function buildFloor(t: PyramidTables, randoms: number[], floor: number): PyramidFloor {
  const template = floorTemplateId(t, randoms, floor)
  const offsets = layoutOffsets(t, randoms, template)
  const { entrance: entranceSq, exit: exitSq } = entranceExit(randoms)
  const side = FLOOR_SIDE
  const blocks = new Array<number>(side * side).fill(0)
  let entrance = { x: 0, y: 0 }
  let exit: { x: number; y: number } | null = null
  const exitId = t.exitBlock
  for (let i = 0; i < NUM_SQUARES; i++) {
    const plan = t.squares[offsets[i]]
    for (let y = 0; y < SQUARE_SIDE; y++) {
      for (let x = 0; x < SQUARE_SIDE; x++) {
        const raw = plan.blocks[y * SQUARE_SIDE + x]
        const ax = (i % 4) * SQUARE_SIDE + x
        const ay = Math.floor(i / 4) * SQUARE_SIDE + y
        let out = raw
        if ((raw & 0x3ff) === exitId) {
          if (i !== exitSq) {
            if (i === entranceSq) entrance = { x: ax, y: ay }
            out = (raw & 0xfc00) | t.floorBlock // hauteur et collision gardées, bloc remplacé par le sol
          } else if (!exit) exit = { x: ax, y: ay }
        }
        blocks[ay * side + ax] = out
      }
    }
  }
  const tp = t.templates[template]
  const placer = new Placer(t, randoms, offsets, template)
  for (const trainer of [true, false]) {
    const kind = trainer ? tp.trainerPos : tp.itemPos
    if (kind === POS_UNIFORM) placer.uniform(trainer)
    else if (kind === POS_IN_NEAR_ENTRANCE && placer.nearSquare(trainer, entranceSq, true)) placer.uniform(trainer)
    else if (kind === POS_IN_NEAR_EXIT && placer.nearSquare(trainer, exitSq, true)) placer.uniform(trainer)
    else if (kind === POS_NEAR_ENTRANCE && placer.nearSquare(trainer, entranceSq, false)) placer.uniform(trainer)
    else if (kind === POS_NEAR_EXIT && placer.nearSquare(trainer, exitSq, false)) placer.uniform(trainer)
  }
  const objects = placer.objects.sort((a, b) => a.localId - b.localId)
  return { template, offsets, entranceSq, exitSq, blocks, entrance, exit, objects, trainers: tp.trainers, items: tp.items }
}

// Chemin libre de l'entrée à la sortie (cases sans collision, 4 directions), sans compter les personnages
export function hasPath(f: PyramidFloor): boolean {
  if (!f.exit) return false
  const side = FLOOR_SIDE
  const seen = new Uint8Array(side * side)
  const todo: number[] = [f.entrance.y * side + f.entrance.x]
  seen[todo[0]] = 1
  while (todo.length) {
    const c: number = todo.pop()!
    if (c === f.exit.y * side + f.exit.x) return true
    const x: number = c % side
    const y = Math.floor(c / side)
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const nx: number = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= side || ny >= side) continue
      const n = ny * side + nx
      if (seen[n] || ((f.blocks[n] >> 10) & 3) !== 0) continue
      seen[n] = 1
      todo.push(n)
    }
  }
  return false
}
