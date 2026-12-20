// Décorations des bases secrètes : forme, permissions, règles de pose (pures, testées).
import type { PlacedDeco } from './secretBase'

export const SHAPE_DIMS: [number, number][] = [[1, 1], [2, 1], [3, 1], [4, 2], [2, 2], [1, 2], [1, 3], [2, 4], [3, 3], [3, 2]] // largeur x hauteur
export const PERM = { solidFloor: 0, passFloor: 1, behindFloor: 2, wall: 3, sprite: 4 } as const

export interface DecorDef {
  id: number
  name: string
  perm: number
  shape: number
  cat: number
  price: number
  w: number
  h: number
  tiles: number[] // blocs, ligne par ligne, de haut en bas (vide pour une poupée / un coussin)
  gfx?: number // poupée / coussin (PERM.sprite) : image d'objet de la ROM
}

// Cases (x, y) occupées par une décoration posée : l'ancre est la case en bas à gauche.
export function cellsOf(d: DecorDef, x: number, y: number): { x: number; y: number; tile: number }[] {
  if (d.perm === PERM.sprite) return [{ x, y, tile: -1 }] // un objet posé sur une seule case, même une grande poupée
  const out: { x: number; y: number; tile: number }[] = []
  for (let r = 0; r < d.h; r++) for (let c = 0; c < d.w; c++) out.push({ x: x + c, y: y - (d.h - 1) + r, tile: d.tiles[r * d.w + c] })
  return out
}

export interface GridView {
  width: number
  height: number
  behavior: (x: number, y: number) => number // comportement de la case d'origine
  walkable: (x: number, y: number) => boolean // case d'origine libre
  exit: { x: number; y: number } // case de la sortie : tout ce qui est libre doit y rester relié
  tileBehavior?: (tile: number) => number | undefined // comportement d'un bloc de décoration (tapis et bureaux portent les poupées)
}
export const BEH_FLOOR = 0
export const BEH_NORTH_WALL = 0x100 | 183
export const BEH_HOLDS_SMALL = 0x100 | 181 // bureaux et tapis : portent poupées et coussins
export const BEH_HOLE = 0x100 | 194 // trou dans le sol des bases (arbre, buisson) : infranchissable, seule la planche solide le recouvre
export const DECOR_SOLID_BOARD = 33 // numéro de la planche solide (1 x 2, sol traversable ; vérifié sur les deux ROM par romSecretBaseFx.test)
export const BEH_HOLDS_LARGE = 0x100 | 195 // grands tapis : portent aussi les grandes poupées (forme 1 x 2)

// La carte porte-t-elle des cases qui tiennent des poupées (la chambre du joueur à Bourg-en-Vol, ou une base) ?
export const roomHoldsDolls = (attr: number[] | undefined): boolean => !!attr && attr.some((a) => (a & 0x1ff) === BEH_HOLDS_SMALL || (a & 0x1ff) === BEH_HOLDS_LARGE)

// Comportement de la case à cet instant : celui du bloc de la décoration posée dessus (la plus récente), sinon celui d'origine.
export function behaviorNow(x: number, y: number, g: GridView, placed: PlacedDeco[], defs: Map<number, DecorDef>): number {
  for (let i = placed.length - 1; i >= 0; i--) {
    const d = defs.get(placed[i].id)
    if (!d || d.perm === PERM.sprite) continue
    const c = cellsOf(d, placed[i].x, placed[i].y).find((k) => k.x === x && k.y === y)
    if (c) return g.tileBehavior?.(c.tile) ?? -1
  }
  return g.behavior(x, y)
}

// Poupée ou coussin : la case doit porter une décoration (petite, ou grande pour la forme 1 x 2) et ne pas avoir déjà un objet.
function canPlaceSprite(d: DecorDef, x: number, y: number, g: GridView, placed: PlacedDeco[], defs: Map<number, DecorDef>): boolean {
  if (x < 0 || y < 0 || x >= g.width || y >= g.height) return false
  if (placed.some((p) => defs.get(p.id)?.perm === PERM.sprite && p.x === x && p.y === y)) return false
  const b = behaviorNow(x, y, g, placed, defs)
  return d.shape === 5 ? b === BEH_HOLDS_LARGE : b === BEH_HOLDS_SMALL || b === BEH_HOLDS_LARGE
}

// Pose possible ? Poupées et coussins sur un tapis ou un bureau ; les affiches sur le mur du fond ; le reste sur le sol libre.
export function canPlace(d: DecorDef, x: number, y: number, g: GridView, placed: PlacedDeco[], defs: Map<number, DecorDef>): boolean {
  if (d.perm === PERM.sprite) return canPlaceSprite(d, x, y, g, placed, defs)
  const taken = new Set<string>()
  for (const p of placed) {
    const pd = defs.get(p.id)
    if (pd && pd.perm !== PERM.sprite) for (const c of cellsOf(pd, p.x, p.y)) taken.add(`${c.x},${c.y}`)
  }
  for (const c of cellsOf(d, x, y)) {
    if (c.x < 0 || c.y < 0 || c.x >= g.width || c.y >= g.height || taken.has(`${c.x},${c.y}`)) return false
    const b = g.behavior(c.x, c.y)
    const boardOnHole = d.id === DECOR_SOLID_BOARD && b === BEH_HOLE // la planche recouvre un trou
    if (d.perm === PERM.wall ? b !== BEH_NORTH_WALL : !boardOnHole && (b !== BEH_FLOOR || !g.walkable(c.x, c.y))) return false
    if (d.perm !== PERM.wall && c.x === g.exit.x && Math.abs(c.y - g.exit.y) <= 1) return false // la sortie et la case devant restent libres
  }
  if (d.perm === PERM.wall || d.perm === PERM.passFloor) return true
  // jamais enfermé : aucune case libre ne doit être coupée de la sortie par cette pose
  const mine = new Set(cellsOf(d, x, y).map((c) => `${c.x},${c.y}`))
  const free = (cx: number, cy: number, extra: Set<string>): boolean => {
    const k = `${cx},${cy}`
    return cx >= 0 && cy >= 0 && cx < g.width && cy < g.height && !taken.has(k) && !extra.has(k) && (g.walkable(cx, cy) || (cx === g.exit.x && cy === g.exit.y))
  }
  const reach = (extra: Set<string>): number => {
    const seen = new Set<string>([`${g.exit.x},${g.exit.y}`])
    const q = [g.exit]
    while (q.length) {
      const p = q.pop()!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + dx
        const ny = p.y + dy
        const k = `${nx},${ny}`
        if (!seen.has(k) && free(nx, ny, extra)) { seen.add(k); q.push({ x: nx, y: ny }) }
      }
    }
    return seen.size
  }
  const none = new Set<string>()
  let covered = 0
  for (const k of mine) if (free(Number(k.split(',')[0]), Number(k.split(',')[1]), none)) covered++
  return reach(mine) === reach(none) - covered
}

// Décoration sur cette case ; une poupée ou un coussin passe avant le tapis ou le bureau qui le porte (on les retire en premier).
export function decorAt(placed: PlacedDeco[], defs: Map<number, DecorDef>, x: number, y: number): PlacedDeco | undefined {
  const here = placed.filter((p) => {
    const d = defs.get(p.id)
    return !!d && cellsOf(d, p.x, p.y).some((c) => c.x === x && c.y === y)
  })
  return here.find((p) => defs.get(p.id)?.perm === PERM.sprite) ?? here[0]
}
