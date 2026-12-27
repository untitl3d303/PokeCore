// Chemin d'un personnage vers une case (commande 591 d'Unys) : un axe puis l'autre ; une case bouchée se contourne par le
// côté, puis on revient sur la ligne. Mêmes choix que le jeu, sans limite de 30 pas mais avec un garde-fou.
import type { Dir } from './movement'

const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const REACH = 10 // détour le plus large
const MAX = 200

/** Pas d'une case de `from` à `to` ; `zFirst` : l'axe nord-sud d'abord. */
export function unysRoute(from: { x: number; y: number }, to: { x: number; y: number }, zFirst: boolean, blocked: (x: number, y: number) => boolean): Dir[] {
  const out: Dir[] = []
  let [x, y] = [from.x, from.y]
  const walk = (d: Dir, n = 1): void => {
    for (let i = 0; i < n; i++) out.push(d)
    x += STEP[d][0] * n
    y += STEP[d][1] * n
  }
  const detour = (d: Dir): boolean => {
    const sides: Dir[] = d === 'left' || d === 'right' ? ['up', 'down'] : ['left', 'right']
    for (let i = 1; i <= REACH; i++)
      for (const s of sides)
        if (!blocked(x + STEP[s][0] * i + STEP[d][0], y + STEP[s][1] * i + STEP[d][1])) {
          walk(s, i)
          walk(d)
          return true
        }
    return false
  }
  const axis = (horizontal: boolean): void => {
    const goal = horizontal ? to.x : to.y
    const now = (): number => (horizontal ? x : y)
    let line = horizontal ? y : x
    while (now() !== goal && out.length < MAX) {
      const d: Dir = horizontal ? (goal > x ? 'right' : 'left') : goal > y ? 'down' : 'up'
      if (!blocked(x + STEP[d][0], y + STEP[d][1])) walk(d)
      else if (!detour(d)) return
      const off = (horizontal ? y : x) - line
      if (!off || now() === goal) continue
      const back: Dir = horizontal ? (off > 0 ? 'up' : 'down') : off > 0 ? 'left' : 'right'
      const n = Math.abs(off)
      if (!blocked(x + STEP[back][0] * n, y + STEP[back][1] * n)) walk(back, n)
      line = horizontal ? y : x
    }
  }
  axis(!zFirst)
  axis(zFirst)
  return out
}
