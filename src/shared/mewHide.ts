// Cache-cache de Mew (Île Lointaine) : à chaque pas du joueur il change de case dans les hautes herbes en s'écartant.
// Il ne se voit qu'un pas sur huit et marque un temps un pas sur neuf, comme dans le jeu ; il reste touchable caché.
export interface Cell {
  x: number
  y: number
}
export type MewDir = 'up' | 'down' | 'left' | 'right'
const DIRS: [MewDir, number, number][] = [['up', 0, -1], ['right', 1, 0], ['down', 0, 1], ['left', -1, 0]]

export function mewStep(mew: Cell, player: Cell, step: number, isGrass: (x: number, y: number) => boolean): { dir: MewDir | null; visible: boolean } {
  const visible = step % 8 === 0
  if (step % 9 === 0) return { dir: null, visible }
  const far = (x: number, y: number): number => Math.abs(x - player.x) + Math.abs(y - player.y)
  const open = DIRS.map(([dir, dx, dy]) => ({ dir, x: mew.x + dx, y: mew.y + dy })).filter((c) => (c.x !== player.x || c.y !== player.y) && isGrass(c.x, c.y))
  if (open.length === 0) return { dir: null, visible }
  const best = Math.max(...open.map((c) => far(c.x, c.y)))
  const top = open.filter((c) => far(c.x, c.y) === best)
  return { dir: top[step % top.length].dir, visible }
}
