// Ce que l'interface cache de l'image 3D : chaque élément marqué data-cover, en coordonnées d'image (-1 à 1).
import type { Frame } from './camera'

/** marge autour d'un élément, en pixels */
const MARGIN = 8

export function measureCovers(root: HTMLElement | null): Frame[] {
  const box = root?.getBoundingClientRect()
  if (!root || !box || !box.width || !box.height) return []
  const x = (px: number): number => ((px - box.left) / box.width) * 2 - 1
  const y = (px: number): number => 1 - ((px - box.top) / box.height) * 2
  return [...root.querySelectorAll('[data-cover]')].flatMap((el) => {
    const r = el.getBoundingClientRect()
    return r.width && r.height ? [{ left: x(r.left - MARGIN), right: x(r.right + MARGIN), bottom: y(r.bottom + MARGIN), top: y(r.top - MARGIN) }] : []
  })
}

export const sameCovers = (a: Frame[], b: Frame[]): boolean =>
  a.length === b.length && a.every((r, i) => (['left', 'right', 'bottom', 'top'] as const).every((k) => Math.abs(r[k] - b[i][k]) < 0.012))

/** suit les zones couvertes : mesurées au plus toutes les 150 ms (et à chaque changement de taille) */
export class CoverWatch {
  covers: Frame[] = []
  private measured = -1

  /** vrai quand il faut recadrer */
  changed(clock: number, resized: boolean, root: HTMLElement | null): boolean {
    if (!resized && clock - this.measured <= 0.15) return false
    this.measured = clock
    const next = measureCovers(root)
    if (!resized && sameCovers(next, this.covers)) return false
    this.covers = next
    return true
  }
}
