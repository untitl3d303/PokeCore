import type { Direction } from './maps'

// Compagnon qui suit le joueur sur la carte : le 1er monstre de l'équipe encore debout (rangé = personne).
export function followerIndex(team: { hp: number; egg?: boolean }[], off: boolean): number {
  if (off) return -1
  return team.findIndex((m) => m.hp > 0 && !m.egg) // un oeuf ne suit pas
}

// Sens d'un pas d'une case à une autre (null si même case ou pas voisines en ligne).
export function stepDir(fx: number, fy: number, tx: number, ty: number): Direction | null {
  if (fx === tx && fy === ty) return null
  if (fx === tx) return ty > fy ? 'down' : 'up'
  if (fy === ty) return tx > fx ? 'right' : 'left'
  return null
}

export interface FollowPlan {
  x: number
  y: number
  walk: boolean // pas animé (sinon placé d'un coup, caché jusqu'au pas suivant)
  dir: Direction | null
}

// Le joueur part de (px, py) : le compagnon prend cette case (saut de corniche : la case juste derrière l'arrivée,
// `reach` = 2). S'il en était loin (téléportation, script), il y est posé directement.
export function followStep(cx: number, cy: number, px: number, py: number, reach = 1): FollowPlan {
  const d = Math.abs(cx - px) + Math.abs(cy - py)
  const dir = stepDir(cx, cy, px, py)
  if (d >= 1 && d <= reach && dir) return { x: px, y: py, walk: true, dir }
  return { x: px, y: py, walk: false, dir: null }
}

// Case derrière le joueur (arrivée par un bord de carte : le compagnon était déjà derrière lui).
export function behind(x: number, y: number, facing: Direction): { x: number; y: number } {
  const [dx, dy] = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[facing]
  return { x: x - dx, y: y - dy }
}

// Lignes vides sous le monstre dans l'icône (images de hauteur h empilées) : pour poser ses pieds sur la case.
export function bottomGap(alpha: (x: number, y: number) => number, w: number, h: number, frames: number): number {
  let gap = h
  for (let f = 0; f < frames; f++) {
    for (let y = h - 1; y >= 0; y--) {
      let hit = false
      for (let x = 0; x < w && !hit; x++) hit = alpha(x, f * h + y) > 0
      if (hit) {
        gap = Math.min(gap, h - 1 - y)
        break
      }
    }
  }
  return gap === h ? 0 : gap
}
