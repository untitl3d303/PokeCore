// Arbre Creux Blanc : ce qui se tire d'une graine (labyrinthe de chaque étage, salles, dresseurs, cible, gain), et les
// variables de la partie qui gardent la descente. Les tables viennent de la ROM (main/nds/gen5/unysTreeData).
import type { TreeData, TreeRoom } from '../main/nds/gen5/unysTreeData'

export const UNYS_TREE = 'unystree'
/** Demandes des scripts à la partie : [demande, ...variables de la descente, ...paramètres]. */
export const TREE_ASK = { kind: 0, trainer: 1, cls: 2, target: 3, goalFloor: 4, roomPeople: 5, count: 6, below: 7, special: 8, line: 9, earned: 10, take: 11, money: 12, seed: 13, info: 14, speaker: 15, won: 16 } as const
/** Nos variables (0x7b00 à 0x7b1f), gardées dans la partie. */
export const TREE = {
  seedLo: 0x7b00, seedHi: 0x7b01, floor: 0x7b02, room: 0x7b03, inChallenge: 0x7b04,
  fighting: 0x7b05, // 1 + place du dresseur en cours de combat
  progress: 0x7b06, // secteur le plus loin ouvert
  flagsLo: 0x7b07, flagsHi: 0x7b08, // dresseurs à part déjà venus en aide
  moneyLo: 0x7b09, moneyHi: 0x7b0a, // argent au départ
  beaten: 0x7b10 // deux variables par étage
} as const
export const TREE_VARS = 32
export const treeKeep = (vars: Record<number, number>): number[] => Array.from({ length: TREE_VARS }, (_, i) => [TREE.seedLo + i, vars[TREE.seedLo + i] ?? 0]).flat()
export const treeState = (vars: Record<number, number>): number[] => Array.from({ length: TREE_VARS }, (_, i) => vars[TREE.seedLo + i] ?? 0)
export const treeVars = (state: number[]): Record<number, number> => Object.fromEntries(state.map((v, i) => [TREE.seedLo + i, v]))

export const beatenBit = (vars: Record<number, number>, floor: number, slot: number): boolean => (((vars[TREE.beaten + floor * 2 + (slot >> 4)] ?? 0) >> (slot & 15)) & 1) === 1
export const beatenCount = (vars: Record<number, number>): number => {
  let n = 0
  for (let i = 0; i < 10; i++) for (let v = vars[TREE.beaten + i] ?? 0; v; v >>= 1) n += v & 1
  return n
}

export const firstFloor = (data: TreeData, area: number): number => data.floorCounts.slice(0, area).reduce((a, n) => a + n, 0)
export function areaOf(data: TreeData, floor: number): number {
  for (let a = 1; a < data.floorCounts.length; a++) if (firstFloor(data, a) > floor) return a - 1
  return data.floorCounts.length - 1
}

export const [START, GOAL, ORDINARY, NO_TYPE] = [0, 1, 4, 19]
const [NORTH, SOUTH, EAST, WEST] = [0, 1, 2, 3]
const [FLOOR_MAX, SLOTS, ROOMS, GRID] = [5, 32, 16, 4]
const NONE = 0xffff
const SPECIAL = 650 // dresseurs à part de la version blanche : 650-654, puis 655-659
const SPECIALS = 5

/** Générateur du jeu : 64 bits, on lit les 32 bits de tête. */
export function treeRandom(seed: number): (max: number) => number {
  let x = BigInt(seed >>> 0)
  return (max) => {
    x = (0x5d588b656c078965n * x + 0x269ec3n) & 0xffffffffffffffffn
    const hi = x >> 32n
    return Number(max ? (hi * BigInt(max)) >> 32n : hi)
  }
}
type Rand = ReturnType<typeof treeRandom>

function shuffle<T>(list: T[], count: number, rand: Rand): void {
  for (let i = 0; i < count; i++) {
    const j = rand(count)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
}

export interface Dungeon {
  floors: TreeRoom[][] // [étage][salle x + y * 4]
  trainers: number[][] // [étage][place]
  specials: number[]
  specialRoom: number[]
  target: { floor: number; room: number; slot: number }
  reward: { item: number; count: number }
  battleSeeds: number[][]
}

export const people = (data: TreeData, type: number): number => (type === NO_TYPE ? 0 : data.templates[type].npcs.length)
/** Place du `k`e dresseur d'une salle : ceux des salles d'avant passent d'abord. */
export const slotOf = (data: TreeData, floor: TreeRoom[], room: number, k: number): number => floor.slice(0, room).reduce((s, r) => s + people(data, r.type), 0) + k

/** Creuse les passages de chaque étage (retour arrière, puis un passage de plus par salle) et pose les salles. */
function layout(data: TreeData, area: number, seed: number): TreeRoom[][] {
  const [w, h] = data.sizes[area]
  const floorCount = data.floorCounts[area]
  const floors: TreeRoom[][] = Array.from({ length: FLOOR_MAX }, () => Array.from({ length: ROOMS }, (_, i) => ({ type: NO_TYPE, kind: i ? ORDINARY : START, open: [0, 0, 0, 0] })))
  const rand = treeRandom(seed)
  const goalFloor = rand(floorCount)
  const at = (x: number, y: number): number => x + y * GRID
  const goals: number[] = []
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) if (floors[goalFloor][at(x, y)].kind !== START) goals.push(at(x, y))
  const goal = goals[rand(goals.length)]
  floors[goalFloor][goal] = { type: NO_TYPE, kind: GOAL, open: [0, 0, 0, 0] }
  const [gx, gy] = [goal % GRID, Math.floor(goal / GRID)]

  for (let f = 0; f < floorCount; f++) {
    const rooms = floors[f]
    let cur = [0, 0]
    let stack: number[][] = []
    const dig = (dir: number): void => {
      const [x, y] = cur
      const [nx, ny, back] = dir === NORTH ? [x, y - 1, SOUTH] : dir === SOUTH ? [x, y + 1, NORTH] : dir === WEST ? [x - 1, y, EAST] : [x + 1, y, WEST]
      rooms[at(x, y)].open[dir] = 1
      stack.push(cur)
      cur = [nx, ny]
      rooms[at(nx, ny)].open[back] = 1
    }
    const free = (x: number, y: number): boolean => !rooms[at(x, y)].open.some((v) => v === 1)
    const directions = (x: number, y: number, visited: boolean): number[] => {
      const out: number[] = []
      const take = (dir: number, nx: number, ny: number): void => void ((visited || free(nx, ny)) && out.push(dir))
      if (x + 1 < w && rooms[at(x + 1, y)].kind !== GOAL) take(EAST, x + 1, y)
      if (x - 1 >= 0 && rooms[at(x - 1, y)].kind !== GOAL) take(WEST, x - 1, y)
      if (y + 1 < h && rooms[at(x, y + 1)].kind !== GOAL && rooms[at(x, y + 1)].kind !== START) take(SOUTH, x, y + 1)
      if (rooms[at(x, y)].kind !== START && y - 1 >= 0 && rooms[at(x, y - 1)].kind !== GOAL) take(NORTH, x, y - 1)
      return out
    }
    for (let i = 0; i < 100; i++) {
      const dirs = directions(cur[0], cur[1], false)
      if (dirs.length) dig(dirs[rand(dirs.length) & 0xff])
      else {
        cur = stack.pop() ?? cur
        let all = true
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rooms[at(x, y)].kind !== GOAL && free(x, y)) all = false
        if (all) break
      }
    }
    if (f === goalFloor) {
      cur = [gx, gy]
      dig(SOUTH)
    }
    stack = []
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const kind = rooms[at(x, y)].kind
        if (kind === START || kind === GOAL) continue
        const dirs = directions(x, y, true)
        cur = [x, y]
        dig(dirs[rand(dirs.length) & 0xff])
      }
  }

  for (let f = 0; f < floorCount; f++) {
    const counts = data.counts[area][f]
    const types = counts.flatMap((n, t) => Array<number>(n).fill(t))
    const total = types.length
    while (types.length < ROOMS) types.push(NO_TYPE)
    shuffle(types, total, rand)
    let placed = 0
    floors[f].forEach((room, j) => {
      const [x, y] = [j % GRID, Math.floor(j / GRID)]
      if (room.kind !== ORDINARY || x >= w || y >= h) return
      if (f === goalFloor && gx === x && gy + 1 === y) { // la salle sous l'arrivée : une salle habitée ordinaire
        const under = data.templates.flatMap((t, i) => (counts[i] && t.kind === ORDINARY ? [i] : []))
        const type = under[rand(under.length)]
        Object.assign(room, { type, kind: data.templates[type].kind })
        return
      }
      const type = types[placed++]
      if (type !== NO_TYPE) Object.assign(room, { type, kind: data.templates[type].kind })
    })
  }
  return floors
}

/** Dresseurs de chaque étage, cible, dresseurs à part. */
function crowd(data: TreeData, area: number, seed: number, floors: TreeRoom[][]): Pick<Dungeon, 'trainers' | 'specials' | 'specialRoom' | 'target'> {
  const floorCount = data.floorCounts[area]
  const rand = treeRandom(seed)
  const trainers: number[][] = []
  const specialRoom = Array<number>(FLOOR_MAX).fill(ROOMS)
  const placed: number[] = []
  const candidates = data.trainers.flatMap((t, i) => (area >= t.min && area <= t.max && (t.version === 22 || !t.version) ? [i] : []))
  for (let f = 0; f < floorCount; f++) {
    const list: number[] = []
    data.shares[area].forEach((share, cls) => {
      if (!share) return
      const group = candidates.filter((t) => data.trainers[t].cls === cls)
      shuffle(group, group.length, rand)
      list.push(...group.slice(0, share))
    })
    shuffle(list, list.length, rand)
    trainers.push(Array.from({ length: SLOTS }, (_, i) => list[i] ?? NONE))
  }
  while (trainers.length < FLOOR_MAX) trainers.push(Array<number>(SLOTS).fill(NONE))

  const floor = rand(floorCount)
  const goals: { slot: number; room: number }[] = []
  let goal = -1
  floors[floor].forEach((r, room) => {
    if (r.kind === GOAL) goal = room
    else if (r.kind === ORDINARY && (goal === -1 || goal !== room - GRID))
      for (let k = people(data, r.type) - 1; k >= 0; k--) goals.push({ slot: slotOf(data, floors[floor], room, k), room })
  })
  const target = { floor, ...goals[rand(goals.length)] }

  const specials = Array.from({ length: SPECIALS }, (_, i) => SPECIAL + (area < SPECIALS ? 0 : SPECIALS) + i)
  shuffle(specials, SPECIALS, rand)
  for (let f = 0; f < floorCount; f++) {
    const rooms = floors[f].flatMap((r, i) => ((f !== floor || i !== target.room) && people(data, r.type) ? [i] : []))
    if (!rooms.length) break
    const special = specials[placed.length]
    const put = (slot: number, room: number): void => {
      trainers[f][slot] = special
      placed.push(special)
      specialRoom[f] = room
    }
    if (f !== floor) { // le dresseur de la cible, s'il est ici, laisse sa place
      const total = floors[f].reduce((s, r) => s + people(data, r.type), 0)
      const slot = trainers[f].indexOf(trainers[floor][target.slot])
      if (slot >= 0 && slot < total) {
        let sum = 0
        put(slot, floors[f].findIndex((r) => slot < (sum += people(data, r.type))))
        continue
      }
    }
    const pick = rand(rooms.length)
    const k = rand(people(data, floors[f][rooms[pick]].type))
    put(slotOf(data, floors[f], rooms[pick], k), rooms[pick])
  }
  return { trainers, specials: placed, specialRoom, target }
}

/** Les premières descentes des deux premiers secteurs sont toujours les mêmes. */
export const isFixed = (area: number, progress: number): boolean => progress < 2 && progress <= area

export function buildDungeon(data: TreeData, seed: number, area: number, progress: number): Dungeon {
  const master = treeRandom(seed)
  const [trainerSeed, layoutSeed, rewardSeed] = [master(0), master(0), master(0)]
  const battleSeeds = Array.from({ length: FLOOR_MAX }, () => Array.from({ length: SLOTS }, () => master(0) & 0xffff))
  const { items, weights, count } = data.rewards[area]
  const roll = treeRandom(rewardSeed)(100) + 1
  let total = 0
  const item = items[weights.findIndex((w) => (total += w) >= roll)] ?? items[items.length - 1]
  const reward = { item, count }
  if (isFixed(area, progress)) {
    const fixed = data.fixed[progress]
    const empty = (): TreeRoom => ({ type: NO_TYPE, kind: ORDINARY, open: [0, 0, 0, 0] })
    const floors = Array.from({ length: FLOOR_MAX }, (_, f) => (f ? Array.from({ length: ROOMS }, empty) : fixed.rooms))
    const trainers = floors.map((_, f) => (f ? Array<number>(SLOTS).fill(NONE) : fixed.trainers))
    const specialRoom = Array<number>(FLOOR_MAX).fill(0)
    fixed.rooms.forEach((r, i) => {
      for (let k = 0; k < people(data, r.type); k++) if (fixed.trainers[slotOf(data, fixed.rooms, i, k)] >= data.trainers.length) specialRoom[0] = i
    })
    return { floors, trainers, specials: fixed.specials, specialRoom, target: { floor: 0, room: fixed.room, slot: fixed.slot }, reward, battleSeeds }
  }
  const floors = layout(data, area, layoutSeed)
  return { floors, ...crowd(data, area, trainerSeed, floors), reward, battleSeeds }
}

/** La descente en cours, d'après les variables. */
export function currentTree(data: TreeData, vars: Record<number, number>): { dungeon: Dungeon; area: number; floor: number; room: number } {
  const floor = vars[TREE.floor] ?? 0
  const area = areaOf(data, floor)
  const seed = (vars[TREE.seedLo] ?? 0) + (vars[TREE.seedHi] ?? 0) * 0x10000
  return { dungeon: buildDungeon(data, seed, area, vars[TREE.progress] ?? 0), area, floor: floor - firstFloor(data, area), room: vars[TREE.room] ?? 0 }
}

/** L'arrivée d'un étage est juste au nord : la salle d'en dessous. */
export const belowGoal = (floor: TreeRoom[], room: number): boolean => room >= GRID && floor[room - GRID].kind === GOAL
export const nextRoom = (room: number, dir: number): number => {
  const to = room + [-GRID, GRID, -1, 1][dir]
  return to < 0 || to >= ROOMS ? room : to
}
