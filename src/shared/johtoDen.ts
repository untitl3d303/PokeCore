// Arène d'Ébènelle : règles des trois plateformes sur la lave. Cases de la carte ; rot = quarts de tour
// (sens des aiguilles vu de dessus). La lave ne se traverse que sur une plateforme.
import type { DecorPiece } from './johtoDecor'

export interface DenPlat { x: number; y: number; rot: number } // case de l'interrupteur central
export interface DenData {
  width: number
  lava: number[] // cases de lave (numéro y * largeur + x)
  start: DenPlat[]
  models: number[] // modèle de chaque plateforme : 0 = 5 cases de large, 1 = 4 cases
  turnStops: number[][] // par modèle : jusqu'où la plateforme pivote avant de heurter la case (64 = quart de tour)
  edgeStops: number[][]
  exits: [number, number][] // l'entrée, puis les cases à script (les retours à l'entrée en font partie)
  pieces?: DecorPiece[][] // par modèle puis par quart de tour
}

export const DEN_VARS = [0x7f40, 0x7f41, 0x7f42] // une variable gardée par plateforme ; 0 = place de départ
export const QUARTER = 64
export const DEN_SE = { move: 2306, bump: 2324 } // numéros vus dans la référence (gondole, choc)

type Off = [number, number]
// largeur, longueur, épaisseur de la zone balayée, colonne juste à droite
const SHAPES = [{ w: 5, h: 7, depth: 2, right: 3 }, { w: 4, h: 8, depth: 3, right: 2 }]
const VEC: Off[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
const seq = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const turned = ([x, y]: Off, rot: number): Off => (rot === 1 ? [-y, x] : rot === 2 ? [-x, -y] : rot === 3 ? [y, -x] : [x, y])
const at = (p: DenPlat, offs: Off[]): Off[] => offs.map((o) => {
  const [x, y] = turned(o, p.rot)
  return [p.x + x, p.y + y]
})

/** Plancher praticable : 3 cases sur 6, le même pour les deux formes. */
export const denFloor = (p: DenPlat): Off[] => at(p, seq(18).map((i): Off => [(i % 3) - 1, Math.floor(i / 3) - 1]))

export interface DenAction {
  plat: number
  kind: 'turn' | 'slide'
  next: DenPlat // place après l'action (la même si rien ne bouge)
  player: Off // case du joueur après l'action
  vec: Off // sens du déplacement
  tiles: number // glissade : cases parcourues ; si `bumped`, aller puis retour
  angle: number // pivot : en 64es d'un quart de tour
  bumped: boolean
}

/** Ce que fait la case (x, y) quand on y pose le pied ; null = rien. */
export function denAction(d: DenData, plats: DenPlat[], x: number, y: number): DenAction | null {
  const open = new Set(d.lava)
  const lava = ([cx, cy]: Off): boolean => cx >= 0 && cx < d.width && open.has(cy * d.width + cx)
  for (let n = 0; n < plats.length; n++) {
    const p = plats[n]
    const kind = d.models[n]
    const { w, h, depth, right } = SHAPES[kind]
    const [mid, plus, minus] = at(p, [[0, 0], [1, 0], [-1, 0]])
    const hit = ([cx, cy]: Off): boolean => cx === x && cy === y
    const base: DenAction = { plat: n, kind: 'slide', next: p, player: [x, y], vec: [0, 0], tiles: 0, angle: 0, bumped: false }
    const column = (dx: number): Off[] => at(p, seq(h).map((i): Off => [dx, i - 2]))
    const row = (dy: number): Off[] => at(p, seq(w).map((i): Off => [i - 2, dy]))
    if (hit(mid)) {
      // bloquée d'emblée : un des quatre côtés n'est pas sur la lave (le droit : sauf sa dernière case)
      const around = [...row(h - 2), ...row(-3), ...column(-3), ...column(right).slice(0, w - 1)]
      if (!around.every(lava)) return { ...base, kind: 'turn' }
      const sweep = seq((depth) * h).map((i): Off => [-4 - Math.floor(i / h), h - 3 - (i % h)])
      const stop = (cells: Off[], table: number[]): number => {
        const i = cells.findIndex((c, k) => table[k] < QUARTER && !lava(c))
        return i < 0 ? QUARTER : table[i]
      }
      const angle = Math.min(stop(at(p, sweep), d.turnStops[kind]), stop(column(3).slice(0, w), d.edgeStops[kind]))
      const bumped = angle < QUARTER
      return { ...base, kind: 'turn', angle, bumped, next: bumped ? p : { ...p, rot: (p.rot + 1) % 4 } }
    }
    const side = hit(plus) ? 1 : hit(minus) ? -1 : 0
    if (!side) continue
    const vec = VEC[(p.rot + (side > 0 ? 0 : 2)) % 4]
    const front = column(side > 0 ? right : -3)
    let tiles = 0
    while (tiles < w && front.every(([cx, cy]) => lava([cx + vec[0] * tiles, cy + vec[1] * tiles]))) tiles++
    if (tiles < w) return { ...base, vec, tiles, bumped: true }
    return { ...base, vec, tiles, next: { ...p, x: p.x + vec[0] * w, y: p.y + vec[1] * w }, player: [x + vec[0] * w, y + vec[1] * w] }
  }
  return null
}

/** Collision de la carte avec la lave et les plateformes ; `ground` = la collision de la carte seule. */
export function denCollision(d: DenData, ground: readonly number[], plats: DenPlat[]): number[] {
  const out = ground.slice()
  for (const i of d.lava) out[i] = 1
  for (const p of plats) for (const [x, y] of denFloor(p)) out[y * d.width + x] = 0
  return out
}

export const denPlats = (d: DenData, vars: Record<number, number>): DenPlat[] =>
  d.start.map((s, i) => {
    const v = vars[DEN_VARS[i]]
    return v ? { x: v & 31, y: (v >> 5) & 127, rot: (v >> 12) & 3 } : s
  })

export function denStore(vars: Record<number, number>, plats: DenPlat[]): void {
  plats.forEach((p, i) => (vars[DEN_VARS[i]] = 0x8000 | (p.rot << 12) | (p.y << 5) | p.x))
}

/** Entrée dans la carte par une porte (pas la reprise d'une partie) : plateformes à leur place. true = changé. */
export function denArrive(vars: Record<number, number>): boolean {
  const had = DEN_VARS.some((v) => vars[v])
  for (const v of DEN_VARS) delete vars[v]
  return had
}

/** Depuis cette case et ces places, peut-on encore rejoindre l'entrée (à pied ou par une case de retour) ? */
export function denEscapes(d: DenData, ground: readonly number[], plats: DenPlat[], x: number, y: number): boolean {
  const exits = new Set(d.exits.map(([ex, ey]) => ey * d.width + ex))
  const seen = new Set<string>()
  const todo: [number, number, DenPlat[]][] = [[x, y, plats]]
  const open = new Map<string, number[]>()
  while (todo.length) {
    const [cx, cy, now] = todo.pop()!
    const key = now.map((p) => `${p.x},${p.y},${p.rot}`).join()
    let cells = open.get(key)
    if (!cells) open.set(key, (cells = denCollision(d, ground, now)))
    const i = cy * d.width + cx
    if (cells[i] !== 0) continue
    if (exits.has(i)) return true
    if (seen.has(`${i}:${key}`)) continue
    seen.add(`${i}:${key}`)
    for (const [dx, dy] of VEC) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= d.width || cells[ny * d.width + nx] !== 0) continue
      const a = denAction(d, now, nx, ny)
      todo.push(a ? [a.player[0], a.player[1], now.map((p, n) => (n === a.plat ? a.next : p))] : [nx, ny, now])
    }
  }
  return false
}
