// Minimap : le réseau des routes d'une région réduit à un trait. Logique pure.
// Les nœuds sont les cases de la grille de la carte (lieux nommés) ; une arête relie deux cases voisines.
import { NAME_COLORS, cleanNameColor } from './coop/nameColor'

export type Seg = [x1: number, y1: number, x2: number, y2: number]
export type Cell = [x: number, y: number]

export interface MiniMapRoads {
  roads: Seg[] // en pixels de la carte d'origine
  view: { x: number; y: number; w: number; h: number } // rectangle dessiné
  scale: number // pixels à l'écran par pixel de la carte
  step: number // côté d'une case, en pixels de la carte
}

export interface MiniMapSpot {
  id: string // « me » ou le nom d'un ami
  x: number
  y: number
}

export interface MiniMapPlace {
  key: string // change avec la région, la page ou la partie montrée : redemander les routes
  spots: MiniMapSpot[]
}

/** Sinnoh : la grille des lieux ne dit pas tout (cases cachées), les routes sont celles qu'on voit sur l'image. Coordonnées en cases. */
export interface Seen {
  node: (x: number, y: number) => boolean
  edge: (x: number, y: number, down: boolean) => boolean
  center: (x: number, y: number) => boolean // milieu du carré de 4 cases
}

type Edge = [x: number, y: number, down: 0 | 1]

const key = (x: number, y: number, d: number): string => `${x},${y},${d}`
const ends = ([x, y, d]: Edge): [string, string] => [`${x},${y}`, `${x + (d ? 0 : 1)},${y + (d ? 1 : 0)}`]

/** Arêtes (longueur 1, en cases) du réseau : blocs pleins réduits à leur bord, carrés des villes retirés,
 *  morceaux isolés de moins de `minIsland` arêtes retirés. Chaque ville de `towns` (ses cases) est ensuite
 *  rejointe si le trait s'arrête avant elle. */
export function gridRoads(cells: Cell[], opts: { seen?: Seen; minIsland?: number; towns?: Cell[][] } = {}): Seg[] {
  const { seen, minIsland = 6, towns = [] } = opts
  const has = new Set(cells.map(([x, y]) => `${x},${y}`))
  const E = new Map<string, Edge>()
  const sorted = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])
  for (const [x, y] of sorted)
    for (const d of [0, 1] as const) {
      const nx = x + (d ? 0 : 1)
      const ny = y + d
      if (!has.has(`${nx},${ny}`)) continue
      if (seen && !(seen.node(x, y) && seen.node(nx, ny) && seen.edge(x, y, d === 1))) continue
      E.set(key(x, y, d), [x, y, d])
    }
  const all = new Map(E)
  trimBlocks(E, seen)
  if (minIsland > 0) dropIslands(E, minIsland)
  for (const town of towns) reachTown(E, all, town)
  return [...E.values()].map(([x, y, d]) => [x, y, x + (d ? 0 : 1), y + d])
}

// Blocs de cases pleins (grande ville, zone de mer) : seul leur bord reste ; un petit bloc (ville) perd son carré.
function trimBlocks(E: Map<string, Edge>, seen?: Seen): void {
  const has = (x: number, y: number, d: number): boolean => E.has(key(x, y, d))
  const full: Cell[] = []
  for (const [x, y, d] of E.values())
    if (d === 0 && has(x, y + 1, 0) && has(x, y, 1) && has(x + 1, y, 1) && (!seen || seen.center(x, y))) full.push([x, y])
  full.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const fs = new Set(full.map(String))
  // les arêtes partagées par deux blocs pleins sont à l'intérieur
  const inner = [...E].filter(([, [x, y, d]]) => fs.has(d ? `${x - 1},${y}` : `${x},${y - 1}`) && fs.has(`${x},${y}`))
  for (const [k] of inner) E.delete(k)
  const done = new Set<string>()
  for (const f of full) {
    if (done.has(String(f))) continue
    const group: Cell[] = [f]
    done.add(String(f))
    for (const [x, y] of group)
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + a},${y + b}`
        if (fs.has(k) && !done.has(k)) {
          done.add(k)
          group.push([x + a, y + b])
        }
      }
    if (group.length <= 4) openBlock(E, group)
  }
}

function openBlock(E: Map<string, Edge>, group: Cell[]): void {
  const nodes = new Set<string>()
  for (const [x, y] of group) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) nodes.add(`${x + a},${y + b}`)
  const at = (n: string): string[] => {
    const [x, y] = n.split(',').map(Number)
    return [key(x, y, 0), key(x - 1, y, 0), key(x, y, 1), key(x, y - 1, 1)].filter((k) => E.has(k))
  }
  const inside = (k: string): boolean => ends(E.get(k)!).every((n) => nodes.has(n))
  const outer = (n: string): boolean => at(n).some((k) => !inside(k))
  const cut = [...nodes].find((n) => !outer(n) && at(n).length === 2)
  if (cut) for (const k of at(cut)) E.delete(k)
  for (let again = true; again; ) {
    again = false
    for (const n of nodes) {
      const e = at(n)
      if (e.length === 1 && inside(e[0])) {
        E.delete(e[0])
        again = true
      }
    }
  }
}

// Ville hors du trait : on ajoute le plus court chemin (arêtes d'avant la réduction) entre elle et le trait.
function reachTown(E: Map<string, Edge>, all: Map<string, Edge>, town: Cell[]): void {
  const onLine = new Set([...E.values()].flatMap(ends))
  const start = town.map(String)
  if (start.some((n) => onLine.has(n))) return
  const adj = new Map<string, [string, string][]>()
  for (const [k, e] of all) {
    const [p, q] = ends(e)
    adj.set(p, [...(adj.get(p) ?? []), [q, k]])
    adj.set(q, [...(adj.get(q) ?? []), [p, k]])
  }
  const from = new Map<string, [string, string] | null>(start.map((n) => [n, null]))
  const queue = [...start]
  for (const n of queue)
    for (const [next, k] of adj.get(n) ?? []) {
      if (from.has(next)) continue
      from.set(next, [n, k])
      if (onLine.has(next)) {
        for (let step = from.get(next); step; step = from.get(step[0])) E.set(step[1], all.get(step[1])!)
        return
      }
      queue.push(next)
    }
}

function dropIslands(E: Map<string, Edge>, min: number): void {
  const adj = new Map<string, string[]>()
  for (const [k, e] of E) for (const n of ends(e)) adj.set(n, [...(adj.get(n) ?? []), k])
  const seen = new Set<string>()
  for (const first of [...E.keys()]) {
    if (seen.has(first)) continue
    const group = [first]
    seen.add(first)
    for (const k of group)
      for (const n of ends(E.get(k)!))
        for (const next of adj.get(n)!)
          if (!seen.has(next)) {
            seen.add(next)
            group.push(next)
          }
    if (group.length < min) for (const k of group) E.delete(k)
  }
}

/** Soude les segments alignés qui se touchent. */
export function mergeSegs(segs: Seg[]): Seg[] {
  const run = (flat: boolean): Seg[] => {
    const list = segs
      .filter((s) => (flat ? s[1] === s[3] : s[1] !== s[3]))
      .sort((a, b) => (flat ? a[1] - b[1] || a[0] - b[0] : a[0] - b[0] || a[1] - b[1]))
    const out: Seg[] = []
    for (const s of list) {
      const last = out[out.length - 1]
      if (last && (flat ? last[1] === s[1] && s[0] <= last[2] : last[0] === s[0] && s[1] <= last[3])) {
        last[2] = Math.max(last[2], s[2])
        last[3] = Math.max(last[3], s[3])
      } else out.push([...s])
    }
    return out
  }
  return [...run(true), ...run(false)]
}

export function boundsOf(segs: Seg[], extra: Cell[] = []): MiniMapRoads['view'] {
  const xs = [...segs.flatMap((s) => [s[0], s[2]]), ...extra.map((p) => p[0])]
  const ys = [...segs.flatMap((s) => [s[1], s[3]]), ...extra.map((p) => p[1])]
  if (xs.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** Point du trait le plus proche s'il est à moins de `max` (une case), sinon la position réelle. */
export function snapToRoads(p: { x: number; y: number }, roads: Seg[], max: number): { x: number; y: number } {
  let best = p
  let bestD = max
  for (const [x1, y1, x2, y2] of roads) {
    const x = Math.min(Math.max(p.x, Math.min(x1, x2)), Math.max(x1, x2))
    const y = Math.min(Math.max(p.y, Math.min(y1, y2)), Math.max(y1, y2))
    const d = Math.hypot(x - p.x, y - p.y)
    if (d <= bestD) {
      best = { x, y }
      bestD = d
    }
  }
  return best
}

const FRIEND_COLORS = ['#ff5a5a', '#5ab4ff', '#ffd24a']

/** Couleur d'un ami : celle qu'il a choisie pour son pseudo, sinon selon son rang dans la partie. */
export function friendColor(nameColor: number | undefined, rank: number): string {
  return NAME_COLORS[cleanNameColor(nameColor)]?.hex ?? FRIEND_COLORS[Math.max(0, rank) % FRIEND_COLORS.length]
}
