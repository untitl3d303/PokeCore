// Scripts d'Unys, nénuphars géants de la 8e arène : règle pure (raftPush) et instructions « u_raftreset », « u_raftplace » et « u_raft ».
// Une case est un nombre : x + z * 128. Sens : 0 haut, 1 bas, 2 gauche, 3 droite.
import type { Dir } from './movement'
import type { SinnohOp } from './sinnohRun/types'
import { unysState } from './unysState'

export const RAFT_COUNT = 11
export const RAFT_VARS = 0x7d90 // une par plateau, gardée : 1 + case de son centre (0 : jamais bougé)
export const RAFT_SHORTCUT = 0x7d9b // 1 : le trajet du raccourci a été fait
export const RAFT_DIR = 0x81a0 // variable du script : sens de la poussée
export const RAFT_SHORTCUT_RIDE = 3
export const RAFT_STEP = [-128, 128, -1, 1] // haut, bas, gauche, droite
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const PLAYER = 255
const GLIDE = 6 // ligne droite, sans obstacle
const FRAMES = 12 // images (60/s) par case

export interface Ride {
  spot: number
  dir: number
  length: number
}
export interface RaftTable {
  rides: Ride[]
  start: number[]
  shortcut: number[]
  ground: Set<number> // sol libre à deux cases d'un centre
}
export interface RaftState {
  at: number // joueur
  rafts: number[] // centre de chaque plateau
}
export interface RaftMove {
  raft: number
  to: number
  cells: number
}
export interface RaftPush extends RaftState {
  walk: number // case rejointe à pied avant le reste (le joueur y est déjà : sa propre case)
  ride?: { index: number; move: RaftMove; push?: RaftMove }
}

/** [nombre de trajets, {case, sens, longueur}..., départs, départs du raccourci, sol libre...] */
export const encodeRafts = (t: RaftTable): number[] => [t.rides.length, ...t.rides.flatMap((r) => [r.spot, r.dir, r.length]), ...t.start, ...t.shortcut, ...t.ground]

export function decodeRafts(a: number[]): RaftTable {
  const n = a[0]
  const after = 1 + n * 3
  return {
    rides: Array.from({ length: n }, (_, i) => ({ spot: a[1 + i * 3], dir: a[2 + i * 3], length: a[3 + i * 3] })),
    start: a.slice(after, after + RAFT_COUNT),
    shortcut: a.slice(after + RAFT_COUNT, after + 2 * RAFT_COUNT),
    ground: new Set(a.slice(after + 2 * RAFT_COUNT))
  }
}

/** Le trajet fait par le plateau posé deux cases devant sa case de départ ; null s'il n'y en a pas. */
export function raftStep(rafts: number[], ride: Ride): { rafts: number[]; move: RaftMove; push?: RaftMove } | null {
  const d = RAFT_STEP[ride.dir]
  const from = ride.spot + 2 * d
  const k = rafts.indexOf(from)
  if (k < 0) return null
  let i = 1
  while (i < ride.length && !rafts.includes(from + d * i)) i++
  const next = [...rafts]
  const move = { raft: k, to: from + d * (i - 3), cells: i - 3 }
  next[k] = move.to
  let push: RaftMove | undefined
  if (i < ride.length && ride.length - i !== 3) {
    const j = rafts.indexOf(from + d * i)
    push = { raft: j, to: from + d * (ride.length - 3), cells: ride.length - i - 3 }
    next[j] = push.to
  }
  return { rafts: next, move, push }
}

/** Ce que fait une poussée dans un sens, joueur en `at` : null si rien. */
export function raftPush(t: RaftTable, s: RaftState, dir: number): RaftPush | null {
  const d = RAFT_STEP[dir]
  const onRaft = s.rafts.includes(s.at)
  const spot = onRaft ? s.at + d : s.at // du centre, la case de trajet est sur le bras
  const index = t.rides.findIndex((r) => r.spot === spot && r.dir === dir)
  if (index >= 0) {
    const got = raftStep(s.rafts, t.rides[index])
    if (got) {
      const at = got.move.to
      return { at, rafts: got.rafts, walk: t.rides[index].spot + 2 * d, ride: { index, move: got.move, push: got.push } }
    }
  }
  if (!onRaft) return null
  for (const [n, free] of [[2, t.ground.has(s.at + 2 * d)], [3, s.rafts.includes(s.at + 3 * d)]] as const)
    if (free) return { at: s.at + n * d, rafts: s.rafts, walk: s.at + n * d }
  return null
}

/** Centre de chaque plateau dans la partie. */
export const raftsNow = (vars: Record<number, number>, t: RaftTable): number[] => {
  const home = vars[RAFT_SHORTCUT] ? t.shortcut : t.start
  return Array.from({ length: RAFT_COUNT }, (_, i) => (vars[RAFT_VARS + i] ? vars[RAFT_VARS + i] - 1 : home[i]))
}

export const unysRaftOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  if (op === 'u_raftreset') { // devant une porte (a : x, y...) : on vient d'entrer, les plateaux sont à leur départ
    const p = host.playerPos?.()
    if (p && a.some((x, i) => i % 2 === 0 && Math.abs(p.x - x) + Math.abs(p.y - a[i + 1]) <= 1)) for (let i = 0; i < RAFT_COUNT; i++) delete vars[RAFT_VARS + i]
    return true
  }
  if (op !== 'u_raftplace' && op !== 'u_raft') return null
  const [first, t] = [a[0], decodeRafts(a.slice(1))]
  const [ox, oz] = unysState(c).origin
  const xy = (cell: number): [number, number] => [(cell % 128) - ox, Math.floor(cell / 128) - oz]
  const rafts = raftsNow(vars, t)
  if (op === 'u_raftplace') {
    rafts.forEach((cell, i) => {
      const [x, y] = xy(cell)
      host.setObjectPos?.(first + i, x, y - 1) // l'habitant est sur le bras du haut
    })
    return true
  }
  const p = host.playerPos?.()
  const dir = vars[RAFT_DIR] ?? 0
  const at = p ? p.x + ox + (p.y + oz) * 128 : 0
  const got = p ? raftPush(t, { at, rafts }, dir) : null
  if (!p || !got) return true
  host.turnObject?.(PLAYER, DIRS[dir])
  /** Glissade droite, sans attendre : le plateau et le joueur avancent ensemble. */
  const slide = async (id: number, cell: number, cells: number, lift = 0): Promise<void> => {
    const [x, y] = xy(cell)
    if (cells) await host.ds?.('walk', id, x, y - lift, GLIDE, -Math.abs(cells) * FRAMES, 0)
  }
  const far = Math.abs((got.walk % 128) - (at % 128)) + Math.abs(Math.floor(got.walk / 128) - Math.floor(at / 128))
  await slide(PLAYER, got.walk, far)
  await host.waitMovement?.(0)
  const ride = got.ride
  if (!ride) return true
  await slide(first + ride.move.raft, ride.move.to, ride.move.cells, 1)
  await slide(PLAYER, ride.move.to, ride.move.cells)
  await host.waitMovement?.(0)
  vars[RAFT_VARS + ride.move.raft] = 1 + ride.move.to
  if (ride.push) {
    await slide(first + ride.push.raft, ride.push.to, ride.push.cells, 1)
    await host.waitMovement?.(0)
    vars[RAFT_VARS + ride.push.raft] = 1 + ride.push.to
  }
  if (ride.index === RAFT_SHORTCUT_RIDE) {
    // tout est figé à sa place jusqu'à la sortie : les départs du raccourci ne servent qu'à la prochaine entrée
    got.rafts.forEach((cell, i) => (vars[RAFT_VARS + i] = 1 + cell))
    vars[RAFT_SHORTCUT] = 1
  }
  return true
}
