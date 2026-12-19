// Trajet scripté qui traverse plusieurs cartes reliées (bateau de M. Marco : Route 104 -> 105 -> 106 -> Myokara...).
// Le jeu garde les coordonnées de l'objet qui bouge et change de carte quand il passe le bord ; ici on suit le même chemin
// sur les connexions des cartes et on rend la carte + la case d'arrivée.
import type { Dir, MoveAct } from './movement'

export interface MapGeo {
  width: number
  height: number
  connections: { dir: Dir; offset: number; group: number; index: number }[]
}
export interface Pos {
  group: number
  index: number
  x: number
  y: number
}
export type GeoLookup = (group: number, index: number) => MapGeo | undefined

const VEC: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }

// Pas d'une case issus d'une suite d'actions (marche, saut) : `act` = indice de l'action d'où vient le pas.
export function actSteps(acts: MoveAct[]): { act: number; d: Dir }[] {
  const out: { act: number; d: Dir }[] = []
  acts.forEach((a, i) => {
    if (a.k === 'walk') out.push({ act: i, d: a.d })
    else if (a.k === 'jump') for (let t = 0; t < a.tiles; t++) out.push({ act: i, d: a.d })
  })
  return out
}

export interface Route {
  points: Pos[] // case après 0, 1, 2... pas (points[0] = départ)
  enter: number[] // pas (indice dans points) auquel chaque point entre dans sa carte : enter[i] = premier indice de la série finale
  lost: boolean // un pas est sorti de toute carte reliée (bord sans voisine)
}

// Un pas hors de la carte : carte voisine qui contient la case, avec la case dans son repère (même règle que transition.ts).
export function stepAcross(geo: GeoLookup, p: Pos): Pos | null {
  const m = geo(p.group, p.index)
  if (!m) return null
  const side: Dir | null = p.y >= m.height ? 'down' : p.y < 0 ? 'up' : p.x < 0 ? 'left' : p.x >= m.width ? 'right' : null
  if (!side) return p
  for (const c of m.connections) {
    if (c.dir !== side) continue
    const n = geo(c.group, c.index)
    if (!n) continue
    const [x, y] =
      side === 'down' ? [p.x - c.offset, p.y - m.height] : side === 'up' ? [p.x - c.offset, p.y + n.height] : side === 'left' ? [p.x + n.width, p.y - c.offset] : [p.x - m.width, p.y - c.offset]
    if (x >= 0 && y >= 0 && x < n.width && y < n.height) return { group: c.group, index: c.index, x, y }
  }
  return null
}

export function followRoute(start: Pos, steps: Dir[], geo: GeoLookup): Route {
  const points: Pos[] = [start]
  const enter: number[] = [0]
  let cur = start
  let lost = false
  for (const d of steps) {
    const next = { ...cur, x: cur.x + VEC[d][0], y: cur.y + VEC[d][1] }
    const m = geo(cur.group, cur.index)
    const inside = !!m && next.x >= 0 && next.y >= 0 && next.x < m.width && next.y < m.height
    let to: Pos | null = next
    if (!inside) {
      to = stepAcross(geo, next)
      if (!to) {
        lost = true
        to = next // bord sans voisine : la case reste dans le repère de la carte, hors de ses limites
      }
    }
    if (to.group !== cur.group || to.index !== cur.index) enter.push(points.length)
    cur = to
    points.push(cur)
  }
  return { points, enter, lost }
}

export interface Walker {
  x: number
  y: number
  rest: MoveAct[] // actions restantes quand l'objet s'est arrêté au bord de la carte
}
export interface VoyagePlan {
  group: number
  index: number
  player: { x: number; y: number }
  boat?: { x: number; y: number; tail: MoveAct[] } // ses propres dernières actions (Timmy ne marche pas comme le joueur)
  tail: MoveAct[] // dernières actions du joueur, jouées sur la carte d'arrivée
  tailSteps: number
  end: Pos
}

// Où finit le trajet, et par où reprendre sur la carte d'arrivée : les `maxTail` derniers pas (moins si la dernière carte est
// plus courte). Les deux marcheurs (joueur + bateau ou Timmy) font le même nombre de pas, chacun son chemin : on aligne leurs fins. Renvoie null si le trajet ne quitte jamais la carte de départ.
export function planVoyage(from: { group: number; index: number }, player: Walker, boat: Walker | undefined, geo: GeoLookup, maxTail = 14): VoyagePlan | null {
  const sp = actSteps(player.rest)
  const rp = followRoute({ ...from, x: player.x, y: player.y }, sp.map((s) => s.d), geo)
  const end = rp.points[rp.points.length - 1]
  if (rp.lost || (end.group === from.group && end.index === from.index)) return null
  let tailSteps = Math.min(maxTail, sp.length - rp.enter[rp.enter.length - 1])
  let rb: Route | undefined
  const sb = boat ? actSteps(boat.rest) : []
  if (boat) {
    rb = followRoute({ ...from, x: boat.x, y: boat.y }, sb.map((s) => s.d), geo)
    const eb = rb.points[rb.points.length - 1]
    if (rb.lost || eb.group !== end.group || eb.index !== end.index) rb = undefined
    else tailSteps = Math.min(tailSteps, sb.length - rb.enter[rb.enter.length - 1])
  }
  tailSteps = Math.max(0, tailSteps)
  const p0 = rp.points[sp.length - tailSteps]
  const tailOf = (rest: MoveAct[], s: { act: number }[]): MoveAct[] => (tailSteps === 0 ? [] : rest.slice(s[s.length - tailSteps].act))
  return {
    group: end.group,
    index: end.index,
    player: { x: p0.x, y: p0.y },
    boat: rb && boat ? { x: rb.points[rb.points.length - 1 - tailSteps].x, y: rb.points[rb.points.length - 1 - tailSteps].y, tail: tailOf(boat.rest, sb) } : undefined,
    tail: tailOf(player.rest, sp),
    tailSteps,
    end
  }
}
